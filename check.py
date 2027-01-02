"""python3 check.py        checks everything that can be checked without a board (less than a minute; needs Python 3.8 or newer and NumPy)

  circuits   the bitstreams are the files that ran on our board (SHA-256)
  model      the cycle-level model multiplies correctly and agrees with the simulation of the implemented circuit and with the counters of the board
  scripts    the board scripts run on an emulated board, all four arrays and the six workloads; this also checks the format of both memories
  tables     every number of the letter is computed again from the raw output of the board
  website    the model behind the moving diagrams (only if Node.js is installed)
"""
import hashlib, json, os, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent;  ARRAYS = ("base300", "base600", "base2w", "twa")
try: import numpy
except ImportError: sys.exit("NumPy is missing.  Install it with: python3 -m pip install numpy")


def run(*command):
    # one thread per program: several programs run side by side
    r = subprocess.run([str(c) for c in command], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, env=dict(os.environ, OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", PYTHONDONTWRITEBYTECODE="1"))
    if r.returncode: raise RuntimeError(r.stdout[-3000:])
    return r.stdout


def circuits():
    folder = ROOT / "board" / "bitstreams";  lines = [l.split() for l in (folder / "SHA256SUMS").read_text().splitlines() if l]
    for digest, name in lines:
        if hashlib.sha256((folder / name).read_bytes()).hexdigest() != digest: raise RuntimeError(f"{name} differs from the file that ran on our board")
    return f"{len(lines)} files, all checksums are equal"


def model():
    text = run(sys.executable, "model/test_model.py").splitlines();  find = lambda s: next(l.strip() for l in text if s in l)
    return "\n".join([find("products with"), find("lines are equal"), find("counters are equal"), find("of the register bits of two")])


def script(array, test):
    r = json.loads(run(sys.executable, "board/measure.py", array, test, "--emulate").split("JSON ", 1)[1])
    if test == "check":
        if not (r["wrong_bit_noticed"] and r["ok_after_repair"] and all(c["sig_ok"] for c in r["checks"])): raise RuntimeError(f"{array}: the check of the signatures failed")
        return sum(c["values"] for c in r["checks"]), sum(c["wrong"] for c in r["checks"])
    ours = json.loads((ROOT / "results" / "raw" / f"{array}_{test}.txt").read_text().split("JSON ", 1)[1]);  parts = ("runs",) if test == "workloads" else ("speed", "rows")
    if any(len(r[p]) != len(ours[p]) for p in parts) or any(a[k] != b[k] for a, b in zip(r.get("runs", []), ours.get("runs", [])) for k in ("load", "t", "b", "g", "n", "gap")): raise RuntimeError(f"{array}: other matrix products than on the board")
    pairs = [(a, b, k) for part in parts for a, b in zip(r[part], ours[part]) for k in ("total", "first", "one_total", "one_first") if k in b]
    if any(a[k] != b[k] for a, b, k in pairs): raise RuntimeError(f"{array}: a cycle count differs from the board")
    return len(pairs), 0


def tables(): return run(sys.executable, "results/make_tables.py").strip()


def website():
    node = shutil.which("node") or shutil.which("nodejs")
    if not node: return "skipped, because Node.js is not installed"
    text = run(node, "tests/test_site.js").splitlines();  return "\n".join([text[0], f"{len(text) - 1} products computed by the browser model, 0 wrong, same number of logic cycles as on the board"])


if __name__ == "__main__":
    start, bad = time.time(), 0
    with ThreadPoolExecutor(min(6, max(2, (os.cpu_count() or 2) // 2))) as pool:
        jobs = {"model": pool.submit(model), "website": pool.submit(website), "circuits": pool.submit(circuits), "tables": pool.submit(tables)}
        parts = {(a, t): pool.submit(script, a, t) for t in ("check", "speed", "workloads") for a in ARRAYS if t != "workloads" or a in ("base600", "twa")}
        for name in ("circuits", "model", "scripts", "tables", "website"):
            try:
                if name == "scripts":
                    r = {k: f.result() for k, f in parts.items()};  n, wrong = (sum(r[a, "check"][i] for a in ARRAYS) for i in (0, 1))
                    if wrong: raise RuntimeError(f"{wrong} wrong results")
                    text = f"{n:,} results of the four arrays compared on the emulated board, 0 wrong, flipped weight bits noticed\n{sum(v[0] for (a, t), v in r.items() if t != 'check'):,} cycle counts equal to those measured on the real board"
                else: text = jobs[name].result()
            except Exception as e: bad += 1;  text = f"FAILED: {e}"
            print(f"{name:10}" + text.replace("\n", "\n" + " " * 10), flush=True)
    print(f"\n{'ALL CHECKS PASSED' if not bad else str(bad) + ' PART(S) FAILED'} ({time.time() - start:.0f} s)");  sys.exit(bool(bad))
