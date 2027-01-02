"""python3 measure.py <base300|base600|base2w|twa> <check|speed|workloads|power> [round] [--seed N] [--emulate]

Runs one test of one array on the ZCU104 (PYNQ, as root) and prints one line that starts with JSON.
  check   every result of eight products is read back and compared with NumPy, then one weight bit is flipped on purpose (25 s)
  speed   throughput and latency at 300 to 600 MHz, and with fewer rows in X (35 to 50 s)
  workloads   the matrix products of six language and vision workloads at 600 MHz, only base600 and twa (50 s)
  power   power of the whole board at 300 to 600 MHz (80 to 120 s; rounds 1, 2, 3)
--emulate uses a board that exists only in software.  It tests the scripts, it measures nothing."""
import argparse, json, os, sys, time
import numpy as np

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("array", choices=("base300", "base600", "base2w", "twa"));  p.add_argument("test", choices=("check", "speed", "workloads", "power"));  p.add_argument("round", nargs="?", type=int, default=1)
p.add_argument("--seed", type=int, default=0, help="other random matrices");  p.add_argument("--emulate", action="store_true");  a = p.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__));  sys.path.insert(0, HERE)
if a.test == "workloads" and a.array not in ("base600", "twa"): sys.exit("The workloads run on base600 and twa, the two arrays of Fig. 5.")
if a.emulate:
    if a.test == "power": sys.exit("Power can only be measured on a real board.")
    sys.path.insert(0, HERE + "/emulated_board")
from job import Job, TITLE
from bench import Bench, Meter, read, sensors

b = Bench(a.array);  CLOCKS = (300, 400, 500, 600)
out = dict(array=TITLE[a.array], test=a.test, round=a.round, seed=a.seed, start=time.strftime("%F %T"))
if a.emulate: out["emulated"] = True


def long_run(seconds, half=0):
    repeats = max(1, int(seconds * b.logic_mhz * 1e6 / (b.job.least_cycles() * (1 + half))));  t = time.time();  b.start(repeats, half=half)
    while not b.done():
        time.sleep(0.02)
        if time.time() - t > 3 * seconds + 5: raise TimeoutError("the circuit does not finish")
    e = time.time();  r = b.result();  s = r["total"] / (b.logic_mhz * 1e6)
    r.update(rep=repeats, sec=s, clock_sec=e - t, gmac=repeats * b.job.products() / s / 1e9, all_checked=r["checked"] == repeats * 16 * b.job.sets);  return r


if a.test == "check":
    out["checks"] = []
    for mhz in (300, 600):
        f = b.clock(mhz)
        for seed, largest in ((1, False), (2, False), (3, False), (4, True)):              # the last one: the largest possible sums
            b.load(Job(a.array, seed=a.seed + seed, largest=largest));  n, wrong = b.compare_all_results()
            out["checks"].append(dict(mhz=mhz, measured=f, seed=a.seed + seed, worst=largest, values=n, wrong=wrong, sig_ok=b.result()["sig_ok"]))
    b.load(Job(a.array, seed=a.seed + 1));  old = int(np.frombuffer(b.job.weight_memory().tobytes(), "<u4")[7])
    b.write(0x8001C, old ^ 0x100);  b.start(1);  b.wait();  out["wrong_bit_noticed"] = not b.result()["sig_ok"]
    b.write(0x8001C, old);  b.start(1);  b.wait();  out["ok_after_repair"] = b.result()["sig_ok"]
elif a.test == "speed":
    out["speed"], out["rows"] = [], []
    for mhz in CLOCKS:
        f = b.clock(mhz);  b.load(Job(a.array, seed=a.seed + 5));  b.start(1);  b.wait();  one = b.result();  r = long_run(3)
        out["speed"].append(dict(mhz=mhz, measured=f, one_total=one["total"], one_first=one["first"], one_us=one["total"] / b.logic_mhz, **r))
        if a.array == "base600": out["speed"].append(dict(mhz=mhz, measured=f, half=1, **long_run(3, half=1)))
    for T in (64, 96, 128, 160, 192, 224, 256):                                              # fewer rows in X: does the loader keep up?
        b.load(Job(a.array, T=T, seed=a.seed + 6));  b.start(2000);  b.wait();  out["rows"].append(dict(T=T, rep=2000, min_cycles=b.job.least_cycles(), **b.result()))
elif a.test == "workloads":
    from workloads import OUTPUTS, pieces
    out.update(measured_mhz=b.clock(600), logic_mhz=b.logic_mhz, runs=[]);  size = None
    for p in pieces(a.array):                                                                # both arrays receive 64 activations per logic cycle
        if size != (p["t"], p["b"], p["g"]):
            size = (p["t"], p["b"], p["g"]);  b.load(Job(a.array, T=p["t"], K=64 * p["b"], M=OUTPUTS[a.array] * p["g"], seed=a.seed + 31))
        b.start(p["n"], half=int(a.array == "base600"), pause=p["gap"]);  b.wait(120);  r = b.result()
        out["runs"].append(dict(p, **r, all_checked=r["checked"] == p["n"] * 16 * b.job.sets))
else:
    m = Meter();  m.start();  S = sensors();  temperature = [v for k, v in S.items() if k.startswith("temp")];  rails = {k: v for k, v in S.items() if isinstance(v, tuple)};  out["power"] = []
    rail_power = lambda: {k: read(v[0]) * read(v[1]) / 1e6 for k, v in rails.items()}
    b.clock(600);  b.load(Job(a.array, seed=a.seed + 7));  long_run(8)                        # warm up
    for mhz in (CLOCKS if a.round % 2 else CLOCKS[::-1]):
        b.clock(mhz);  b.load(Job(a.array, seed=a.seed + 7))
        for half in ((0, 1) if a.array == "base600" else (0,)):
            repeats = max(1, int(11 * b.logic_mhz * 1e6 / (b.job.least_cycles() * (1 + half))));  t0 = time.time();  b.start(repeats, half=half);  time.sleep(9);  rr = rail_power();  t1 = time.time()
            busy = b.read(0x08) & 1;  b.wait();  r = b.result();  w = m.mean(t0 + 1.5, t1)
            out["power"].append(dict(mhz=mhz, half=half, run_w=w[0], run_sd=w[1], n=w[2], busy_to_end=busy, temp=[read(x) / 1000 for x in temperature], rail_run=rr,
                                     gmac=repeats * b.job.products() / (r["total"] / (b.logic_mhz * 1e6)) / 1e9, **r))
    # base power: the same circuit with its array clock almost stopped (6.25 MHz), because DSPs at full clock go on multiplying their last data
    b.clk.write(0x200, 1 | (8 << 8));  b.clk.write(0x208, 128);  b.clk.write(0x25C, 3);  t = time.time();  time.sleep(8);  w = m.mean(t + 1.5, time.time())
    assert b.clk.read(4) & 1 and abs(b.read(0x64) / 1000 - 3.125) < 0.01
    out["base"] = dict(base_w=w[0], sd=w[1], n=w[2], temp=[read(x) / 1000 for x in temperature], rail=rail_power());  m.go = False
print("JSON " + json.dumps(out, default=lambda x: bool(x) if isinstance(x, np.bool_) else float(x)))
