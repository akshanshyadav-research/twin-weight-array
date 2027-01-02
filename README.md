# Both Weights Work: the Twin-Weight Array (TWA)

This repository accompanies the letter *Both Weights Work: In-Place Weight Replacement for Double-Clocked Systolic Arrays* by Akshansh Yadav and Palash Das (manuscript, 2027). It contains what is needed to understand the technique and to repeat the measurements on an AMD ZCU104 board: the four circuits as bitstreams, the scripts that upload and run them, the raw output of our board, a model of the arrays, and a website with moving diagrams. The Verilog sources are not part of the repository.

![A chain of 16 processing elements (PEs) while its weights are replaced: the new weights enter each PE directly after the last use of the old ones, and no PE is idle](docs/media/replacement.gif)

A weight-stationary systolic array keeps its weights in a grid of processing elements (PEs) and must replace all of them for every block (tile) of the weight matrix. Existing arrays either keep the next weight in a second register of every PE, where it only waits, or stop until the new weights are loaded. In TWA, both registers of a PE compute, and the new weights overwrite the old ones directly after their last use.

**Website: <https://akshanshyadav-research.github.io/twin-weight-array/>**. It explains the technique step by step with diagrams that can be stopped and stepped, shows all results, and can compute the complete matrix product of the letter in the browser. It also works without an internet connection: download the repository and open `docs/index.html` in a browser.

## Results

Four arrays with 1,024 DSPs each, INT16, measured on the ZCU104:

| | Base-300 | Base-600 | Base-2W | **TWA** |
|---|---:|---:|---:|---:|
| Weights that compute / wait in a PE | 1 / 1 | 1 / 1 | 2 / 2 | **2 / 0** |
| DSP clock (MHz) | 300 | 600 | 600 | **600** |
| Activations per logic cycle | 64 | 128 | 64 | **64** |
| Throughput (GMAC/s) | 307 | 614 | 614 | **614** |
| Latency (µs) | 109.38 | 55.17 | 55.60 | **55.60** |
| LUTs | 3,374 | 6,805 | 15,010 | **10,937** |
| FFs | 21,254 | 57,067 | 67,387 | **42,049** |
| BRAMs | 16 | 32 | 32 | **32** |
| URAMs (activations) | 15 | 29 | 15 | **15** |
| Board power (W) | 15.07 | 22.62 | 19.80 | **20.01** |
| Energy (pJ/MAC) | 49.05 | 36.82 | 32.22 | **32.56** |
| Wrong results of 1,048,576 | 0 | 0 | 0 | **0** |

The latency is that of a 256 × 256 activation matrix times a 256 × 512 weight matrix. LUTs, FFs, and BRAMs are those of the arrays without the test logic and come from the implementation reports. Power is that of the whole board. With the same activations, TWA doubles the throughput of the conventional array. Compared with Base-2W, an equally fast array with waiting registers, it requires 27% fewer LUTs and 38% fewer FFs.

### Six AI workloads

The matrix products of the layers of six language and vision workloads, computed on the board with random INT16 data (Fig. 5 of the letter). The DSPs of both arrays run at 600 MHz, and both arrays receive 64 activations per logic cycle.

| Workload | Base-600 (GMAC/s) | TWA (GMAC/s) | **Speedup** | Activation reads of TWA (% of Base-600) |
|---|---:|---:|---:|---:|
| Llama-2-7B, 512 tokens | 307.2 | 614.4 | **2.00×** | 50 |
| ViT-B/16, 1 image | 295.8 | 591.9 | **2.00×** | 50 |
| GPT-2, 1,024 tokens | 281.6 | 563.2 | **2.00×** | 50 |
| ResNet-50, 1 image | 233.1 | 436.3 | **1.87×** | 50 |
| MobileNetV2, 4 images | 87.0 | 125.3 | **1.44×** | 70 |
| Llama-2-7B, 1 new token | 2.9 | 4.8 | **1.66×** | 50 |

The speedup is lower if a tile is finished before the next weights are loaded (ResNet-50, one new token), and in depthwise layers, which use every activation for only one output (MobileNetV2). The other functions of the networks and the output layer of the language models are not included. [board/workloads.py](board/workloads.py) lists all layers, and `python3 results/plot_workloads.py` draws the figure.

[results/TABLES.md](results/TABLES.md) contains all tables: throughput and power at four clock frequencies, fewer rows in the activation matrix, the logic by purpose, timing, and every number of the letter next to the value computed from the raw files.

## The three contributions

### 1. Twin-Weight PE

Each activation stays in a PE for two DSP cycles. It is multiplied by the first weight in the first cycle and by the second weight in the second cycle. The doubled clock therefore requires no additional activations.

![A conventional PE is idle in every second cycle, the Twin-Weight PE is always busy](docs/media/pe.gif)

### 2. In-Place Weight Replacement

The partial sums climb by one PE per DSP cycle, so each PE finishes the old tile one cycle after the PE below it. The new weights arrive at the same pace from a small memory shared by 16 PEs (the Edge Memory), over one bus for the even and one for the odd PEs (picture at the top). In the cycle in which a new weight enters a PE, it is already used. No weight waits in a PE, and the array does not stop.

### 3. Hardware Evaluation

TWA and three baselines run on the same board. Base-300 is a conventional array, Base-600 is the same array with a doubled DSP clock, and Base-2W computes with two weights but keeps the next two in registers beside every DSP.

![One matrix product on the four arrays, slowed down](docs/media/race.gif)

## Check the results

### In the browser

Open the [website](https://akshanshyadav-research.github.io/twin-weight-array/) and choose "Check it yourself". The model computes 131,072 results, compares them with an ordinary multiplication, and shows the number of logic cycles next to the number that the board counted. One weight bit can be flipped on purpose to see that the check notices it.

### On any computer

Python 3.8 or newer and NumPy are required. The script takes less than a minute.

```
python3 check.py
```

```
circuits  8 files, all checksums are equal
model     35 products with 901,120 results, 0 wrong.
          1,024 of 1,024 lines are equal (16 DSPs, 64 DSP cycles around the change of a tile).
          1,064 of 1,064 counters are equal.
          In-place replacement saves 23 % of the register bits of two working and two waiting weights.
scripts   4,194,304 results of the four arrays compared on the emulated board, 0 wrong, flipped weight bits noticed
          428 cycle counts equal to those measured on the real board
tables    73 of 73 numbers of the letter are equal to those computed from the raw files.
website   diagrams: 1024 of 1024 lines of the hardware record are equal
          5 products computed by the browser model, 0 wrong, same number of logic cycles as on the board

ALL CHECKS PASSED (17 s)
```

### On a ZCU104 board

The board needs the PYNQ image and a network connection. One command copies the circuits, runs the tests, and prints your numbers next to those of the letter. [board/README.md](board/README.md) describes the setup and every test.

```
python3 board/run_from_pc.py 192.168.2.99 check      # correctness, 2 minutes
python3 board/run_from_pc.py 192.168.2.99 workloads  # the six AI workloads, 2 minutes
python3 board/run_from_pc.py 192.168.2.99 all        # correctness, speed, workloads, and power, 25 minutes
```

## Contents

| Folder or file | Content |
|---|---|
| [docs/](docs/) | Website and moving pictures |
| [board/](board/) | Bitstreams of the four arrays, scripts for the upload and the tests, emulated board for a trial run, method |
| [results/](results/) | Raw output of our board, all tables, and the script that computes them |
| [model/](model/) | Cycle-level model of the four arrays, record of the implemented circuit, count of the register bits |
| [tests/](tests/) | Test of the model behind the website |
| [check.py](check.py) | Runs all checks that need no board |

The model ([model/twa_model.py](model/twa_model.py)) contains every register that the letter names. While it computes, it checks the statements of Section III: an old weight is overwritten only after its last use, a new weight is used in the cycle in which it enters the PE, and each bus carries at most one weight per DSP cycle. The record ([model/hardware_record.csv](model/hardware_record.csv)) comes from the simulation of the implemented circuit and shows both weight registers of 16 DSPs in 64 DSP cycles.
