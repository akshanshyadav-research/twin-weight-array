"""python3 results/plot_workloads.py [file.pdf]        draws Fig. 5 of the letter from results/workloads.csv (needs Matplotlib)"""
import csv, sys
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.font_manager import fontManager

ROWS = list(csv.DictReader(open(Path(__file__).resolve().parent / "workloads.csv")));  out = sys.argv[1] if len(sys.argv) > 1 else "workloads.pdf"
speedup = [float(r["twa_gmac_s"]) / float(r["base600_gmac_s"]) for r in ROWS];  reads = [float(r["twa_activation_reads_percent"]) for r in ROWS]
names = [("MobileNet", "V2, " + r["input"]) if r["workload"] == "MobileNetV2" else (r["workload"], r["input"]) for r in ROWS]
GRAY, BLUE, ORANGE = "#9AA3AF", "#1F66C1", "#E07B1A";  x = [0, 0.99, 1.95, 2.95, 3.97, 5.03]          # centers of the groups, wider for longer names

fonts = [f for f in ("Gelasio", "Georgia", "DejaVu Serif") if f in {e.name for e in fontManager.ttflist}]      # the first one that is installed
small = 0.8 if fonts[0].startswith("DejaVu") else 1                                                    # DejaVu, which comes with Matplotlib, is wider
plt.rcParams.update({"font.family": "serif", "font.serif": fonts, "font.size": 8 * small, "pdf.fonttype": 42, "axes.linewidth": 0.5})
fig, left = plt.subplots(figsize=(3.5, 1.27));  right = left.twinx()                                  # one column of the letter, in inches
base = left.bar([i - 0.27 for i in x], [1] * len(x), 0.26, color=GRAY, zorder=3);  twa = left.bar([i + 0.01 for i in x], speedup, 0.26, color=BLUE, zorder=3)
right.vlines([i + 0.35 for i in x], 0, reads, color=ORANGE, linewidth=1.1, zorder=3)
dots, = right.plot([i + 0.35 for i in x], reads, "D", color=ORANGE, markersize=4.2, markeredgecolor="white", markeredgewidth=0.4, zorder=4)
for c, v, (name, size), move in zip(x, speedup, names, (-3, 0, 0, 0, 0, 2)):
    left.text(c - 0.04, v + 0.04, f"{v:.2f}\u00d7", ha="center", va="bottom", fontweight="bold", zorder=5, bbox=dict(facecolor="white", edgecolor="none", pad=0.3))
    for text, down, points, color in ((name, -3, 7, "black"), (size, -10.8, 6.4, "#3A424C")): left.annotate(text, (c, 0), xytext=(move, down), textcoords="offset points", ha="center", va="top", fontsize=points * small, color=color)
left.set_xlim(-0.46, 5.48);  left.set_xticks([]);  left.set_ylim(0, 2.5);  left.set_yticks([0, 0.5, 1, 1.5, 2, 2.5]);  right.set_ylim(0, 75);  right.set_yticks(range(0, 76, 15))
for side, text in ((0.0155, "Relative throughput"), (0.9845, "Activation reads (%)")): fig.text(side, 0.5, text, rotation=90, ha="center", va="center", fontweight="bold")
left.grid(axis="y", color="#D5D9DE", linewidth=0.4, zorder=0);  left.set_axisbelow(True)
for a in (left, right): a.tick_params(axis="y", length=2.2, width=0.5, pad=1.2);  a.spines["top"].set_visible(False)
fig.legend([base, twa, dots], ["Base-600", "TWA, with speedup", "Activation reads (% of Base-600)"], loc="upper center", bbox_to_anchor=(0.495, 1.03), fontsize=6.95 * small, ncol=3, frameon=False,
           handlelength=0.9, handleheight=0.9, handletextpad=0.35, columnspacing=0.9, borderpad=0.1)
fig.subplots_adjust(left=0.104, right=0.9, top=0.872, bottom=0.212);  fig.savefig(out, dpi=300);  print("saved:", out)
