"""python3 board/run_from_pc.py <address of the board> [check|speed|workloads|power|all]

Copies the scripts and the circuits to a ZCU104 with PYNQ, runs the tests one after the other, stores the raw output in results/my_board and
prints your numbers next to those of the letter.  It talks to the Jupyter server that runs on every PYNQ board (port 9090) and needs only
Python 3.8 and NumPy on the PC.

  check       compares every result with NumPy, all four arrays (2 minutes)        python3 board/run_from_pc.py 192.168.2.99 check
  speed       throughput and latency (3 minutes)
  workloads   the matrix products of six language and vision workloads on Base-600 and TWA (2 minutes)
  power       power of the whole board, three rounds (18 minutes)
  all         everything (25 minutes, the default)
"""
import argparse, base64, hashlib, http.cookiejar, json, os, socket, struct, subprocess, sys, time, urllib.error, urllib.parse, urllib.request, uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent;  FOLDER = "twin_weight_array"                  # our folder on the board
ARRAYS = ("base300", "base600", "base2w", "twa");  FILES = ["job.py", "bench.py", "measure.py", "workloads.py"]
GO_THERE = f"""import glob, os
for d in [os.getcwd(), '/root/jupyter_notebooks', *glob.glob('/home/*/jupyter_notebooks')]:
    if os.path.isdir(d + '/{FOLDER}'): os.chdir(d + '/{FOLDER}'); break
else: raise RuntimeError('the folder {FOLDER} was not found on the board')
"""                                                                                    # the notebook folder is not at the same place on every image


class WebSocket:
    """The few lines of the WebSocket protocol that are needed to talk to a Jupyter kernel."""
    def __init__(self, address, path, cookies, timeout):
        host, port = address.split(":");  self.s = socket.create_connection((host, int(port)), 20);  self.s.settimeout(timeout);  self.buffer = b""
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET {path} HTTP/1.1\r\nHost: {address}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\n"
                        f"Sec-WebSocket-Version: 13\r\nCookie: {cookies}\r\n\r\n").encode())
        while b"\r\n\r\n" not in self.buffer: self.buffer += self._more()
        head, self.buffer = self.buffer.split(b"\r\n\r\n", 1)
        if b" 101 " not in head.split(b"\r\n")[0]: raise ConnectionError(head.split(b"\r\n")[0].decode())

    def _more(self):
        d = self.s.recv(65536)
        if not d: raise ConnectionError("the board closed the connection")
        return d

    def _take(self, n):
        while len(self.buffer) < n: self.buffer += self._more()
        d, self.buffer = self.buffer[:n], self.buffer[n:];  return d

    def send(self, data, kind=1):
        n, mask = len(data), os.urandom(4)
        size = bytes([128 | n]) if n < 126 else bytes([254]) + struct.pack(">H", n) if n < 65536 else bytes([255]) + struct.pack(">Q", n)
        self.s.sendall(bytes([128 | kind]) + size + mask + bytes(b ^ mask[i & 3] for i, b in enumerate(data)))

    def receive(self):
        message = b""
        while True:
            a, b = self._take(2);  n = b & 127
            if n > 125: n = struct.unpack(">H", self._take(2))[0] if n == 126 else struct.unpack(">Q", self._take(8))[0]
            data = self._take(n);  kind = a & 15
            if kind == 9: self.send(data, 10)                                      # ping
            elif kind == 8: raise ConnectionError("the board closed the connection")
            elif kind < 3:
                message += data
                if a & 128: return message


class Board:
    def __init__(self, address, password):
        self.address = address if ":" in address else address + ":9090";  self.jar = http.cookiejar.CookieJar()
        self.open = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar)).open;  url = f"http://{self.address}/login?next=%2Fapi%2Fstatus"
        try: self.open(url, timeout=15).read()
        except OSError as e: sys.exit(f"No Jupyter server at http://{self.address} ({e}).  Is the board on, and does this page open in your browser?")
        try:
            self.open(url, data=urllib.parse.urlencode({"_xsrf": self.cookies().get("_xsrf", ""), "password": password}).encode(), timeout=15).read()
            self.api("GET", "/api/status")
        except urllib.error.HTTPError: sys.exit("The board does not accept the password.  Use --password; the standard of PYNQ is xilinx.")

    def cookies(self): return {c.name: c.value for c in self.jar}

    def api(self, method, path, body=None, timeout=300):
        r = urllib.request.Request(f"http://{self.address}{path}", method=method, data=None if body is None else json.dumps(body).encode(),
                                   headers={"X-XSRFToken": self.cookies().get("_xsrf", ""), "Content-Type": "application/json"})
        with self.open(r, timeout=timeout) as f: x = f.read()
        return json.loads(x) if x else None

    def python(self, code, timeout):
        """Runs code in a new kernel on the board (PYNQ runs kernels as root) and returns everything it prints."""
        k = self.api("POST", "/api/kernels", {"name": "python3"})["id"];  text, error = "", None
        try:
            w = WebSocket(self.address, f"/api/kernels/{k}/channels", "; ".join(f"{a}={b}" for a, b in self.cookies().items()), timeout);  me = uuid.uuid4().hex
            w.send(json.dumps({"channel": "shell", "parent_header": {}, "metadata": {},
                               "header": {"msg_id": me, "username": "", "session": uuid.uuid4().hex, "msg_type": "execute_request", "version": "5.3"},
                               "content": {"code": code, "silent": False, "store_history": False, "user_expressions": {}, "allow_stdin": False}}).encode())
            while True:
                m = json.loads(w.receive())
                if m["parent_header"].get("msg_id") != me: continue
                if m["msg_type"] == "stream": text += m["content"]["text"]
                elif m["msg_type"] == "error": error = f"{m['content']['ename']}: {m['content']['evalue']}"
                elif m["msg_type"] == "status" and m["content"]["execution_state"] == "idle": break
        finally: self.api("DELETE", f"/api/kernels/{k}")
        if error: raise RuntimeError(f"{error}\n{text[-1500:]}")
        return text

    def upload(self, files):
        """Copies only what is missing or different on the board, then compares the checksums."""
        try: self.api("GET", f"/api/contents/{FOLDER}?content=0")
        except urllib.error.HTTPError:
            for d in (FOLDER, FOLDER + "/bitstreams"): self.api("PUT", f"/api/contents/{d}", {"type": "directory"})
        here = {f: hashlib.sha256((HERE / f).read_bytes()).hexdigest() for f in files}
        ask = GO_THERE + f"import hashlib\nfor f in {list(files)!r}: print(f, hashlib.sha256(open(f, 'rb').read()).hexdigest() if os.path.exists(f) else '-')"
        there = lambda: dict(line.split() for line in self.python(ask, 60).splitlines() if line)
        have = there();  missing = [f for f in files if have.get(f) != here[f]]
        for f in missing:
            print(f"  copying {f} ({(HERE / f).stat().st_size / 1e6:.2f} MB)", flush=True)
            self.api("PUT", f"/api/contents/{FOLDER}/{f}", {"type": "file", "format": "base64", "content": base64.b64encode((HERE / f).read_bytes()).decode()})
        if missing and there() != here: sys.exit("A checksum on the board is wrong.  Please run the command again.")
        print(f"  {len(files)} files are on the board, all checksums are equal.")

    def measure(self, array, test, n, extra, timeout=400):
        return self.python(GO_THERE + f"import runpy, sys\nsys.argv = {['measure.py', array, test, str(n), *extra]!r}\nrunpy.run_path('measure.py', run_name='__main__')", timeout)


def summary(r):
    if "checks" in r:
        return (f"{sum(c['values'] for c in r['checks']):,} results compared, {sum(c['wrong'] for c in r['checks'])} wrong, flipped weight bit "
                + ("noticed" if r["wrong_bit_noticed"] else "NOT NOTICED"))
    if "runs" in r:
        good = all(x["sig_ok"] and x["all_checked"] and not x["err"] for x in r["runs"])
        return f"{len(r['runs'])} matrix sizes, {sum(x['n'] for x in r['runs']):,} products, all results correct: {'yes' if good else 'NO'}"
    if "speed" in r:
        x = next(x for x in r["speed"] if x["mhz"] == 600 and not x.get("half"))
        return f"{x['gmac']:.1f} GMAC/s, one product in {x['one_us']:.2f} us, all results correct: {'yes' if x['sig_ok'] and not x['err'] else 'NO'}"
    x = next(x for x in r["power"] if x["mhz"] == 600 and not x["half"])
    return f"{x['run_w']:.2f} W at {300 if r.get('array') == 'Base-300' else 600} MHz, base power {r['base']['base_w']:.2f} W"


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("board", help="address of the board, for example 192.168.2.99 or localhost:9090")
    p.add_argument("test", nargs="?", default="all", choices=("check", "speed", "workloads", "power", "all"))
    p.add_argument("--arrays", default=",".join(ARRAYS), help="some of base300,base600,base2w,twa")
    p.add_argument("--rounds", type=int, default=3, choices=(1, 2, 3), help="rounds of the power test")
    p.add_argument("--seed", type=int, default=0, help="other random matrices")
    p.add_argument("--out", default=str(HERE.parent / "results" / "my_board"), help="folder for the raw output")
    p.add_argument("--password", default=os.environ.get("BOARD_PASSWORD", "xilinx"), help="password of the Jupyter page (standard: xilinx)")
    p.add_argument("--ignore-notebooks", action="store_true", help="run although notebooks are open on the board")
    a = p.parse_args();  arrays = a.arrays.split(",")
    if not set(arrays) <= set(ARRAYS): p.error(f"unknown array in {a.arrays}")
    if a.test == "workloads": arrays = [x for x in arrays if x in ("base600", "twa")] or p.error("the workloads run on base600 and twa, the two arrays of Fig. 5")
    b = Board(a.board, a.password);  out = Path(a.out);  out.mkdir(parents=True, exist_ok=True);  n = len(b.api("GET", "/api/kernels"))
    if n and not a.ignore_notebooks:
        sys.exit(f"{n} notebook(s) are running on the board.  Loading a circuit would disturb them.  Close them first, or use --ignore-notebooks.")
    print(f"Board {b.address}")
    try: b.upload(FILES + [f"bitstreams/{x}.{e}" for x in arrays for e in ("bit", "hwh")])
    except (RuntimeError, OSError) as e: sys.exit(f"Copying to the board failed: {e}")
    tests = ("check", "speed", "workloads", "power") if a.test == "all" else (a.test,);  bad = 0
    for x, t, r in [(x, t, r) for t in tests for r in range(1, (a.rounds if t == "power" else 1) + 1) for x in arrays if t != "workloads" or x in ("base600", "twa")]:
        start = time.time();  name = f"{x}_{t}" + (f"_{r}" if t == "power" else "");  print(f"  {name:18}", end="", flush=True)
        try: line = next(l for l in b.measure(x, t, r, ["--seed", str(a.seed)] if a.seed else []).splitlines() if l.startswith("JSON "))
        except (RuntimeError, OSError, StopIteration) as e: bad += 1;  print("FAILED  ", e, flush=True);  continue
        (out / f"{name}.txt").write_text(line + "\n");  print(f"{time.time() - start:5.0f} s   {summary(json.loads(line[5:]))}", flush=True)
    print(flush=True);  subprocess.run([sys.executable, str(HERE.parent / "results" / "make_tables.py"), str(out)]);  sys.exit(bool(bad))
