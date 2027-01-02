#!/bin/bash
# sudo ./run_on_board.sh [check|speed|workloads|power|all] [array ...]
# Runs the tests directly on the board: in a terminal of its Jupyter page (New > Terminal) or through SSH.
# The raw output goes to results/my_board, and your numbers are printed next to those of the letter.
cd "$(dirname "$0")" || exit 1
test=${1:-all}; [ $# -gt 0 ] && shift
arrays=${*:-base300 base600 base2w twa}
out=../results/my_board
[ "$(id -u)" = 0 ] || { echo "Please run this script with sudo: loading a circuit needs root."; exit 1; }
if ! python3 -c "import pynq" 2>/dev/null; then                # PYNQ 3 keeps its Python packages in an environment of its own
    for f in /etc/profile.d/pynq_venv.sh /etc/profile.d/xrt_setup.sh; do [ -r "$f" ] && . "$f"; done
fi
python3 -c "import pynq" || { echo "The Python package pynq was not found. Is this a PYNQ image?"; exit 1; }
( cd bitstreams && sha256sum --quiet -c SHA256SUMS ) || { echo "A circuit file is damaged."; exit 1; }
mkdir -p "$out"; bad=0
one() {   # array, test, round, name of the output file
    echo -n "  $4 ... "
    if python3 measure.py "$1" "$2" "$3" > "$out/$4.txt" 2>> "$out/errors.log" && grep -q "^JSON " "$out/$4.txt"; then echo "ok"
    else echo "FAILED, see results/my_board/errors.log"; bad=1; fi
}
for t in check speed; do
    if [ "$test" = $t ] || [ "$test" = all ]; then for a in $arrays; do one "$a" $t 1 "${a}_$t"; done; fi
done
if [ "$test" = workloads ] || [ "$test" = all ]; then
    for a in $arrays; do case $a in base600|twa) one "$a" workloads 1 "${a}_workloads";; esac; done      # the two arrays of Fig. 5
fi
if [ "$test" = power ] || [ "$test" = all ]; then
    for r in 1 2 3; do for a in $arrays; do one "$a" power $r "${a}_power_$r"; done; done
fi
python3 ../results/make_tables.py "$out"
exit $bad
