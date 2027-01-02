# Results on the ZCU104

## Comparison of the arrays at a DSP clock of 600 MHz (Table I of the letter)

Every array has 1,024 DSPs and multiplies INT16 matrices. Base-300 runs at 300 MHz.

|  | Base-300 | Base-600 | Base-2W | TWA |
|---|---|---|---|---|
| Activations per logic cycle | 64 | 128 | 64 | 64 |
| Throughput (GMAC/s) | 307.2 | 614.4 | 614.4 | 614.4 |
| Latency of 256 x 256 by 256 x 512 (us) | 109.38 | 55.17 | 55.60 | 55.60 |
| LUTs | 3,374 | 6,805 | 15,010 | 10,937 |
| FFs | 21,254 | 57,067 | 67,387 | 42,049 |
| BRAMs (partial sums) | 16 | 32 | 32 | 32 |
| URAMs (activations) | 15 | 29 | 15 | 15 |
| Board power (W) | 15.07 | 22.62 | 19.80 | 20.01 |
| Energy (pJ/MAC) | 49.05 | 36.82 | 32.22 | 32.56 |

LUTs, FFs and BRAMs are those of the array without the test logic. They come from the implementation reports (implementation.csv), not from the board.

## Effect of the two contributions (Fig. 4 of the letter)

|  | Weights that compute | Weights that wait in the PE | GMAC/s from 64 activations | FFs for the next weights | LUTs for the next weights |
|---|---|---|---|---|---|
| Base-300 | 1 | 1 | 307.2 | 852 | 2 |
| Base-600 | 1 | 1 | 307.2 | 868 | 2 |
| Base-2W | 2 | 2 | 614.4 | 33,736 | 8,696 |
| TWA | 2 | 0 (shared Edge Memory) | 614.4 | 8,750 | 4,714 |

## Correctness

Every 48-bit result was read back from the board and compared with NumPy: eight products per array, two of them with the largest possible sums. Then one bit of one weight was flipped on purpose.

|  | Results compared | Wrong | Flipped weight bit noticed |
|---|---|---|---|
| Base-300 | 1,048,576 | 0 | yes |
| Base-600 | 1,048,576 | 0 | yes |
| Base-2W | 1,048,576 | 0 | yes |
| TWA | 1,048,576 | 0 | yes |

## Throughput at four clock frequencies (GMAC/s)

Each value is a run of three seconds in which the signature of every product was checked.

| DSP clock (MHz); Base-300 runs at half of it | 300 | 400 | 500 | 600 |
|---|---|---|---|---|
| Base-300 | 153.6 | 204.8 | 256.0 | 307.2 |
| Base-600 | 307.2 | 409.6 | 512.0 | 614.4 |
| Base-600, only 64 activations | 153.6 | 204.8 | 256.0 | 307.2 |
| Base-2W | 307.2 | 409.6 | 512.0 | 614.4 |
| TWA | 307.2 | 409.6 | 512.0 | 614.4 |

## Fewer rows in X: share of the logic cycles in which the array computes (%)

X has T rows. For few rows, the next tile starts before its weights have been loaded, and the array waits for the Weight Loader. TWA needs at least 128 rows, because its loader
delivers one weight per column and logic cycle. This table is not a comparison of the arrays: the loaders of the four test circuits differ, and the loaders of the baselines are simple.

| Rows T | 64 | 96 | 128 | 160 | 192 | 224 | 256 |
|---|---|---|---|---|---|---|---|
| Base-300 | 61 | 91 | 100 | 100 | 100 | 100 | 100 |
| Base-600 | 30 | 46 | 61 | 76 | 91 | 100 | 100 |
| Base-2W | 38 | 57 | 76 | 95 | 100 | 100 | 100 |
| TWA | 50 | 75 | 100 | 100 | 100 | 100 | 100 |

## Six AI workloads (Fig. 5 of the letter)

The matrix products of the layers, computed with random INT16 data. The DSPs run at 600 MHz, and the arrays receive 64 activations per logic cycle. The signature of every product was checked.

| Workload | Multiplications (billions) | Base-600 (GMAC/s) | TWA (GMAC/s) | Speedup | Activation reads of TWA (% of Base-600) | The same including rows of zeros |
|---|---|---|---|---|---|---|
| Llama-2-7B, 512 tokens | 3,384.43 | 307.2 | 614.4 | 2.00 | 50.0 | 50.0 |
| ViT-B/16, 1 image | 17.56 | 295.8 | 591.9 | 2.00 | 50.2 | 49.9 |
| GPT-2, 1,024 tokens | 106.30 | 281.6 | 563.2 | 2.00 | 50.0 | 50.0 |
| ResNet-50, 1 image | 4.09 | 233.1 | 436.3 | 1.87 | 50.0 | 49.8 |
| MobileNetV2, 4 images | 1.20 | 87.0 | 125.3 | 1.44 | 69.7 | 69.7 |
| Llama-2-7B, 1 new token | 6.61 | 2.9 | 4.8 | 1.66 | 50.0 | 25.0 |

In layers with few rows, a tile is finished before the next weights are loaded, and the array waits. TWA fills its Edge Memory without a pause, while Base-600 can load new weights only after its waiting registers have become free.
Depthwise layers (MobileNetV2) use every activation for only one output, so the second weight of TWA has nothing to compute there.

Base-600 takes the rows of X in pairs and fills up an odd number of rows with a row of zeros. Like Fig. 5, the percentages leave out the reads of these zeros; the last column includes them. Only the matrix products are computed: no softmax, no normalization,
no activation functions, and no output layer over the vocabulary of the language models. `board/workloads.py` lists all layers and how they are cut into pieces.

## Power and energy

Power at the 12 V input of the whole board, including the processor and the test circuit. Mean of the rounds, smallest and largest value in brackets. Base power: the same circuit with its array clock almost stopped.

|  | DSP clock (MHz) | Board power (W) | Base power (W) | Energy (pJ/MAC) |
|---|---|---|---|---|
| Base-300 | 150 | 12.52 (12.51-12.55) | 10.03 | 81.52 |
| Base-300 | 200 | 13.34 (13.33-13.35) | 10.03 | 65.15 |
| Base-300 | 250 | 14.20 (14.18-14.21) | 10.03 | 55.47 |
| Base-300 | 300 | 15.07 (15.06-15.07) | 10.03 | 49.05 |
| Base-600 | 300 | 16.05 (16.02-16.11) | 10.22 | 52.25 |
| Base-600 | 400 | 18.17 (18.13-18.24) | 10.22 | 44.36 |
| Base-600 | 500 | 20.37 (20.34-20.41) | 10.22 | 39.78 |
| Base-600 | 600 | 22.62 (22.53-22.67) | 10.22 | 36.82 |
| Base-600, only 64 activations | 300 | 15.76 (15.74-15.80) | 10.22 | 102.63 |
| Base-600, only 64 activations | 400 | 17.79 (17.76-17.84) | 10.22 | 86.87 |
| Base-600, only 64 activations | 500 | 19.90 (19.88-19.92) | 10.22 | 77.73 |
| Base-600, only 64 activations | 600 | 22.05 (21.98-22.08) | 10.22 | 71.77 |
| Base-2W | 300 | 14.78 (14.77-14.78) | 10.14 | 48.11 |
| Base-2W | 400 | 16.39 (16.38-16.41) | 10.14 | 40.03 |
| Base-2W | 500 | 18.08 (18.07-18.09) | 10.14 | 35.30 |
| Base-2W | 600 | 19.80 (19.77-19.81) | 10.14 | 32.22 |
| TWA | 300 | 14.87 (14.86-14.88) | 10.14 | 48.39 |
| TWA | 400 | 16.53 (16.51-16.55) | 10.14 | 40.35 |
| TWA | 500 | 18.25 (18.23-18.27) | 10.14 | 35.65 |
| TWA | 600 | 20.01 (19.98-20.02) | 10.14 | 32.56 |

## Where the logic goes

FFs and LUTs of the array alone, by purpose.

| FFs / LUTs | activations | next weights | partial sums | control | sum |
|---|---|---|---|---|---|
| Base-300 | 16,384 / 544 | 852 / 2 | 2,560 / 2,516 | 1,458 / 312 | 21,254 / 3,374 |
| Base-600 | 41,484 / 1,156 | 868 / 2 | 12,800 / 5,408 | 1,915 / 239 | 57,067 / 6,805 |
| Base-2W | 16,384 / 512 | 33,736 / 8,696 | 12,872 / 5,408 | 4,395 / 394 | 67,387 / 15,010 |
| TWA | 16,384 / 512 | 8,750 / 4,714 | 12,800 / 5,408 | 4,115 / 304 | 42,049 / 10,937 |

## Implementation

AMD Vivado 2022.1, device xczu7ev-ffvc1156-2-e, all timing constraints met at a DSP clock of 600 MHz and a logic clock of 300 MHz (Base-300: 300 MHz).

|  | DSPs | Whole design: LUTs | FFs | Setup slack (ns) | Hold slack (ns) |
|---|---|---|---|---|---|
| Base-300 | 1,024 | 6,868 | 28,343 | +0.027 | +0.011 |
| Base-600 | 1,024 | 11,088 | 68,441 | +0.012 | +0.010 |
| Base-2W | 1,024 | 19,315 | 75,660 | +0.018 | +0.006 |
| TWA | 1,024 | 15,234 | 50,329 | +0.006 | +0.011 |

## Register bits per PE of a TPU-style array, 256 x 256 PEs, INT16 (model, not part of the letter)

|  | Bits per PE |
|---|---|
| one weight computes, one waits (original TPU) | 89.00 |
| two weights compute, two wait | 121.00 |
| two weights compute, replaced in place (TWA) | 93.34 |

## Every number of the letter, computed again from the raw files

| Place in the letter | Letter | Computed here |  |
|---|---|---|---|
| Abstract, conventional array and TWA (GMAC/s) | 307 614 | 307 614 | equal |
| Table I, throughput (GMAC/s) | 307 614 614 614 | 307 614 614 614 | equal |
| Table I, latency (us) | 109.38 55.17 55.60 55.60 | 109.38 55.17 55.60 55.60 | equal |
| Table I, LUTs | 3,374 6,805 15,010 10,937 | 3,374 6,805 15,010 10,937 | equal |
| Table I, FFs | 21,254 57,067 67,387 42,049 | 21,254 57,067 67,387 42,049 | equal |
| Table I, BRAMs | 16 32 32 32 | 16 32 32 32 | equal |
| Table I, URAMs (activations) | 15 29 15 15 | 15 29 15 15 | equal |
| Table I, board power (W) | 15.07 22.62 19.80 20.01 | 15.07 22.62 19.80 20.01 | equal |
| Table I, energy (pJ/MAC) | 49.05 36.82 32.22 32.56 | 49.05 36.82 32.22 32.56 | equal |
| Fig. 4(b), GMAC/s from 64 activations | 307 307 614 614 | 307 307 614 614 | equal |
| Fig. 4(c), FFs for the next weights | 0.9K 0.9K 33.7K 8.8K | 0.9K 0.9K 33.7K 8.8K | equal |
| Fig. 4(d), LUTs for the next weights | 2 2 8.7K 4.7K | 2 2 8.7K 4.7K | equal |
| Abstract, fewer LUTs and FFs than Base-2W | 27% 38% | 27% 38% | equal |
| IV-A, TWA against Base-600 with 64 activations at 300, 400, 500, 600 MHz | 2.00 2.00 2.00 2.00 | 2.00 2.00 2.00 2.00 | equal |
| IV-B, fewer FFs and LUTs for the next weights than Base-2W | 74% 46% | 74% 46% | equal |
| IV-B, against Base-600: fewer FFs, more LUTs | 26% 61% | 26% 61% | equal |
| IV-B, these LUTs as a share of the FPGA | 1.8% | 1.8% | equal |
| IV-C, less power than Base-600, more than Base-2W (W) | 2.61 0.21 | 2.61 0.21 | equal |
| IV-C, less energy per MAC than Base-600 and Base-300 | 12% 34% | 12% 34% | equal |
| Fig. 5, speedup over Base-600 for the six workloads | 2.00 2.00 2.00 1.87 1.44 1.66 | 2.00 2.00 2.00 1.87 1.44 1.66 | equal |
| Fig. 5, activation reads (% of Base-600) | 50 50 50 50 70 50 | 50 50 50 50 70 50 | equal |
