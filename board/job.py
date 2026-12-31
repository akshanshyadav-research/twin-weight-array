"""One matrix product for the test circuits: random INT16 matrices, their layout in the two on-chip memories, and the expected results."""
import numpy as np

ARRAYS = {"base300": 0, "base600": 1, "base2w": 2, "twa": 4}       # file name: number of the circuit in its ID register (3 is not used here)
TITLE = {"base300": "Base-300", "base600": "Base-600", "base2w": "Base-2W", "twa": "TWA"}
COLUMNS = 16


def signature(values):
    """CRC-32 style signature of 48-bit results, one per column; values: results in the order in which they leave the array, 16 per line."""
    y = values.astype(np.int64);  x = (y & 0xFFFFFFFF) ^ (((y >> 32) & 0xFFFF) << 16);  s = np.zeros(COLUMNS, np.int64)
    for line in x: s = ((s << 1) & 0xFFFFFFFF) ^ ((s >> 31) * 0x04C11DB7) ^ line
    return s.astype(np.uint32)


class Job:
    """X (T x K) times W (K x M), both INT16.  The letter uses T = 256, K = 256, M = 512."""

    def __init__(self, array, T=256, K=256, M=512, seed=1, largest=False):
        self.array, self.T, self.K, self.M = array, T, K, M
        r = np.random.default_rng(seed)
        self.X = r.integers(-32768, 32768, (T, K), dtype=np.int16);  self.W = r.integers(-32768, 32768, (K, M), dtype=np.int16)
        if largest: self.X[:] = -32768;  self.W[:, ::2] = -32768;  self.W[:, 1::2] = 32767       # the largest sums of both signs
        self.Y = self.X.astype(np.int64) @ self.W.astype(np.int64)                               # expected result, computed by NumPy
        self.blocks = K // 64                                                                    # 64 rows of W are in the array at a time
        self.sets = 1 if array == "base300" else 2                                               # results per column that leave the array one after another
        self.wide = 2 if array in ("base2w", "twa") else 1                                       # weights that compute in a DSP
        self.tiles = M // (COLUMNS * self.wide);  self.rows = T // (2 if array == "base600" else 1)      # Base-600 takes two rows of X per logic cycle
        assert K % 64 == 0 and self.blocks >= 2 and self.tiles * COLUMNS * self.wide == M and T * self.blocks <= 2048 and K * M <= 131072, "does not fit into the memories"

    def activation_memory(self):
        """Bytes at 0x40000: block after block, row after row, 64 INT16 values each."""
        return np.frombuffer(self.X.reshape(self.T, self.blocks, 64).transpose(1, 0, 2).astype("<i2").tobytes(), np.uint8)

    def weight_memory(self):
        """Bytes at 0x80000: words of 16 weights, one per column, in the order in which the Weight Loader sends them."""
        order = np.arange(64) if self.array == "twa" else np.arange(64).reshape(4, 16)[:, ::-1].reshape(-1)        # shift registers take the last DSP first
        w = self.W.reshape(self.blocks, 64, -1, COLUMNS)[:, order].transpose(2, 0, 1, 3)                           # group of 16 outputs, block, row, column
        if self.wide == 2: w = w.reshape(self.tiles, 2, self.blocks, 64, COLUMNS).transpose(0, 2, 1, 3, 4)         # first and second weights of a tile together
        return np.frombuffer(w.astype("<i2").tobytes(), np.uint8)

    def tile(self, t):
        """Expected results of one group of output columns: {result set: rows x 16}."""
        if self.array == "base300": return {0: self.Y[:, 16 * t:16 * t + 16]}
        if self.array == "base600": return {z: self.Y[z::2, 16 * t:16 * t + 16] for z in (0, 1)}
        return {z: self.Y[:, 32 * t + 16 * z:32 * t + 16 * z + 16] for z in (0, 1)}

    def signatures(self):
        if not hasattr(self, "_s"): self._s = {z: signature(np.concatenate([self.tile(t)[z] for t in range(self.tiles)])) for z in range(self.sets)}
        return self._s

    def registers(self): return {0x0C: self.rows - 1, 0x10: self.blocks - 1, 0x14: self.tiles - 1}
    def products(self): return self.T * self.K * self.M
    def least_cycles(self): return self.rows * self.blocks * self.tiles
