"""python3 results/make_tables.py                    results/raw -> TABLES.md, results.csv, data of the website, and a check of every number in the letter
python3 results/make_tables.py results/my_board   the same tables from your own measurement, next to the numbers of the letter"""
import csv, json, statistics as st, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "model"))
from register_bits import TABLE as BIT_TABLE, bits, saving

NAMES = {"Base-300": "base300", "Base-600": "base600", "Base-2W": "base2w", "TWA": "twa"};  ORDER = list(NAMES);  CLOCKS = (300, 400, 500, 600)
ACTIVATIONS = {"Base-300": 64, "Base-600": 128, "Base-2W": 64, "TWA": 64}
FPGA_LUTS = 230400                                                              # XCZU7EV


def load(folder, name):
    f = folder / f"{name}.txt"
    return json.loads(f.read_text().split("JSON ", 1)[1]) if f.exists() and "JSON " in f.read_text() else None


class Results:
    """All numbers of one measurement campaign; arrays or tests that were not run are left out."""
    def __init__(self, folder):
        self.check, self.speed, self.power = {}, {}, {};  self.emulated = False
        for a, f in NAMES.items():
            c, s, p = load(folder, f + "_check"), load(folder, f + "_speed"), [x for x in (load(folder, f"{f}_power_{r}") for r in (1, 2, 3)) if x]
            if c: self.check[a] = c
            if s: self.speed[a] = s
            if p: self.power[a] = p
            self.emulated |= any(x.get("emulated") for x in (c, s, *p) if x)
        for a, s in self.speed.items(): assert all(x["sig_ok"] and x["err"] == 0 for x in s["speed"] + s["rows"]), f"{a}: wrong results in the speed test"
        for a, p in self.power.items(): assert all(x["sig_ok"] and x["err"] == 0 and x["busy_to_end"] for r in p for x in r["power"]), f"{a}: wrong results in the power test"

    def run(self, a, mhz=600, half=0): return next(x for x in self.speed[a]["speed"] if x["mhz"] == mhz and x.get("half", 0) == half)
    def gmac(self, a, mhz=600, half=0): return self.run(a, mhz, half)["gmac"]
    def us(self, a): return self.run(a)["one_us"]
    def watts(self, a, mhz=600, half=0): return [x["run_w"] for r in self.power[a] for x in r["power"] if x["mhz"] == mhz and x["half"] == half]
    def w(self, a, mhz=600, half=0): return st.mean(self.watts(a, mhz, half))
    def base(self, a): return st.mean(r["base"]["base_w"] for r in self.power[a])
    def pj(self, a, mhz=600, half=0): return 1000 * self.w(a, mhz, half) / next(x["gmac"] for x in self.power[a][0]["power"] if x["mhz"] == mhz and x["half"] == half)


SIZE = {r["array"]: {k: float(v) if "." in v else int(v) for k, v in r.items() if k != "array"} for r in csv.DictReader(open(HERE / "implementation.csv"))}
K = lambda v: f"{v / 1000:.1f}K" if v > 99 else str(v)
less = lambda new, old: f"{100 * (1 - new / old):.0f}%"
more = lambda new, old: f"{100 * (new / old - 1):.0f}%"
table = lambda head, rows: "| " + " | ".join(head) + " |\n|" + "---|" * len(head) + "\n" + "\n".join("| " + " | ".join(map(str, r)) + " |" for r in rows) + "\n"


def letter(R):
    """(place in the letter, number as printed there, the same number computed from the raw files)"""
    B3, B6, B2, T = ORDER;  s, ff, lut = SIZE, "ff_next_weights", "lut_next_weights"
    rows = [("Table II, throughput (GMAC/s)", "307 614 614 614", " ".join(f"{R.gmac(a):.0f}" for a in ORDER)),
            ("Table II, latency (us)", "109.38 55.17 55.60 55.60", " ".join(f"{R.us(a):.2f}" for a in ORDER)),
            ("Table II, LUTs", "3,374 6,805 15,010 10,937", " ".join(f"{s[a]['lut']:,}" for a in ORDER)),
            ("Table II, FFs", "21,254 57,067 67,387 42,049", " ".join(f"{s[a]['ff']:,}" for a in ORDER)),
            ("Table II, BRAMs", "16 32 32 32", " ".join(str(s[a]["bram"]) for a in ORDER)),
            ("Table II, URAMs (activations)", "15 29 15 15", " ".join(str(s[a]["uram_activations"]) for a in ORDER)),
            ("Table II, board power (W)", "15.07 22.62 19.80 20.01", " ".join(f"{R.w(a):.2f}" for a in ORDER)),
            ("Table II, energy (pJ/MAC)", "49.05 36.82 32.22 32.56", " ".join(f"{R.pj(a):.2f}" for a in ORDER)),
            ("Fig. 4(b), GMAC/s from 64 activations", "307 307 614 614", " ".join(f"{R.gmac(a, half=int(a == B6)):.0f}" for a in ORDER)),
            ("Fig. 4(c), FFs for the next weights", "0.9K 0.9K 33.7K 8.8K", " ".join(K(s[a][ff]) for a in ORDER)),
            ("Fig. 4(d), LUTs for the next weights", "2 2 8.7K 4.7K", " ".join(K(s[a][lut]) for a in ORDER)),
            ("Abstract, fewer LUTs and FFs than Base-2W", "27% 38%", f"{less(s[T]['lut'], s[B2]['lut'])} {less(s[T]['ff'], s[B2]['ff'])}"),
            ("IV-A, TWA against Base-600 with 64 activations at 300, 400, 500, 600 MHz", "2.00 2.00 2.00 2.00", " ".join(f"{R.gmac(T, m) / R.gmac(B6, m, 1):.2f}" for m in CLOCKS)),
            ("IV-A, activations read for one product, Base-600 and TWA (MB)", "4.19 2.10", f"{256 * 256 * 32 * 2 / 1e6:.2f} {256 * 256 * 16 * 2 / 1e6:.2f}"),
            ("IV-B, fewer FFs and LUTs for the next weights than Base-2W", "74% 46%", f"{less(s[T][ff], s[B2][ff])} {less(s[T][lut], s[B2][lut])}"),
            ("IV-B, against Base-600: fewer FFs, more LUTs", "26% 61%", f"{less(s[T]['ff'], s[B6]['ff'])} {more(s[T]['lut'], s[B6]['lut'])}"),
            ("IV-B, these LUTs as a share of the FPGA", "1.8%", f"{100 * (s[T]['lut'] - s[B6]['lut']) / FPGA_LUTS:.1f}%"),
            ("IV-C, less power than Base-600, more than Base-2W (W)", "2.61 0.21", f"{R.w(B6) - R.w(T):.2f} {R.w(T) - R.w(B2):.2f}"),
            ("IV-C, Base-600 with 64 activations (W), more than Base-300", "22.05 46%", f"{R.w(B6, half=1):.2f} {more(R.w(B6, half=1), R.w(B3))}"),
            ("IV-C, less energy per MAC than Base-300", "34%", less(R.pj(T), R.pj(B3))),
            ("IV-C, base power of the board (about 10 W)", "10 10 10 10", " ".join(f"{R.base(a):.0f}" for a in ORDER)),
            ("IV-C, fewer register bits in a TPU-style array", "23%", f"{100 * saving:.0f}%")]
    return rows


def tables(R, title):
    o = [f"# {title}\n"];  p = o.append
    if R.emulated: p("> **Emulated board.** These numbers come from a software model and were not measured.\n")
    have = [a for a in ORDER if a in R.speed]
    if have:
        p("## Comparison of the arrays at a DSP clock of 600 MHz (Table II of the letter)\n\nEvery array has 1,024 DSPs and multiplies INT16 matrices. Base-300 runs at 300 MHz.\n")
        rows = [["Activations per logic cycle"] + [ACTIVATIONS[a] for a in have], ["Throughput (GMAC/s)"] + [f"{R.gmac(a):.1f}" for a in have], ["Latency of 256 x 256 by 256 x 512 (us)"] + [f"{R.us(a):.2f}" for a in have]]
        rows += [[t] + [f"{SIZE[a][k]:,}" for a in have] for t, k in (("LUTs", "lut"), ("FFs", "ff"), ("BRAMs (partial sums)", "bram"), ("URAMs (activations)", "uram_activations"))]
        if all(a in R.power for a in have): rows += [["Board power (W)"] + [f"{R.w(a):.2f}" for a in have], ["Energy (pJ/MAC)"] + [f"{R.pj(a):.2f}" for a in have]]
        p(table([""] + have, rows))
        p("LUTs, FFs and BRAMs are those of the array without the test logic. They come from the implementation reports (implementation.csv), not from the board.\n")
        p("## Effect of the two contributions (Fig. 4 of the letter)\n");  p(table(["", "Weights that compute", "Weights that wait in the cell", "GMAC/s from 64 activations", "FFs for the next weights", "LUTs for the next weights"],
          [[a, 2 if a in ("Base-2W", "TWA") else 1, {"Base-2W": 2, "TWA": "0 (shared Edge Memory)"}.get(a, 1), f"{R.gmac(a, half=int(a == 'Base-600')):.1f}", f"{SIZE[a]['ff_next_weights']:,}", f"{SIZE[a]['lut_next_weights']:,}"] for a in have]))
    if R.check:
        p("## Correctness\n\nEvery 48-bit result was read back from the board and compared with NumPy: eight products per array, two of them with the largest possible sums. Then one bit of one weight was flipped on purpose.\n")
        p(table(["", "Results compared", "Wrong", "Flipped weight bit noticed"], [[a, f"{sum(x['values'] for x in c['checks']):,}", sum(x["wrong"] for x in c["checks"]), "yes" if c["wrong_bit_noticed"] and c["ok_after_repair"] else "NO"] for a, c in R.check.items()]))
    if have:
        p("## Throughput at four clock frequencies (GMAC/s)\n\nEach value is a run of three seconds in which the signature of every product was checked.\n")
        rows = [[a + (", only 64 activations" if h else "")] + [f"{R.gmac(a, m, h):.1f}" for m in CLOCKS] for a, h in [(x, h) for x in have for h in ((0, 1) if x == "Base-600" else (0,))]]
        p(table(["DSP clock (MHz); Base-300 runs at half of it"] + [str(m) for m in CLOCKS], rows))
        p("## Fewer rows in X: share of the logic cycles in which the array computes (%)\n\nX has T rows. For few rows, the next tile starts before its weights have been loaded, and the array waits for the Weight Loader. TWA needs at least 128 rows, because its loader")
        p("delivers one weight per column and logic cycle. This table is not a comparison of the arrays: the loaders of the four test circuits differ, and the loaders of the baselines are simple.\n")
        p(table(["Rows T"] + [str(x["T"]) for x in R.speed[have[0]]["rows"]], [[a] + [f"{100 * x['rep'] * x['min_cycles'] / x['total']:.0f}" for x in R.speed[a]["rows"]] for a in have]))
    if R.power:
        p("## Power and energy\n\nPower at the 12 V input of the whole board, including the processor and the test circuit. Mean of the rounds, smallest and largest value in brackets. Base power: the same circuit with its array clock almost stopped.\n")
        rows = [[a + (", only 64 activations" if h else ""), m // (2 if a == "Base-300" else 1), f"{R.w(a, m, h):.2f} ({min(R.watts(a, m, h)):.2f}-{max(R.watts(a, m, h)):.2f})", f"{R.base(a):.2f}", f"{R.pj(a, m, h):.2f}"] for a in R.power for h in ((0, 1) if a == "Base-600" else (0,)) for m in CLOCKS]
        p(table(["", "DSP clock (MHz)", "Board power (W)", "Base power (W)", "Energy (pJ/MAC)"], rows))
    if title.startswith("Results"):
        p("## Where the logic goes\n\nFFs and LUTs of the array alone, by purpose.\n")
        parts = ("activations", "next_weights", "partial_sums", "control");  p(table(["FFs / LUTs"] + [x.replace("_", " ") for x in parts] + ["sum"], [[a] + [f"{SIZE[a]['ff_' + x]:,} / {SIZE[a]['lut_' + x]:,}" for x in parts] + [f"{SIZE[a]['ff']:,} / {SIZE[a]['lut']:,}"] for a in ORDER]))
        p("## Implementation\n\nAMD Vivado 2022.1, device xczu7ev-ffvc1156-2-e, all timing constraints met at a DSP clock of 600 MHz and a logic clock of 300 MHz (Base-300: 300 MHz).\n")
        p(table(["", "DSPs", "Whole design: LUTs", "FFs", "Setup slack (ns)", "Hold slack (ns)"], [[a, f"{SIZE[a]['dsp']:,}", f"{SIZE[a]['whole_design_lut']:,}", f"{SIZE[a]['whole_design_ff']:,}", f"+{SIZE[a]['setup_slack_ns']:.3f}", f"+{SIZE[a]['hold_slack_ns']:.3f}"] for a in ORDER]))
        p("## Register bits per cell of a TPU-style array, 256 x 256 cells, INT16 (model)\n");  p(table(["", "Bits per cell"], [[n, f"{bits(w, x):.2f}"] for n, w, x in BIT_TABLE]))
    return o


def website_data(R):
    d = dict(order=ORDER, clocks=list(CLOCKS), activations=ACTIVATIONS, luts_of_fpga=FPGA_LUTS, register_bits={n: round(bits(w, x), 2) for n, w, x in BIT_TABLE}, arrays={})
    for a in ORDER:
        c = R.check[a]
        d["arrays"][a] = dict(gmac={m: round(R.gmac(a, m), 1) for m in CLOCKS}, us=round(R.us(a), 2), cycles=R.run(a)["one_total"], watts={m: round(R.w(a, m), 2) for m in CLOCKS}, range=[round(f(R.watts(a)), 2) for f in (min, max)],
            base=round(R.base(a), 2), pj={m: round(R.pj(a, m), 2) for m in CLOCKS}, compared=sum(x["values"] for x in c["checks"]), wrong=sum(x["wrong"] for x in c["checks"]), size=SIZE[a],
            rows={x["T"]: round(100 * x["rep"] * x["min_cycles"] / x["total"]) for x in R.speed[a]["rows"]})
    h = d["arrays"]["Base-600"];  h["gmac64"] = {m: round(R.gmac("Base-600", m, 1), 1) for m in CLOCKS};  h["watts64"] = round(R.w("Base-600", half=1), 2)
    return "// made by results/make_tables.py from the raw files of the board, do not edit\nvar RESULTS = " + json.dumps(d, separators=(",", ":")) + ";\n"


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "raw";  R = Results(folder)
    if not (R.check or R.speed or R.power): sys.exit(f"no results in {folder}")
    if folder.resolve() == HERE / "raw":
        lines = letter(R);  bad = [r for r in lines if r[1] != r[2]];  n = sum(len(r[1].split()) for r in lines)
        o = tables(R, "Results on the ZCU104")
        o.append("## Every number of the letter, computed again from the raw files\n\n" + table(["Place in the letter", "Letter", "Computed here", ""], [[a, b, c, "equal" if b == c else "DIFFERENT"] for a, b, c in lines]))
        (HERE / "TABLES.md").write_text("\n".join(o).replace("\n\n\n", "\n\n"))
        with open(HERE / "results.csv", "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n");  w.writerow(["array", "activations_per_logic_cycle", "dsp_clock_mhz", "throughput_gmac_s", "board_power_w", "board_power_min_w", "board_power_max_w", "base_power_w", "energy_pj_per_mac"])
            for a in ORDER:
                for h in ((0, 1) if a == "Base-600" else (0,)):
                    for m in CLOCKS: w.writerow([a, 64 if h else ACTIVATIONS[a], m // (2 if a == "Base-300" else 1), f"{R.gmac(a, m, h):.2f}", f"{R.w(a, m, h):.3f}", f"{min(R.watts(a, m, h)):.3f}", f"{max(R.watts(a, m, h)):.3f}", f"{R.base(a):.3f}", f"{R.pj(a, m, h):.2f}"])
        (HERE.parent / "docs" / "js" / "results-data.js").write_text(website_data(R))
        for r in bad: print("DIFFERENT:", *r, sep="  ")
        print(f"{n - sum(len(r[1].split()) for r in bad)} of {n} numbers of the letter are equal to those computed from the raw files.");  sys.exit(bool(bad))
    (folder / "TABLES.md").write_text("\n".join(tables(R, "Your measurement")).replace("\n\n\n", "\n\n"))
    if R.emulated: print("EMULATED BOARD: these numbers were not measured.\n")
    L = Results(HERE / "raw");  print(f"{'':10}{'results':>12}{'wrong':>7}{'GMAC/s':>16}{'latency (us)':>18}{'board power (W)':>18}\n{'':10}{'compared':>12}{'':7}{'letter / yours':>16}{'letter / yours':>18}{'letter / yours':>18}")
    for a in (a for a in ORDER if a in R.check or a in R.speed or a in R.power):
        c = R.check.get(a);  pair = lambda f, have: f"{f(L):.2f} / {f(R):.2f}" if have else "-"
        print(f"{a:10}{sum(x['values'] for x in c['checks']) if c else 0:12,}{sum(x['wrong'] for x in c['checks']) if c else '-':>7}{f'{L.gmac(a):.1f} / {R.gmac(a):.1f}' if a in R.speed else '-':>16}{pair(lambda r: r.us(a), a in R.speed):>18}{pair(lambda r: r.w(a), a in R.power):>18}")
    print(f"\nAll tables: {folder / 'TABLES.md'}")
