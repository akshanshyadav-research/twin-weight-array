"""Cycle-level model of the four arrays of the letter (INT16, 64 rows x 16 columns = 1,024 processing elements, PEs).

One pass of the main loop is one cycle of the multipliers (a DSP cycle).  Every register that the letter names is an
array here: the weight registers A1 and A2, the activation b and the partial sum P of every PE.  Activations enter only
at the left column, a partial sum comes only from the PE below, and new weights come only from the place where the
array keeps them.  The result is what leaves the PEs at the top and nothing else.

    import numpy as np; from twa_model import simulate
    r = simulate("TWA", X, W)          # X: T x K, W: K x M, K a multiple of 64, M a multiple of 32
    (r.Y == X.astype(np.int64) @ W).all()

While it computes, the model checks the statements of Section III of the letter and stops with an error if one is wrong:
  - an old weight is overwritten only after its last use (it was multiplied by all T activations of its tile),
  - a new weight is used in the same DSP cycle in which it enters register A1,
  - each of the two Weight Buses of a chain carries at most one weight per DSP cycle,
  - the Weight Loader never overwrites a weight in the Edge Memory that has not been delivered yet.
"""
from types import SimpleNamespace
import numpy as np

N, CHAINS, COLUMNS = 16, 4, 16                 # PEs per chain, chains per column, columns
ROWS = N * CHAINS

ARRAYS = {                                     # work:   weights that compute in a PE            clock:  DSP cycles per logic cycle
    "Base-300": dict(work=1, clock=1, supply=64),       # supply: activations per logic cycle
    "Base-600": dict(work=1, clock=2, supply=128),
    "Base-2W":  dict(work=2, clock=2, supply=64),
    "TWA":      dict(work=2, clock=2, supply=64),
}
# Properties of our test circuits, in logic cycles.  The Weight Loader delivers one weight per column and logic cycle, so
# a tile takes 64 cycles per working weight.  TWA has room for two tiles in the Edge Memory and loads without a pause.
# The other arrays have room for one waiting tile; their loader pauses 41 cycles until a tile change has passed all columns.
PAUSE = {"Base-300": 41, "Base-600": 41, "Base-2W": 41, "TWA": 0}
# Pipeline from the first memory access to the last checked result: memory 4, entrance 3 (2), columns 15, column 14 (21), checker 3
PIPELINE = {"Base-300": 4 + 2 + 15 + 21 + 3, "Base-600": 4 + 3 + 15 + 14 + 3, "Base-2W": 4 + 3 + 15 + 14 + 3, "TWA": 4 + 3 + 15 + 14 + 3}


def logic_cycles(array, T, K, M, repeats=1, supply=None, pause=0):
    """Logic cycles that the test circuit needs for repeats * (T x K by K x M), as its counters report them.
    pause: additional logic cycles between two tiles (only used for products with fewer than 8 rows)."""
    a = ARRAYS[array];  supply = supply or a["supply"]
    sweep = T * ROWS // supply                                   # logic cycles in which the activations of one tile enter
    load = PAUSE[array] + 64 * a["work"]                         # logic cycles until the next tile is ready
    tiles = repeats * (K // ROWS) * (M // (COLUMNS * a["work"]))
    last, pause_last = (0, 0) if array == "Base-300" else (sweep, pause)     # the second sums of the last tile leave in one more sweep
    slow = a["supply"] // supply                                 # 2 if Base-600 receives only 64 activations
    step = max(sweep + pause, load);  step += step % slow        # from one tile to the next one; the slow supply starts a tile only in every second cycle
    reads = (tiles * sweep + last) // slow                       # reads of the activation memory
    return SimpleNamespace(
        total=(tiles - 1) * step + sweep + pause_last + last - (slow - 1) + PIPELINE[array],
        first=(K // ROWS - 1) * step + PIPELINE[array] - 16,     # until column 0 delivers the first result
        reads=reads, waiting=(tiles - 1) * (step - sweep) + pause_last + (slow - 1) * (reads - 1))           # logic cycles without a read in between


def tile_starts(array, tiles, sweep, prefill=False):
    """Logic cycle in which each tile starts, and in which its loading starts."""
    load = 64 * ARRAYS[array]["work"];  start, begin = [0], [-2 * load if prefill else -load]
    for k in range(1, tiles):
        free = begin[-1] + load                                  # the loader is free, and a place for this tile:
        if array != "TWA": free = max(free, start[k - 1] + PAUSE[array])     # after the last tile change has passed all PEs
        elif k > 1: free = max(free, start[k - 2] + 41)          # after the tile before the last one has left its region of the Edge Memory
        begin.append(free);  start.append(max(start[-1] + sweep, free + load))
    return np.array(start), np.array(begin)


def simulate(array, X, W, supply=None, watch=None, prefill=False):
    """X @ W as the array computes it.  supply: activations per logic cycle (64 for Base-600 with the bandwidth of TWA).
    watch: a function that sees all registers in every DSP cycle.  prefill: both regions of the Edge Memory are full before the first tile starts."""
    a = ARRAYS[array];  work, clock = a["work"], a["clock"];  supply = supply or a["supply"]
    X, W = np.asarray(X, np.int64), np.asarray(W, np.int64);  (T, K), M = X.shape, W.shape[1]
    blocks, groups = K // ROWS, M // (COLUMNS * work);  tiles = blocks * groups
    if blocks * ROWS != K or groups * COLUMNS * work != M: raise ValueError("K must be a multiple of 64 and M a multiple of 32")
    stay = clock * ROWS // supply                                # DSP cycles that an activation stays at a PE (TWA: 2)
    if T * stay % clock: raise ValueError("Base-600 needs an even number of rows in X")
    start, load = tile_starts(array, tiles, T * stay // clock, prefill);  start, load = start * clock, load * clock
    # weights as [tile, first or second weight, row, column]; the tiles of one group of output columns follow each other
    w = W.reshape(blocks, ROWS, groups, work, COLUMNS).transpose(2, 0, 3, 1, 4).reshape(tiles, work, ROWS, COLUMNS)

    row, col = np.arange(ROWS)[:, None], np.arange(COLUMNS)[None, :]
    late = row % N + stay * col                                  # a PE starts one DSP cycle after the PE below, a column one step after its neighbor
    A1, A2, b, P, used1, used2 = (np.zeros((ROWS, COLUMNS), np.int64) for _ in range(6))
    edge, taken = np.zeros((2, 2, ROWS, COLUMNS), np.int64), np.ones((2, 2, ROWS, COLUMNS), bool)      # Edge Memory: two regions, two weights per PE in each
    if work == 1: A1 = w[0, 0].copy()                            # the first tile already waits in A1
    Y = np.zeros((T, M), np.int64);  end = start[-1] + (T - 1) * stay + work
    c = SimpleNamespace(products=0, idle=0, activations=0, bus_words=0, one_bus_words=0, replaced=0)

    for d in range(load[0] if array == "TWA" else 0, end + N - 1 + stay * (COLUMNS - 1)):
        if array == "TWA" and d % 2 == 0:                        # the Weight Loader: one weight per column and logic cycle
            k = np.searchsorted(load, d, side="right") - 1;  n = (d - load[k]) // 2
            if n < 128:
                assert taken[k % 2, n // 64, n % 64].all(), "the loader overwrites a weight that was not delivered yet"
                edge[k % 2, n // 64, n % 64] = w[k, n // 64, n % 64];  taken[k % 2, n // 64, n % 64] = False
        if d < 0: continue
        own = d - late                                           # every PE runs in its own time
        k = np.searchsorted(start, own, side="right") - 1        # its tile
        at = own - start[k];  on = (k >= 0) & (at < T * stay);  t, turn = at // stay, at % stay      # its activation and how long that has been here

        new = on & (turn == 0)                                   # activations move to the right
        entry = X[t[:, 0] * on[:, 0], (k[:, 0] % blocks) * ROWS + row[:, 0]]
        b = np.where(new, np.concatenate([entry[:, None], b[:, :-1]], 1), b);  c.activations += int(new[:, 0].sum())

        first, second = on & (at == 0), on & (at == 1) & (work == 2)
        if first.any() or second.any():
            leaving = used1 if work == 2 else used2              # how often the weight that is overwritten now was used
            assert (leaving[first & (k > 0)] == T).all() and (used2[second & (k > 0)] == T).all(), "an old weight is overwritten too early"
            if work == 1:                                        # the waiting weight moves from A1 to A2, the next one is loaded behind it
                A2, used2 = np.where(first, A1, A2), np.where(first, 0, used2)
                A1 = np.where(first, w[np.minimum(k + 1, tiles - 1), 0, row, col], A1)
            else:                                                # in cycle e: w0' -> A1;  in cycle e + 1: A1 -> A2 and w1' -> A1
                take = first | second;  z = (at == 1).astype(int)
                word = edge[k % 2, z, row, col] if array == "TWA" else w[k, z, row, col]     # Base-2W: from the PE's own waiting registers
                if array == "TWA":
                    taken[(k % 2)[take], z[take], np.broadcast_to(row, k.shape)[take], np.broadcast_to(col, k.shape)[take]] = True
                    per_chain = take.reshape(CHAINS, N, COLUMNS)
                    c.bus_words = max(c.bus_words, per_chain[:, 0::2].sum(1).max(), per_chain[:, 1::2].sum(1).max())
                    c.one_bus_words = max(c.one_bus_words, per_chain.sum(1).max())
                    assert c.bus_words <= 1, "a bus would have to carry two weights in one DSP cycle"
                A2, used2 = np.where(second, A1, A2), np.where(second, used1, used2)
                A1, used1 = np.where(take, word, A1), np.where(take, 0, used1)
                c.replaced += int(take.sum())

        busy = on & (turn < work)
        from_A1 = busy & (work == 2) & ((turn == 1) | first)     # normally first A2, then A1; the first new weight is still in A1
        used1, used2 = used1 + from_A1, used2 + (busy & ~from_A1)
        below = np.concatenate([np.zeros((1, COLUMNS), np.int64), P[:-1]]);  below[::N] = 0
        P = below + np.where(from_A1, A1, A2) * b * busy         # P(i) = P(i-1) + w * b(i)

        out = np.flatnonzero(busy[N - 1])                        # sums that leave the four chains of a column: into the Accumulator
        if len(out): Y[t[N - 1, out], (k[N - 1, out] // blocks * work + turn[N - 1, out]) * COLUMNS + out] += P[N - 1::N, out].sum(0)
        c.products += int(busy.sum());  c.idle += int(((own >= 0) & (own < end) & ~busy).sum())
        if watch: watch(d, A1, A2, from_A1, b, first | second)

    assert c.products == T * K * M
    return SimpleNamespace(Y=Y, sweep_cycles=int(start[-1]) // clock + T * stay // clock, **vars(c))
