# Results on the ZCU104

## Comparison of the arrays at a DSP clock of 600 MHz (Table II of the letter)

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

|  | Weights that compute | Weights that wait in the cell | GMAC/s from 64 activations | FFs for the next weights | LUTs for the next weights |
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

## Register bits per cell of a TPU-style array, 256 x 256 cells, INT16 (model)

|  | Bits per cell |
|---|---|
| one weight computes, one waits (original TPU) | 89.00 |
| two weights compute, two wait | 121.00 |
| two weights compute, replaced in place (TWA) | 93.34 |

## Every number of the letter, computed again from the raw files

| Place in the letter | Letter | Computed here |  |
|---|---|---|---|
| Table II, throughput (GMAC/s) | 307 614 614 614 | 307 614 614 614 | equal |
| Table II, latency (us) | 109.38 55.17 55.60 55.60 | 109.38 55.17 55.60 55.60 | equal |
| Table II, LUTs | 3,374 6,805 15,010 10,937 | 3,374 6,805 15,010 10,937 | equal |
| Table II, FFs | 21,254 57,067 67,387 42,049 | 21,254 57,067 67,387 42,049 | equal |
| Table II, BRAMs | 16 32 32 32 | 16 32 32 32 | equal |
| Table II, URAMs (activations) | 15 29 15 15 | 15 29 15 15 | equal |
| Table II, board power (W) | 15.07 22.62 19.80 20.01 | 15.07 22.62 19.80 20.01 | equal |
| Table II, energy (pJ/MAC) | 49.05 36.82 32.22 32.56 | 49.05 36.82 32.22 32.56 | equal |
| Fig. 4(b), GMAC/s from 64 activations | 307 307 614 614 | 307 307 614 614 | equal |
| Fig. 4(c), FFs for the next weights | 0.9K 0.9K 33.7K 8.8K | 0.9K 0.9K 33.7K 8.8K | equal |
| Fig. 4(d), LUTs for the next weights | 2 2 8.7K 4.7K | 2 2 8.7K 4.7K | equal |
| Abstract, fewer LUTs and FFs than Base-2W | 27% 38% | 27% 38% | equal |
| IV-A, TWA against Base-600 with 64 activations at 300, 400, 500, 600 MHz | 2.00 2.00 2.00 2.00 | 2.00 2.00 2.00 2.00 | equal |
| IV-A, activations read for one product, Base-600 and TWA (MB) | 4.19 2.10 | 4.19 2.10 | equal |
| IV-B, fewer FFs and LUTs for the next weights than Base-2W | 74% 46% | 74% 46% | equal |
| IV-B, against Base-600: fewer FFs, more LUTs | 26% 61% | 26% 61% | equal |
| IV-B, these LUTs as a share of the FPGA | 1.8% | 1.8% | equal |
| IV-C, less power than Base-600, more than Base-2W (W) | 2.61 0.21 | 2.61 0.21 | equal |
| IV-C, Base-600 with 64 activations (W), more than Base-300 | 22.05 46% | 22.05 46% | equal |
| IV-C, less energy per MAC than Base-300 | 34% | 34% | equal |
| IV-C, base power of the board (about 10 W) | 10 10 10 10 | 10 10 10 10 | equal |
| IV-C, fewer register bits in a TPU-style array | 23% | 23% | equal |
