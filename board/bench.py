"""Runs on the ZCU104 (PYNQ, as root): loads one of the four circuits, sets its clock, starts products, and reads results, counters and power."""
import glob, os, threading, time
import numpy as np
from job import ARRAYS

CIRCUIT, CLOCK = 0xA0000000, 0xA0100000        # addresses of the test circuit and of the clock generator
HERE = os.path.dirname(os.path.abspath(__file__))


def read(path): return int(open(path).read())


def sensors():
    """Power and temperature sensors of the board: INA226 = 12 V input of the whole board, IRPS5401 = single supply rails."""
    out = {}
    for h in sorted(glob.glob("/sys/class/hwmon/hwmon*")):
        try: name = open(h + "/name").read().strip()
        except OSError: continue
        if name == "ina226": out["board"] = h + "/power1_input"
        elif name == "irps5401":
            for i in range(1, 7):
                try: mv = read(f"{h}/in{i}_input")
                except OSError: continue
                out[f"{os.path.basename(h)}_{i}_{mv}mV"] = (f"{h}/in{i}_input", f"{h}/curr{i}_input")
            out["temp_" + os.path.basename(h)] = h + "/temp1_input"
    return out


class Meter(threading.Thread):
    """Records the power of the whole board about ten times per second."""
    def __init__(self):
        super().__init__(daemon=True);  self.path = sensors().get("board");  self.samples = [];  self.go = True
        if not self.path: raise RuntimeError("the power sensor (INA226) of the ZCU104 was not found")
    def run(self):
        while self.go: self.samples.append((time.time(), read(self.path) / 1e6));  time.sleep(0.1)
    def mean(self, start, end): x = [w for t, w in self.samples if start <= t <= end];  return float(np.mean(x)), float(np.std(x)), len(x)


class Bench:
    def __init__(self, array):
        from pynq import MMIO, Overlay
        self.array = array;  self.overlay = Overlay(f"{HERE}/bitstreams/{array}.bit")
        self.m = MMIO(CIRCUIT, 0x100000);  self.clk = MMIO(CLOCK, 0x10000);  self.words = self.m.array;  time.sleep(0.05)
        found = self.read(0x00);  assert found == 0xA7161000 + ARRAYS[array], f"wrong circuit on the FPGA: ID {found:#x}"

    def read(self, a): return int(self.m.read(a))
    def write(self, a, v): self.m.write(a, int(v))

    def clock(self, mhz):
        """DSP clock in MHz (300, 400, 500 or 600).  The logic, and the DSPs of Base-300, run at half of it.  Returns the measured logic clock."""
        for mul in range(8, 17):                                   # the clock generator works internally at 800 to 1,600 MHz
            if (100 * mul) % mhz == 0: break
        else: raise ValueError(mhz)
        self.clk.write(0x200, 1 | (mul << 8));  self.clk.write(0x208, 100 * mul // mhz);  self.clk.write(0x25C, 3);  t = time.time()
        while not self.clk.read(4) & 1: assert time.time() - t < 2, "the clock does not lock"
        time.sleep(0.02);  self.read(0);  self.read(0);  time.sleep(0.01);  measured = self.read(0x64) / 1000
        assert abs(measured - mhz / 2) < 0.2, (measured, mhz);  self.logic_mhz = mhz / 2;  return measured

    def put(self, offset, data):                                   # 32-bit writes in two strides, so that NumPy never uses wide or unaligned stores
        d = np.frombuffer(data.tobytes(), "<u4");  o = offset // 4;  n = len(d);  self.words[o:o + n:2] = d[::2];  self.words[o + 1:o + n:2] = d[1::2]

    def load(self, job):
        self.job = job;  self.put(0x40000, job.activation_memory());  self.put(0x80000, job.weight_memory())
        for a, v in job.registers().items(): self.write(a, v)

    def start(self, repeats, keep=None, half=0, pause=0):
        """half = 1: Base-600 receives only 64 activations per logic cycle.  keep: store the results of this group of output columns.
        pause: additional logic cycles between two tiles."""
        self.write(0x18, repeats);  self.write(0x1C, pause << 1 | half);  self.write(0x20, 0 if keep is None else (1 << 31) | keep);  self.write(0x04, 1)

    def done(self): return bool(self.read(0x08) & 2)
    def wait(self, limit=60):
        t = time.time()
        while not self.done():
            if time.time() - t > limit: raise TimeoutError("the circuit does not finish")
            time.sleep(0.0005)

    def result(self):
        """Counters of the last run.  sig_ok: the signatures of all results equal those of the expected results."""
        long = lambda a: self.read(a) | (self.read(a + 4) << 32)
        o = dict(total=long(0x40), tokens=long(0x48), lost=long(0x50), first=self.read(0x58), err=self.read(0x5C), checked=self.read(0x60))
        o["sig_ok"] = all(self.read(0x80 + 0x40 * z + 4 * c) == int(v[c]) for z, v in self.job.signatures().items() for c in range(16));  return o

    def compare_all_results(self):
        """Reads every 48-bit result of one product from the board and compares it with NumPy."""
        n = wrong = 0
        for t in range(self.job.tiles):
            self.start(1, keep=t);  self.wait()
            for z, expected in self.job.tile(t).items():
                o = (0xC0000 | (z << 15)) // 4;  q = np.empty(self.job.rows * 32, np.uint32)
                q[::2] = self.words[o:o + len(q):2];  q[1::2] = self.words[o + 1:o + len(q):2]
                q = q[::2].astype(np.int64) | (q[1::2].astype(np.int32).astype(np.int64) << 32)
                n += q.size;  wrong += int((q.reshape(-1, 16) != expected).sum())
        return n, wrong
