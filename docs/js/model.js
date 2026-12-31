/* The rules of the Twin-Weight Array, used by all diagrams, and a cycle-level model of the four arrays that runs in the browser.
   Tested against the simulation record of the implemented circuit and against ordinary multiplication: tests/test_site.js */
"use strict";
var Model = (function () {
  var N = 16, ROWS = 64, COLUMNS = 16;
  function even(s) { return ((s % 2) + 2) % 2 === 0; }

  /* One cell, s DSP cycles after it started the new tile (s < 0: it still computes the old tile).
     tile 0 = old, 1 = new; set 0 = first weight w0, 1 = second weight w1; from = register that the multiplier uses. */
  function cell(s) {
    if (s < 0) return { A1: { tile: 0, set: 1 }, A2: { tile: 0, set: 0 }, from: even(s) ? "A2" : "A1", tile: 0, set: even(s) ? 0 : 1 };
    if (s === 0) return { A1: { tile: 1, set: 0 }, A2: { tile: 0, set: 0 }, from: "A1", tile: 1, set: 0 };       // w0' has just arrived and is used at once
    return { A1: { tile: 1, set: 1 }, A2: { tile: 1, set: 0 }, from: s === 1 || !even(s) ? "A1" : "A2", tile: 1, set: even(s) ? 0 : 1 };
  }
  /* The word that a cell takes from its Weight Bus in this DSP cycle: 0 (w0'), 1 (w1') or -1 (none). */
  function takes(s) { return s === 0 || s === 1 ? s : -1; }

  var ARRAYS = {        // weights that compute per cell, DSP cycles per logic cycle, activations per logic cycle, pipeline of the test circuit in logic cycles
    "Base-300": { work: 1, clock: 1, supply: 64, pipeline: 45 }, "Base-600": { work: 1, clock: 2, supply: 128, pipeline: 39 },
    "Base-2W": { work: 2, clock: 2, supply: 64, pipeline: 39 }, "TWA": { work: 2, clock: 2, supply: 64, pipeline: 39 } };

  /* X (T x K) times W (K x M), Int16Arrays row by row, on one of the arrays.  Every register is simulated in every DSP cycle.
     Returns a generator-like object: call step(n) until it returns true, then read the result.  T must be at least 128 (no waiting for the loader). */
  function run(name, X, W, T, K, M, supply) {
    var a = ARRAYS[name], work = a.work, stay = a.clock * ROWS / (supply || a.supply), blocks = K / ROWS, tiles = blocks * M / (COLUMNS * work);
    var size = ROWS * COLUMNS, A1 = new Int32Array(size), A2 = new Int32Array(size), b = new Int32Array(size), P = new Float64Array(size);
    var used1 = new Int32Array(size), used2 = new Int32Array(size), Y = new Float64Array(T * M), length = T * stay, total = tiles * length;
    var out = { Y: Y, products: 0, idle: 0, activations: 0, replaced: 0, early: 0, done: false }, d = 0, end = total - stay + work + N - 1 + stay * (COLUMNS - 1);
    function weight(tile, set, r, c) { var g = Math.floor(tile / blocks); return W[((tile % blocks) * ROWS + r) * M + g * COLUMNS * work + set * COLUMNS + c]; }
    if (work === 1) for (var r0 = 0; r0 < ROWS; r0++) for (var c0 = 0; c0 < COLUMNS; c0++) A1[r0 * COLUMNS + c0] = weight(0, 0, r0, c0);        // the first tile waits in A1
    function cycle() {
      for (var c = COLUMNS - 1; c >= 0; c--) for (var r = ROWS - 1; r >= 0; r--) {                  // from the top right: every cell reads what its neighbors held before
        var i = r % N, s = d - i - stay * c, q = r * COLUMNS + c;
        if (s < 0 || s >= total) { if (i === 0) P[q] = 0; else P[q] = P[q - COLUMNS]; continue; }
        var tile = Math.floor(s / length), at = s - tile * length, t = Math.floor(at / stay), turn = at - t * stay, first = false;
        if (turn === 0) { if (c === 0) { b[q] = X[t * K + (tile % blocks) * ROWS + r]; out.activations++; } else b[q] = b[q - 1]; }      // activations move to the right
        if (work === 1) {
          if (at === 0) {                                                                         // the waiting weight starts to work, the next one is loaded behind it
            if (tile > 0 && used2[q] !== T) out.early++;
            A2[q] = A1[q]; used2[q] = 0; if (tile + 1 < tiles) A1[q] = weight(tile + 1, 0, r, c);
          }
        } else if (at === 0) {                                                                    // cycle e: w0' enters A1 (old w1 was used for the last time)
          if (tile > 0 && used1[q] !== T) out.early++;
          A1[q] = weight(tile, 0, r, c); used1[q] = 0; first = true; out.replaced++;
        } else if (at === 1) {                                                                    // cycle e + 1: w0' moves to A2 (old w0 was used for the last time), w1' enters A1
          if (tile > 0 && used2[q] !== T) out.early++;
          A2[q] = A1[q]; used2[q] = used1[q]; A1[q] = weight(tile, 1, r, c); used1[q] = 0; out.replaced++;
        }
        var below = i === 0 ? 0 : P[q - COLUMNS];
        if (turn < work) {
          var w; if (work === 2 && (turn === 1 || first)) { w = A1[q]; used1[q]++; } else { w = A2[q]; used2[q]++; }
          P[q] = below + w * b[q]; out.products++;
          if (i === N - 1) Y[t * M + Math.floor(tile / blocks) * COLUMNS * work + turn * COLUMNS + c] += P[q];      // the sum of a chain leaves at the top: Accumulator
        } else { P[q] = below; if (s < total - stay + work) out.idle++; }
      }
      d++;
    }
    out.step = function (n) { while (n-- > 0 && d < end) cycle(); out.progress = d / end; return out.done = d >= end; };
    out.cycles = tiles * length / a.clock + (work === 2 || a.clock === 2 ? length / a.clock : 0) - (stay > work ? 1 : 0) + a.pipeline;      // as the counter of the board reports it
    return out;
  }
  return { N: N, ROWS: ROWS, COLUMNS: COLUMNS, ARRAYS: ARRAYS, cell: cell, takes: takes, run: run, even: even };
})();
if (typeof module !== "undefined") module.exports = Model;
