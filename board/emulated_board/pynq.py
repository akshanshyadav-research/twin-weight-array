"""Stand-in for the package pynq: a ZCU104 that exists only in software.

It answers like the test circuits: same registers, same memory layout, results computed from what was written into the memories
(so a flipped weight bit is noticed), cycle counts from the timing model in model/twa_model.py.  Use it to try the scripts without a
board (measure.py --emulate).  It measures nothing."""
import os, re, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [ROOT + "/model", ROOT + "/board"]
from job import ARRAYS, TITLE, signature
from twa_model import logic_cycles


class Board:
    memory, reg, clock = np.zeros(0x40000, np.uint32), {}, {0x200: 1 | (12 << 8), 0x208: 2}
    def logic_khz(self): return round(100000 * (self.clock[0x200] >> 8) / self.clock[0x208] / 2)

    def run(self):
        r, two, fast = self.reg, self.array in ("base2w", "twa"), self.array == "base600"
        rows, blocks, tiles, repeats = r[0x0C] + 1, r[0x10] + 1, r[0x14] + 1, r[0x18];  T = rows * (2 if fast else 1);  sets = 1 if self.array == "base300" else 2
        data = lambda offset, n: np.frombuffer(self.memory[offset // 4:(offset + 2 * n) // 4].tobytes(), "<i2").astype(np.int64)
        X = data(0x40000, T * blocks * 64).reshape(blocks, T, 64).transpose(1, 0, 2).reshape(T, -1)
        w = data(0x80000, tiles * blocks * 64 * 16 * (2 if two else 1)).reshape(tiles, blocks, 2 if two else 1, 64, 16)
        if self.array != "twa": w = w.reshape(tiles, blocks, -1, 4, 16, 16)[:, :, :, :, ::-1].reshape(w.shape)
        Y = np.einsum("tbr,gbsrc->gstc", X.reshape(T, blocks, 64), w, optimize=True)                 # group of outputs, weight set, row of X, column
        out = {z: Y[:, 0, z::2] if fast else Y[:, z] for z in range(sets)};  half, pause = r.get(0x1C, 0) & 1, r.get(0x1C, 0) >> 1;  keep = r.get(0x20, 0)
        for z, y in out.items():
            for c, v in enumerate(signature(y.reshape(-1, 16))): r[0x80 + 0x40 * z + 4 * c] = int(v)
            if keep >> 31:
                q = y[keep & 127].reshape(-1);  o = (0xC0000 | (z << 15)) // 4;  self.memory[o:o + 2 * q.size:2] = q & 0xFFFFFFFF;  self.memory[o + 1:o + 2 * q.size:2] = (q >> 32) & 0xFFFFFFFF
        c = logic_cycles(TITLE[self.array], T, 64 * blocks, tiles * 16 * (2 if two else 1), repeats, 64 if half else None, pause)
        for a, v in ((0x40, c.total), (0x48, c.reads), (0x50, c.waiting)): r[a], r[a + 4] = v & 0xFFFFFFFF, v >> 32
        r[0x58], r[0x5C], r[0x60], r[0x08] = c.first, 0, repeats * 16 * sets, 2


class Overlay:
    def __init__(self, bitfile):
        assert b"xczu7ev" in open(bitfile, "rb").read(200), "not a circuit for the ZCU104"
        kind = int(re.search(r'NAME="KIND" VALUE="(\d+)"', open(bitfile[:-4] + ".hwh", encoding="utf-8-sig").read())[1])
        board.array = {v: k for k, v in ARRAYS.items()}[kind];  board.reg.clear();  board.reg.update({0x00: 0xA7161000 + kind, 0x08: 0})


class MMIO:
    def __init__(self, base, length): self.clock = base == 0xA0100000;  self.array = board.memory
    def read(self, a):
        if self.clock: return 1 if a == 4 else board.clock.get(a, 0)
        return board.logic_khz() if a == 0x64 else int(board.memory[a // 4]) if a >= 0x40000 else board.reg.get(a, 0)
    def write(self, a, v):
        if self.clock: board.clock[a] = v
        elif a >= 0x40000: board.memory[a // 4] = v
        else:
            board.reg[a] = v
            if a == 0x04 and v & 1: board.run()


board = Board()
