# Repeating the measurements on a ZCU104

This page describes how to run the four circuits of the letter on an AMD ZCU104 board, what each test does, and what output to expect. No FPGA tools are required, because the circuits are included as bitstreams.

## 1. What you need

- An AMD ZCU104 board with power supply, microSD card, and Ethernet cable
- The PYNQ image for the ZCU104 (we used version 3.0.1), see the [setup guide of PYNQ](https://pynq.readthedocs.io/en/v3.1/getting_started/zcu104_setup.html)
- A computer in the same network with Python 3.8 or newer and NumPy

## 2. Prepare the board

1. Write the PYNQ image to the microSD card, insert it, and set the boot switches to SD card as described in the setup guide.
2. Connect the Ethernet cable and switch the board on. Wait about one minute.
3. Open `http://192.168.2.99:9090` in a browser. This is the standard address if the board is connected directly to the computer. Behind a router, use the address that the router assigned. The standard password is `xilinx`.
4. If the page opens, the board is ready. Close all running notebooks (tab "Running"), because loading a circuit would disturb them.

## 3. Run the tests from your computer

```
python3 board/run_from_pc.py 192.168.2.99 check       # every result is compared, 2 minutes
python3 board/run_from_pc.py 192.168.2.99 speed       # throughput and latency, 3 minutes
python3 board/run_from_pc.py 192.168.2.99 workloads   # six AI workloads on Base-600 and TWA, 2 minutes
python3 board/run_from_pc.py 192.168.2.99 power       # power, three rounds, 18 minutes
python3 board/run_from_pc.py 192.168.2.99 all         # everything, 25 minutes
```

The script logs in to the Jupyter server of the board, copies the circuits and four Python files into the folder `twin_weight_array`, and compares the checksums. It copies only files that are missing or different, so the second run starts faster. It then runs one test after the other and stores the raw output in `results/my_board`.

Expected output (the times are approximate, and the power depends on the board):

```
  base300_check         25 s   1,048,576 results compared, 0 wrong, flipped weight bit noticed
  base600_check         25 s   1,048,576 results compared, 0 wrong, flipped weight bit noticed
  base2w_check          25 s   1,048,576 results compared, 0 wrong, flipped weight bit noticed
  twa_check             25 s   1,048,576 results compared, 0 wrong, flipped weight bit noticed
  base300_speed         34 s   307.2 GMAC/s, one product in 109.38 us, all results correct: yes
  base600_speed         49 s   614.4 GMAC/s, one product in 55.17 us, all results correct: yes
  base2w_speed          34 s   614.4 GMAC/s, one product in 55.60 us, all results correct: yes
  twa_speed             34 s   614.4 GMAC/s, one product in 55.60 us, all results correct: yes
  base600_workloads     50 s   79 matrix sizes, 161,580 products, all results correct: yes
  twa_workloads         50 s   71 matrix sizes, 161,592 products, all results correct: yes
  base300_power_1       78 s   15.07 W at 300 MHz, base power 10.04 W
  base600_power_1      121 s   22.66 W at 600 MHz, base power 10.24 W
  base2w_power_1        78 s   19.80 W at 600 MHz, base power 10.15 W
  twa_power_1           78 s   20.02 W at 600 MHz, base power 10.14 W
```

At the end, your numbers are printed next to those of the letter, and `results/my_board/TABLES.md` contains the same tables as [results/TABLES.md](../results/TABLES.md) for your board.

The copied files stay on the board. To remove them, delete the folder `twin_weight_array` in the Jupyter page.

Useful options: `--arrays twa,base600` runs only some arrays, `--rounds 1` shortens the power test, `--seed 5` uses other random matrices, and `--password` is needed if the password of the board was changed. `python3 board/run_from_pc.py --help` lists all of them.

## 4. Or run them directly on the board

Copy the repository to the board and start the script there, in a terminal of the Jupyter page or through SSH. Loading a circuit requires root rights.

```
scp -r twin-weight-array xilinx@192.168.2.99:
ssh xilinx@192.168.2.99
cd twin-weight-array/board
sudo ./run_on_board.sh check          # or speed, workloads, power, all; the names of single arrays can follow
```

## 5. What each test does

All tests multiply an activation matrix X (T × K) by a weight matrix W (K × M). Unless stated otherwise, T = 256, K = 256, and M = 512, as in the letter. The matrices contain random INT16 numbers and lie in on-chip memories, so that only the array is measured.

**check** compares results. For DSP clocks of 300 and 600 MHz, it computes eight products: three with random numbers and one with the largest possible sums at each clock. Every one of the 8 × 131,072 results is read back with all 48 bits and compared with NumPy. Afterwards, one bit of one weight in the memory of the board is flipped. The test passes only if the circuit reports different results, and correct ones again after the bit has been restored.

**speed** measures throughput and latency. At DSP clocks of 300, 400, 500, and 600 MHz, it first computes a single product (latency) and then repeats the product for three seconds without a pause (throughput). The time comes from a counter in the circuit that counts logic cycles, and the clock is measured on the FPGA. The circuit computes a signature of all results of every product and compares it with that of the first product, and the script compares the first one with the expected results. Base-600 runs a second time with only 64 activations per logic cycle, which shows that a faster clock alone brings no benefit. Finally, X gets fewer rows (T = 64 to 256), which shows from which size on the Weight Loader keeps up.

**workloads** computes the matrix products of six language and vision workloads (Fig. 5 of the letter) on Base-600 and TWA. [workloads.py](workloads.py) lists every layer. A layer that is larger than the memories of the test circuit is cut into pieces, a smaller one is filled up with zeros, and every piece runs as often as it occurs in the workload. Both arrays run at a DSP clock of 600 MHz and receive 64 activations per logic cycle. The circuit compares the signature of every product, as in the speed test. The matrices are random, because the number of cycles does not depend on the values. The other functions of the networks (softmax, normalization, activation functions) and the output layer over the vocabulary of the language models are not included.

**power** measures the power of the whole board with the sensor at its 12 V input (INA226). After a warm-up of eight seconds, every clock frequency runs for eleven seconds, and the power is averaged from second 1.5 to second 9. The base power is measured with the same circuit while its clock is almost stopped (6.25 MHz). Three rounds are averaged. The second round runs through the clock frequencies in reverse order, so that a slowly rising temperature does not favor one of them. Our three rounds differed by at most 0.15 W.

Base-300 uses the same clock settings, but its DSPs run at half of the frequency, i.e., at 300 MHz for the setting 600.

## 6. How the numbers follow from the raw output

| Number | Computation |
|---|---|
| Latency | logic cycles of a single product / logic clock |
| Throughput | repetitions × T × K × M / (logic cycles of the run / logic clock) |
| Throughput of a workload | multiplications of all its layers / (logic cycles of all its runs / logic clock) |
| Energy per MAC | mean board power / throughput |

For TWA, one product takes 16,679 logic cycles. It consists of 64 tiles (K / 64 = 4 blocks of rows times M / 32 = 16 groups of columns). Each tile takes 256 logic cycles, one for each row of X. The sums of the second weights leave in one more pass of 256 logic cycles, and the pipeline of the test circuit adds 39: 64 × 256 + 256 + 39 = 16,679. At 300 MHz, this corresponds to 55.60 µs. The model computes the numbers of all arrays in the same way ([model/twa_model.py](../model/twa_model.py), function `logic_cycles`).

`python3 results/make_tables.py` computes all tables from the raw files of our board, and `python3 results/make_tables.py results/my_board` does the same for yours. Throughput and latency should be equal, because they are cycle counts at a fixed clock. The power of another board can differ by some watts; the differences between the arrays should be similar.

## 7. The circuits

| File in `bitstreams/` | Array | DSP clock | Activations per logic cycle | Number |
|---|---|---:|---:|---:|
| `base300.bit` | Base-300: one weight computes, one waits in the DSP | 300 MHz | 64 | 0 |
| `base600.bit` | Base-600: the same array with the DSPs at 600 MHz | 600 MHz | 128 (or 64) | 1 |
| `base2w.bit` | Base-2W: two weights compute, two wait beside every DSP | 600 MHz | 64 | 2 |
| `twa.bit` | TWA: two weights compute and are replaced in place | 600 MHz | 64 | 4 |

The files are those that ran during our measurement. `sha256sum -c SHA256SUMS` in the folder `bitstreams` compares them with the checksums. The `.hwh` files describe the circuits for PYNQ. (Number 3 was an earlier version of TWA and is not used in the letter.)

Every circuit consists of the array, its Accumulator, two on-chip memories for X and W, counters, and a checker. The four circuits use the same modules for memory, control, and accumulation. They were built with AMD Vivado 2022.1 for the device xczu7ev-ffvc1156-2-e with the same settings: default synthesis, `opt_design -directive Explore`, `place_design -directive Explore`, `phys_opt_design -directive AggressiveExplore`, `route_design -directive AggressiveExplore`, and a second `phys_opt_design`. The Zynq processor reaches the circuit through a SmartConnect at 100 MHz. A clock generator (MMCM) with dynamic reconfiguration supplies the DSP clock, and a divider supplies the logic clock with half of its frequency. All timing constraints are met at 600 MHz ([results/implementation.csv](../results/implementation.csv)).

## 8. Registers of the test circuit

[bench.py](bench.py) contains all accesses in a few lines. Base address `0xA0000000`, 32-bit words:

| Address | Content |
|---|---|
| `0x00` | identification: `0xA7161000` + number of the circuit |
| `0x04` | write 1 to start |
| `0x08` | status: bit 0 = running, bit 1 = finished |
| `0x0C`, `0x10`, `0x14` | rows of X per product − 1 (Base-600: pairs of rows), blocks of 64 rows of W − 1, groups of output columns − 1 |
| `0x18` | number of repetitions of the product |
| `0x1C` | bit 0: Base-600 receives only 64 activations per logic cycle; bits 8–1: additional pause between tiles in logic cycles (8 for the products of the workloads with fewer than 8 rows, otherwise 0) |
| `0x20` | bit 31: store the results of one group of output columns, bits 6–0: its number |
| `0x40`/`0x44` | logic cycles of the run (64 bits) |
| `0x48`/`0x4C` | reads of the activation memory (64 bits) |
| `0x50`/`0x54` | logic cycles between the first and the last read in which nothing was read (64 bits) |
| `0x58` | logic cycles until the first finished result |
| `0x5C`, `0x60` | signatures that differ from those of the first product, all signatures that were computed (one per column and set of results) |
| `0x64` | logic clock in kHz, measured against the 100 MHz clock |
| `0x80` + `0x40` · set + 4 · column | signatures of the results (CRC-32 polynomial `0x04C11DB7`); set = first or second weights |
| `0x40000` | activation memory (256 KB) |
| `0x80000` | weight memory (256 KB) |
| `0xC0000` + `0x8000` · set + 128 · row + 8 · column | stored results, 48 bits each |

The clock generator is at `0xA0100000`. [job.py](job.py) describes the order of the numbers in both memories.

## 9. If something does not work

| Message or symptom | Remedy |
|---|---|
| "No Jupyter server at …" | Is the board on, and does `http://<address>:9090` open in the browser? The first start of the board takes a few minutes. |
| "The board does not accept the password" | Add `--password <password>`. |
| "… notebook(s) are running on the board" | Close them in the tab "Running" of the Jupyter page, or use `--ignore-notebooks` if they do not use the FPGA. |
| "wrong circuit on the FPGA" | Another program has loaded a circuit in between. Run the test again. |
| The power test fails, the others work | The power sensor was not found. The test needs the ZCU104 and its standard Linux drivers. |
| The board does not answer any more | Switch it off and on again. The circuits are only loaded into the FPGA, so a restart removes them. |

## 10. Trial run without a board

`python3 board/measure.py twa check --emulate` runs the same script on an emulated board ([emulated_board/pynq.py](emulated_board/pynq.py)). The emulated board has the same registers and memories, computes the results from what was written into them, and takes the cycle counts from the model. It is meant for testing the scripts and measures nothing.
