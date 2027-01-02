# Raw output of the board

One file per array and test, exactly as the board printed it: `<array>_check.txt`, `<array>_speed.txt`, `<array>_power_1.txt` to `_3.txt`, and `<array>_workloads.txt`. Each file contains one line with JSON data. The measurement took place on December 31, 2026, that of the workloads on January 1, 2027. The clock of the board had not been set, so the field `start` shows January 2025.

| Field | Meaning |
|---|---|
| `kind`, `name` | number and working title of the circuit: 0 "usual, 1x clock" = Base-300, 1 "usual, 2x clock" = Base-600, 2 "two weights, waiting registers" = Base-2W, 4 "two weights, in place, quiet buses (ours)" = TWA. "Quiet buses" means that the Weight Buses keep their value while they deliver nothing. |
| `mhz` | setting of the DSP clock; the DSPs of Base-300 run at half of it |
| `measured` | logic clock in MHz, measured on the FPGA |
| `values`, `wrong` | results that were compared with NumPy, and those that differed |
| `sig_ok`, `err`, `checked` | signatures of the results equal to the expected ones, signatures that differ from those of the first product, all signatures that were computed |
| `one_total`, `one_first`, `one_us` | single product: logic cycles, logic cycles until the first result, time in microseconds |
| `total`, `rep`, `gmac` | long run: logic cycles, repetitions, throughput in GMAC/s |
| `tokens`, `lost`, `first` | reads of the activation memory, logic cycles without a read in between, logic cycles until the first result |
| `half` | 1 = Base-600 with only 64 activations per logic cycle |
| `T`, `min_cycles` | rows of X, logic cycles of one product without any waiting |
| `run_w`, `run_sd`, `n` | mean power of the board in watts, standard deviation, number of samples |
| `base` | the same for the base power |
| `runs` | the matrix products of the workloads, one entry per matrix size and workload: `load` = number of the workload (0 Llama-2-7B with 512 tokens, 1 ViT-B/16, 2 GPT-2, 3 ResNet-50, 4 MobileNetV2, 5 Llama-2-7B with one new token), `t` = rows of X, `b` = tiles of 64 inputs, `g` = groups of outputs (16 for Base-600, 32 for TWA), `n` = repetitions, `gap` = pause between two tiles in logic cycles |
| `temp`, `rail_run` | temperatures of the two supply controllers in °C, power of the single supply rails in watts |
