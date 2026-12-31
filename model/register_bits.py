"""Register bits per cell of a TPU-style array with 256 x 256 cells and INT16 operands (Section IV-C of the letter).

A cell keeps one activation (16 bits), its weights (16 bits each), one partial sum (40 bits: 256 products of 32 bits) and one
bit that announces the next tile.  Arrays that replace the weights in place bring the new weights over shared buses.  The
buses are cut by registers after every 16 cells, and the partial sum and the announcement cross each cut through one more
register.  Two working weights need one more bit per 16 cells that tells the first from the second multiplier cycle.
"""
CELLS, CUT, OPERAND = 256, 16, 16


def bits(work, wait):
    total = OPERAND + (work + wait) * OPERAND + 2 * OPERAND + 8 + 1
    if wait == 0:
        cuts = CELLS // CUT - 1
        total += cuts * (work * OPERAND + 2 * OPERAND + 8 + 1) / CELLS
        if work == 2: total += (cuts + 1) / CELLS
    return total


TABLE = [("one weight computes, one waits (original TPU)", 1, 1), ("two weights compute, two wait", 2, 2), ("two weights compute, replaced in place (TWA)", 2, 0)]
saving = 1 - bits(2, 0) / bits(2, 2)

if __name__ == "__main__":
    for name, work, wait in TABLE: print(f"{name:48}{bits(work, wait):8.2f} register bits per cell")
    print(f"In-place replacement saves {100 * saving:.1f} % of the register bits of two working and two waiting weights.")
