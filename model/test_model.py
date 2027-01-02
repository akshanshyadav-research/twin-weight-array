"""python3 model/test_model.py        checks the technique without a board (about 10 seconds, needs only NumPy)

1. The cycle-level model of every array multiplies INT16 matrices, also the product of the letter (256 x 256 by 256 x 512).
   Every result is compared with an ordinary matrix multiplication.
2. The registers of the model are compared with hardware_record.csv, which was written by the simulation of the implemented
   circuit: both weight registers, the choice of the multiplier, the activation and both Weight Buses, cycle by cycle.
3. The cycle counts of the model are compared with all counters that were read from the board (results/raw).
4. The register bits of a TPU-style array are counted.
"""
import csv, json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from twa_model import simulate, logic_cycles, ARRAYS
from register_bits import TABLE, bits, saving

HERE = Path(__file__).resolve().parent
RAW = HERE.parent / "results" / "raw"
sys.path.insert(0, str(HERE.parent / "board"))
from workloads import OUTPUTS

FILES = {"Base-300": "base300", "Base-600": "base600", "Base-2W": "base2w", "TWA": "twa"}


def product(case):
    array, supply, T, K, M, seed = case
    r = np.random.default_rng(seed)
    X, W = r.integers(-32768, 32768, (T, K), dtype=np.int64), r.integers(-32768, 32768, (K, M), dtype=np.int64)
    if seed == 0: X[:], W[:, ::2], W[:, 1::2] = -32768, -32768, 32767          # the largest sums of both signs
    s = simulate(array, X, W, supply)
    return case, s, int((s.Y != X @ W).sum())


def check_products():
    print("1. Cycle-level model against an ordinary matrix multiplication\n")
    kinds = [("Base-300", None), ("Base-600", None), ("Base-600", 64), ("Base-2W", None), ("TWA", None)]
    cases = [(a, s, 256, 256, 512, 7) for a, s in kinds] + [(a, s, T, 128, 64, seed) for a, s in kinds for T in (64, 128, 192) for seed in (0, 1)]
    with ProcessPoolExecutor(5) as pool: done = list(pool.map(product, cases))
    print("   X 256 x 256 by W 256 x 512    activations per   activations     logic      PEs     results   wrong")
    print("                                 logic cycle       read            cycles   idle")
    for (a, s, T, K, M, _), r, wrong in done[:5]:
        print(f"   {a:30}{s or ARRAYS[a]['supply']:8}{r.activations:18,}{logic_cycles(a, T, K, M, supply=s).total:14,}{100 * r.idle / (r.idle + r.products):7.0f} %{r.Y.size:12,}{wrong:8}")
    assert all(w == 0 for _, _, w in done), "a result is wrong"
    base, half, twa = done[1][1], done[2][1], done[4][1]
    assert twa.idle == 0 and twa.activations * 2 == base.activations and twa.bus_words == 1 and twa.one_bus_words == 2 and half.idle > 0.99 * half.products
    print(f"\n   {len(done)} products with {sum(r.Y.size for _, r, _ in done):,} results, 0 wrong.")
    print(f"   TWA replaced {twa.replaced:,} weights while it computed. Each one was overwritten only after its last use, no PE was idle")
    print("   for a single DSP cycle, and no Weight Bus carried more than one weight per DSP cycle (one bus per chain would need two).\n")


def check_record():
    # In the record every weight carries its own name (64 * tile + 32 * first or second + DSP) and every activation its number,
    # so the registers themselves say what they hold.  The new tile starts with activation 25.
    rows, T = list(csv.DictReader(open(HERE / "hardware_record.csv"))), 25
    X = np.concatenate([np.repeat(np.arange(T * k, T * k + T)[:, None], 64, 1) for k in (0, 1)], 1)
    W = np.concatenate([np.repeat((64 * k + 32 * np.array([0, 1]) + np.arange(64)[:, None] % 16), 16, 1) for k in (0, 1)])
    seen, bus = {}, {}

    def watch(d, A1, A2, from_A1, b, take):
        for i in range(16): seen[d, i] = (A1[i, 0], A2[i, 0], "A1" if from_A1[i, 0] else "A2", b[i, 0])
        bus[d] = tuple(int(A1[p:16:2, 0][take[p:16:2, 0]].sum()) for p in (0, 1))

    simulate("TWA", X, W, watch=watch, prefill=True)
    equal = 0
    for r in rows:
        d, i = int(r["dsp_cycle"]) + 2 * T, int(r["dsp"])                      # a word is on the bus one cycle before it is in register A1
        equal += seen[d, i] == (int(r["A1"]), int(r["A2"]), r["multiplier_uses"], int(r["activation"])) and bus[d + 1] == (int(r["even_bus"]), int(r["odd_bus"]))
    print("2. Registers of the model against the simulation of the implemented circuit\n")
    print(f"   {equal:,} of {len(rows):,} lines are equal (16 DSPs, {len(rows) // 16} DSP cycles around the change of a tile).\n")
    assert equal == len(rows), "the model and the circuit differ"


def check_counters():
    print("3. Cycle counts of the model against the counters read from the board\n")
    load = lambda f: json.loads(f.read_text().split("JSON ", 1)[1]);  n = same = 0
    for array, name in FILES.items():
        sets, here = 1 if array == "Base-300" else 2, 0
        runs = [(x, 256, x["rep"], 64 if x.get("half") else None) for x in load(RAW / f"{name}_speed.txt")["speed"]]
        one = [(dict(total=x["one_total"], first=x["one_first"]), 256, 1, None) for x, *_ in runs if "one_total" in x]
        rows = [(x, x["T"], x["rep"], None) for x in load(RAW / f"{name}_speed.txt")["rows"]]
        power = [(x, 256, x["checked"] // (16 * sets), 64 if x["half"] else None) for r in (1, 2, 3) for x in load(RAW / f"{name}_power_{r}.txt")["power"]]
        runs = [(*r, 256, 512, 0) for r in runs + one + rows + power]
        if (RAW / f"{name}_workloads.txt").exists():                         # the six workloads of Fig. 5: many matrix sizes, always 64 activations per logic cycle
            runs += [(x, x["t"], x["n"], 64, 64 * x["b"], OUTPUTS[name] * x["g"], x["gap"]) for x in load(RAW / f"{name}_workloads.txt")["runs"]]
        for x, T, repeats, supply, K, M, pause in runs:
            m = logic_cycles(array, T, K, M, repeats, supply, pause)
            for key, value in (("total", m.total), ("first", m.first), ("lost", m.waiting), ("tokens", m.reads)):
                if key in x: n += 1;  here += 1;  same += x[key] == value
        print(f"   {array:9} one product: {one[-1][0]['total']:6,} logic cycles measured, {logic_cycles(array, 256, 256, 512).total:6,} in the model;  {here} counters compared")
    print(f"\n   {same:,} of {n:,} counters are equal.\n")
    assert same == n, "a counter differs"


def check_bits():
    print("4. Register bits per PE of a TPU-style array with 256 x 256 PEs, INT16\n")
    for name, work, wait in TABLE: print(f"   {name:48}{bits(work, wait):8.2f}")
    print(f"\n   In-place replacement saves {100 * saving:.0f} % of the register bits of two working and two waiting weights.\n")
    assert round(100 * saving) == 23


if __name__ == "__main__":
    check_products();  check_record();  check_counters();  check_bits()
    print("MODEL CHECKS PASSED")
