/* "Check it yourself": one complete product, from the two matrices through the array to the result.
   Every number in the picture is read from the registers of the model (model.js) in the cycle that is shown.
   The time line is not linear: the first cycles and the first change of the weights run in slow motion, the rest fast. */
"use strict";
var Pipeline = (function () {
  var N = Model.N, ROWS = Model.ROWS, COLUMNS = Model.COLUMNS, T = 256, K = 256, M = 512, CHECK = 4;      // size of the product, seconds for the comparison
  var INK = "#1a1a1a", SOFT = "#59626e", FAINT = "#c3c9d1", EDGE = "#9aa3af", ACT = "#e07b1a", ACT_TEXT = "#a8560a", WEIGHT = "#1f66c1", SUM = "#b0246e", MEM = "#5e9a46", GOOD = "#2b7a3d", BAD = "#b3261e", CELL = "#fff2cc", CELL_EDGE = "#bf9000";
  var NEW = [[143, 194, 250], [31, 102, 193]], OLD = [[228, 228, 228], [179, 179, 179]], WHITE = [255, 255, 255];      // first and second weight of the present and of the previous tile
  var SANS = '"Plex Sans", Arial, sans-serif', COND = '"Plex Cond", "Arial Narrow", Arial, sans-serif', MONO = '"Plex Mono", Menlo, Consolas, monospace';
  function num(v, d) { return Results.num(v, d).replace("-", "\u2212"); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mix(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
  function rgb(c) { return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")"; }

  /* ------------------------------------------------------------------ the two matrices */
  function next(seed) { return (Math.imul(seed, 1664525) + 1013904223) | 0; }
  function random(n, seed) { var x = new Int16Array(n); for (var i = 0; i < n; i++) { seed = next(seed); x[i] = seed >> 16; } return x; }
  function largest(a) { var m = 0; for (var i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; }
  function spread(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); }

  /* calls step() in short slices until it returns true, so that the page stays responsive */
  function slices(step, ms, alive, done) { (function go() { if (!alive()) return; var t0 = performance.now(); do { if (step()) { done(); return; } } while (performance.now() - t0 < ms); setTimeout(go, 0); })(); }

  /* the picture that the product shows: 256 x 512 values from -1 (light) to 1 (dark), waves that start at both weights */
  function picture() {
    var G = new Float32Array(T * M), c = document.createElement("canvas"), g, ink, t, m; c.width = M; c.height = T; g = c.getContext("2d");
    g.fillStyle = "#fff"; g.font = "600 81px " + COND; ["Both", "Weights", "Work"].forEach(function (s, i) { g.fillText(s, 26, 76 + 81 * i); });
    [["#d2d2d2", "#101010"], ["#101010", "#fff"]].forEach(function (b, i) { var y = 23 + 111 * i; g.fillStyle = "#fff"; g.fillRect(338, y, 150, 99); g.fillStyle = b[0]; g.fillRect(343, y + 5, 140, 89); g.fillStyle = b[1]; g.font = "italic 62px " + SANS; g.fillText("w", 378, y + 64); g.font = "32px " + SANS; g.fillText(i, 423, y + 76); });
    try { ink = g.getImageData(0, 0, M, T).data; } catch (e) { ink = null; }                     // some browsers do not let a page read its own drawing: then only the waves remain
    for (t = 0; t < T; t++) for (m = 0; m < M; m++) {
      var i = 4 * (t * M + m), wave = 84 + 34 * (Math.cos(Math.hypot(m - 413, t - 72) * 0.165) + Math.cos(Math.hypot(m - 413, t - 183) * 0.165)), a = ink ? ink[i + 3] / 255 : 0; G[t * M + m] = 1 - (wave * (1 - a) + (ink ? ink[i] : 0) * a) / 127.5; }
    return G;
  }
  /* X = random orthogonal matrix Q, W = transposed Q times the picture: X times W is the picture (rounded to INT16), but neither of them shows it. */
  var hidden = null;
  function prepare(alive, done) {
    if (hidden) { done(); return; }
    var G = picture(), Q = new Float64Array(T * K), R = new Float64Array(K * M), r = random(T * K, Date.now() | 0), n = 0; for (var i = 0; i < T * K; i++) Q[i] = r[i];
    slices(function () {
      var j, k, m, s, f, a = n * K;
      if (n < T) {                                                  // Gram-Schmidt: row n becomes orthogonal to the rows before it
        for (j = 0; j < n; j++) { s = 0; f = j * K; for (k = 0; k < K; k++) s += Q[a + k] * Q[f + k]; for (k = 0; k < K; k++) Q[a + k] -= s * Q[f + k]; }
        s = 0; for (k = 0; k < K; k++) s += Q[a + k] * Q[a + k]; s = 1 / Math.sqrt(s); for (k = 0; k < K; k++) Q[a + k] *= s;
      } else { k = n - T; for (j = 0; j < T; j++) { f = Q[j * K + k]; for (m = 0; m < M; m++) R[k * M + m] += f * G[j * M + m]; } }
      return ++n === T + K;
    }, 12, alive, function () { hidden = { Q: Q, R: R, q: 32000 / largest(Q), r: 32000 / largest(R) }; done(); });
  }
  function numbers(kind) {                                          // new numbers for every run
    var seed = (Date.now() ^ (Math.random() * 0x7fffffff)) | 0, X, W, y, k, t, m;
    if (kind === "random") { X = random(T * K, seed); W = random(K * M, seed ^ 0x5bd1e995); y = 2.2 * Math.sqrt(K) * spread(X) * spread(W); }
    else {
      X = new Int16Array(T * K); W = new Int16Array(K * M); y = hidden.q * hidden.r; var order = [], sign = random(K, seed); for (k = 0; k < K; k++) order.push(k);
      for (k = K - 1; k > 0; k--) { seed = next(seed); m = (seed >>> 8) % (k + 1); t = order[k]; order[k] = order[m]; order[m] = t; }
      for (k = 0; k < K; k++) { var s = sign[k] < 0 ? -1 : 1, from = order[k]; for (t = 0; t < T; t++) X[t * K + k] = Math.round(s * hidden.q * hidden.Q[t * K + from]); for (m = 0; m < M; m++) W[k * M + m] = Math.round(s * hidden.r * hidden.R[from * M + m]); }
    }
    return { X: X, W: W, x: 1.9 * spread(X), w: 1.9 * spread(W), y: y };
  }

  /* a matrix as a picture with one pixel per number */
  function map(w, h, light, dark) {
    var c = document.createElement("canvas"), g, I; c.width = w; c.height = h; g = c.getContext("2d"); I = g.createImageData(w, h); I.data.fill(255); g.putImageData(I, 0, 0);
    return { canvas: c, paint: function (a, scale, m0, m1, blank) {      // blank: zero means "not computed yet"
      for (var t = 0; t < h; t++) for (var m = m0; m < m1; m++) { var v = a[t * w + m], f = clamp(0.5 + 0.5 * v / scale, 0, 1), i = 4 * (t * w + m); for (var q = 0; q < 3; q++) I.data[i + q] = blank && v === 0 ? 255 : light[q] + (dark[q] - light[q]) * f; }
      if (m1 > m0) g.putImageData(I, 0, 0, m0, 0, m1 - m0, h); } };
  }

  /* ------------------------------------------------------------------ the time line: when is which cycle shown */
  function plan(r) {
    var end = r.end, time = new Float64Array(end + 1), a = 23, b = r.length - 4, e = r.length + N + 3, top = end / 6;
    for (var c = 0; c < end; c++) time[c + 1] = time[c] + 1 / (c < a ? 0.8 + 2.6 * UI.ease(c / 9) : c < b ? 3.4 + 2.4 * Math.min(c - a, b - c) : c < e ? 2.5 : Math.min(top, 2.5 + 2.4 * (c - e)));
    return { end: end, time: time, to: time[end] + CHECK, chapters: [0, time[b], time[e], time[end]] };
  }
  function position(P, t) {                                         // c: cycle, p: way to the next one, v: cycles per second, sweep: progress of the comparison (-1: not yet)
    if (t >= P.time[P.end] - 1e-9) return { c: P.end - 1, p: 0, v: 0, sweep: clamp((t - P.time[P.end]) / (CHECK - 0.7), 0, 1) };
    var a = 0, b = P.end; while (b - a > 1) { var m = (a + b) >> 1; if (P.time[m] <= t + 1e-9) a = m; else b = m; }
    var d = P.time[a + 1] - P.time[a]; return { c: a, p: clamp((t - P.time[a]) / d, 0, 1), v: 1 / d, sweep: -1 };
  }

  /* ------------------------------------------------------------------ places of all parts: side by side on a wide screen, one above the other on a small one */
  function layout(w) {
    var q = { w: w, wide: w >= 640 }, row = q.wide ? 18 : 19, A;
    if (q.wide) {
      var lw = Math.round(Math.min(204, w * 0.188)), rw = Math.round(Math.max(332, w * 0.462)), ax = lw + Math.round(w * 0.058), yw = Math.round(rw * 0.93), y = 26 + Math.round(yw / 2) + 22;
      q.X = { x: 0, y: 26, w: lw, h: lw }; q.W = { x: 0, y: 26 + lw + 66, w: lw, h: Math.round(lw / 2) }; q.count = { x: 0, y: q.W.y + q.W.h + 40, w: lw }; q.Y = { x: w - yw, y: 26, w: yw, h: Math.round(yw / 2) };
      q.Z = { x: w - rw, y: y, w: rw, h: 50 + N * row + 8, row: row }; q.h = y + q.Z.h + 2; q.S = { y: 26, h: 19 }; q.L = { y: q.h - 25, h: 23 }; A = q.A = { x: ax, y: 57, w: w - rw - Math.round(w * 0.05) - ax, h: q.h - 25 - 12 - 57 };
      q.names = { X: [0, 15], W: [0, q.W.y - 11], A: [ax, 15], Y: [q.Y.x, 15] };
    } else {
      var left = Math.round(clamp(w * 0.23, 70, 150)), x = left + Math.round(clamp(w * 0.07, 22, 44)), aw = w - x; q.Y = { x: 0, y: 26, w: w, h: Math.round(w / 2) }; q.S = { y: q.Y.y + q.Y.h + 42, h: 19 }; A = q.A = { x: x, y: q.S.y + 31, w: aw, h: 330 };
      q.L = { y: A.y + A.h + 12, h: 22 }; q.X = { x: 0, y: A.y + 104, w: left, h: left }; q.W = { x: x, y: q.L.y + q.L.h + 34, w: aw, h: Math.round(aw / 2) }; q.count = { x: 0, y: q.W.y + q.W.h + 18, w: w };
      q.Z = { x: 0, y: q.count.y + 58, w: w, h: 50 + N * row + 8, row: row }; q.h = q.Z.y + q.Z.h + 2; q.names = { X: [0, q.X.y - 29], W: [0, q.W.y + 15], A: [0, q.S.y + 15], Y: [0, 15] };
    }
    A.pitch = A.w / COLUMNS; A.gap = 5; A.row = (A.h - 3 * A.gap) / ROWS; A.cell = A.pitch * 0.6; A.side = A.pitch * 0.67; A.store = A.pitch * 0.24; return q;      // side, store: place and width of the next weights beside the cells
  }

  /* ------------------------------------------------------------------ the stage */
  function connect(o) {
    var canvas = o.canvas, g = canvas.getContext("2d"), L = null, job = null, me = null, serial = 0, marked = { column: 0, chain: 0 }, over = null, waiting = false, pos = null, held = null, heldAt = 0, INSET = 1.5;
    var MX = map(K, T, [255, 246, 236], [196, 92, 6]), MW = map(M, K, [238, 245, 254], [26, 86, 168]), MY = map(M, T, [253, 241, 247], [132, 18, 78]);

    /* ---- small drawing helpers */
    function write(s, x, y, font, color, align) { g.font = font; g.fillStyle = color; g.textAlign = align || "left"; g.fillText(s, x, y); }
    function box(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function frame(m, d, color, w) { g.beginPath(); g.rect(m.x - d, m.y - d, m.w + 2 * d, m.h + 2 * d); line(color, w); }
    function fill(c) { g.fillStyle = c; g.fill(); } function line(c, w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
    var advance = {};
    function digits(v, x, y, size, color, align) {                  // a number with narrow commas; align: "right" of x or "center"
      var font = size + "px " + MONO, s = String(Math.abs(v)), parts = []; g.font = font; var cw = advance[font] || (advance[font] = g.measureText("0").width), thin = cw * 0.55;
      while (s.length > 3) { parts.unshift(s.slice(-3)); s = s.slice(0, -3); } parts.unshift((v < 0 ? "\u2212" : "") + s);
      var w = parts.join("").length * cw + (parts.length - 1) * thin; x -= align === "right" ? w : w / 2; g.fillStyle = color; g.textAlign = "left";
      parts.forEach(function (p, i) { g.fillText(p, x, y); x += p.length * cw; if (i < parts.length - 1) { g.fillText(",", x - cw * 0.23, y); x += thin; } });
    }
    function width(s) { g.font = "13px " + SANS; return g.measureText(s).width; }
    function title(n, at, s, more) {
      var x = at[0], y = at[1]; g.beginPath(); g.arc(x + 10, y - 5, 10, 0, 7); fill(INK); write(n, x + 10, y - 0.5, "600 13px " + SANS, "#fff", "center"); write(s, x + 26, y, "600 17px " + COND, INK); var w = g.measureText(s).width;
      if (!L.wide && n !== "4") write(more, x, y + 18, "12px " + SANS, SOFT); else if (n > 2 || x + 33 + w + width(more) < L.A.x - 8) write(more, x + 33 + w, y, "13px " + SANS, SOFT);
    }
    /* a stream between two edges; its curves leave and arrive at right angles. way(b, u): point on the curve b = [x0, y0, x1, y1], upright: from top to bottom instead of left to right */
    function way(b, u, upright) { var e = UI.ease(u); return upright ? [b[0] + (b[2] - b[0]) * e, b[1] + (b[3] - b[1]) * u] : [b[0] + (b[2] - b[0]) * u, b[1] + (b[3] - b[1]) * e]; }
    function curve(b, upright) { var dx = (b[2] - b[0]) / 3, dy = (b[3] - b[1]) / 3; if (upright) g.bezierCurveTo(b[0], b[1] + dy, b[2], b[3] - dy, b[2], b[3]); else g.bezierCurveTo(b[0] + dx, b[1], b[2] - dx, b[3], b[2], b[3]); }
    function beam(a, b, upright, from, to) { var c = upright ? g.createLinearGradient(0, a[1], 0, a[3]) : g.createLinearGradient(a[0], 0, a[2], 0); c.addColorStop(0, from); c.addColorStop(1, to); g.beginPath(); g.moveTo(a[0], a[1]); curve(a, upright); g.lineTo(b[2], b[3]); curve([b[2], b[3], b[0], b[1]], upright); g.closePath(); g.fillStyle = c; g.fill(); }
    function dot(b, u, r, upright) { if (u <= 0 || u >= 1) return; var q = way(b, u, upright); g.globalAlpha = Math.min(1, 5 * u, 0.35 + 4 * (1 - u)); g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fill(); g.globalAlpha = 1; }

    /* ---- state of the model */
    function rowY(r) { var A = L.A; return A.y + A.h - (r + 1) * A.row - Math.floor(r / N) * A.gap; }
    function columnX(c) { return L.A.x + c * L.A.pitch; }
    function newest(c) { var r = job.rec; return Math.min(r.tiles - 1, Math.floor(c / r.length)); }
    function loader(c) { var l = job.load, now = c / job.rec.clock, k = 0; while (k + 1 < l.begin.length && l.begin[k + 1] <= now) k++; return { tile: k, done: now - l.begin[k], busy: now < l.begin[k] + l.load }; }      // what the Weight Loader is doing
    function loaded(tile, set, r, c) { return tile < job.rec.tiles && c >= job.rec.clock * (job.load.begin[tile] + 64 * set + r); }

    /* registers of cycle c into job.now, those of the next cycle into the running model; false: this cycle has not been computed yet */
    function reach(c) {
      var r = job.view, want = c + 1, k; if (job.c === c) return true;
      if (r.cycle > want || want - r.cycle > r.length) {
        var n = Math.min(Math.floor(want / r.length), job.saved.length - 1); if (want - n * r.length > r.length) return false;
        if (r.cycle > want || n * r.length > r.cycle) { r.load(job.saved[n], job.rec.Y); job.painted = -1; }
      }
      r.step(want - r.cycle); for (k in r.cells) job.now[k].set(r.cells[k]); job.products = r.products; job.idle = r.idle;
      var w = COLUMNS * r.work, group = Math.floor(newest(c) / r.blocks), all = job.painted < 0; MY.paint(r.Y, job.y, all ? 0 : Math.max(0, job.painted - 1) * w, all ? M : (group + 1) * w, true); job.painted = group;      // only the columns of Y that can have changed
      r.step(1); job.c = c; return true;
    }

    /* ---- X, W and Y */
    function matrices(c, fast, on) {
      var r = job.rec, tile = newest(c), row = Math.min(T - 1, Math.floor((c - tile * r.length) / r.stay)), block = tile % r.blocks, group = Math.floor(tile / r.blocks), wide = COLUMNS * r.work, X = L.X, W = L.W, Y = L.Y;
      function place(k) { return { x: W.x + W.w * Math.floor(k / r.blocks) * wide / M, y: W.y + W.h * (k % r.blocks) / r.blocks, w: W.w * wide / M, h: W.h / r.blocks }; }
      var s = { x: X.x + X.w * block / r.blocks, w: X.w / r.blocks, y: X.y + X.h * (row + 0.5) / T }, t = place(tile), out = { x: Y.x + Y.w * group * wide / M, y: Y.y, w: Y.w * wide / M, h: Y.h };
      g.drawImage(MX.canvas, X.x, X.y, X.w, X.h); g.drawImage(MW.canvas, W.x, W.y, W.w, W.h); g.drawImage(MY.canvas, Y.x, Y.y, Y.w, Y.h); [X, W, Y].forEach(function (m) { frame(m, 0.5, "#8b95a3", 1); });
      if (on) {
        g.fillStyle = "rgba(255,255,255," + (0.6 - 0.25 * fast) + ")"; g.fillRect(X.x, X.y, s.x - X.x, X.h); g.fillRect(s.x + s.w, X.y, X.x + X.w - s.x - s.w, X.h);      // only the present part of X and W in full color
        g.fillRect(W.x, W.y, t.x - W.x, W.h); g.fillRect(t.x + t.w, W.y, W.x + W.w - t.x - t.w, W.h); g.fillRect(t.x, W.y, t.w, t.y - W.y); g.fillRect(t.x, t.y + t.h, t.w, W.y + W.h - t.y - t.h);
        g.fillStyle = ACT; g.fillRect(s.x, s.y - 1.2, X.x + X.w - s.x, 2.4); g.fillStyle = INK; g.fillRect(s.x, s.y - 1.2, s.w, 2.4); frame(t, 1, INK, 2);
        var l = loader(c); if (l.busy && l.tile > tile && fast < 0.6) { var p = place(l.tile); g.setLineDash([3, 2]); frame(p, -0.5, WEIGHT, 1.4); g.setLineDash([]); g.fillStyle = WEIGHT; g.fillRect(p.x, p.y + p.h * (l.done % 64) / 64, p.w, 1.6); }
        frame(out, 0, SUM, 1.6); if (group < 5) write("The results appear here.", Y.x + Y.w * 0.62, Y.y + Y.h / 2 + 5, "14px " + SANS, EDGE, "center");
      }
      if (job.hit) { [["#fff", 4], [BAD, 2]].forEach(function (k) { g.beginPath(); g.arc(W.x + W.w * (job.hit.m + 0.5) / M, W.y + W.h * (job.hit.k + 0.5) / K, 6, 0, 7); line(k[0], k[1]); }); }
      title("1", L.names.X, L.wide ? "X: activations" : "X", "256 \u00d7 256"); title("2", L.names.W, L.wide ? "W: weights" : "W", "256 \u00d7 512"); title("3", L.names.A, job.name, "1,024 cells"); title("4", L.names.Y, "Y = X \u00b7 W", "256 \u00d7 512 results");
      if (L.wide) { var which = "row " + (row + 1), all = which + ", columns " + (block * ROWS + 1) + " to " + (block + 1) * ROWS; write(!on ? "256 rows" : width(all) < X.w + 8 ? all : which, X.x, X.y + X.h + 18, "13px " + SANS, SOFT); write(on ? "tile " + (tile + 1) + " of " + r.tiles : r.tiles + " tiles", W.x, W.y + W.h + 18, "13px " + SANS, SOFT); }
      return { y: s.y, row: Y.y + Y.h * (row + 0.5) / T, tile: t, out: out };
    }

    /* ---- the streams between the parts.  In slow motion, one orange dot is one activation and arrives in the cycle in which its cell takes it. */
    function streams(c, p, fast, m, clock) {
      var A = L.A, X = L.X, W = L.W, S = L.S, Y = L.Y, r = job.rec, d = c + p, x0 = X.x + X.w + 3, x1 = A.x - 5, y0 = m.y + (X.y + X.h / 2 - m.y) * fast, ahead = (L.wide ? 5 : 2) * r.stay, gap = r.stay / ahead, size = L.wide ? 1.9 : 1.2, calm = fast > 0.5, i, a, u;
      beam([x0, y0 - 2, x1, A.y], [x0, y0 + 2, x1, A.y + A.h], false, "rgba(224,123,26,.45)", "rgba(224,123,26,.12)"); g.fillStyle = ACT;
      for (i = 0; i < ROWS; i++) {
        var b = [x0, y0, x1, rowY(i) + A.row / 2], late = i % N; if (calm) { for (u = (clock * 0.8 + (N - late) / ahead) % gap; u < 1; u += gap) dot(b, u, size); }
        else for (a = Math.max(0, Math.ceil((d - late) / r.stay)); a < r.tiles * T && a * r.stay + late < d + ahead; a++) dot(b, 1 - (a * r.stay + late - d) / ahead, size);
      }
      var l = loader(c), feed = L.wide ? [W.x + W.w + 2, m.tile.y + m.tile.h / 2 + (W.y + W.h / 2 - m.tile.y - m.tile.h / 2) * fast, A.x - 3, L.L.y + L.L.h / 2] : [m.tile.x + m.tile.w / 2, W.y - 2, m.tile.x + m.tile.w / 2, L.L.y + L.L.h + 2], up = !L.wide, h = 4.5;
      if (up) beam([feed[0] - h, feed[1], feed[2] - h, feed[3]], [feed[0] + h, feed[1], feed[2] + h, feed[3]], true, "rgba(31,102,193,.3)", "rgba(31,102,193,.2)"); else beam([feed[0], feed[1] - h, feed[2], feed[3] - h], [feed[0], feed[1] + h, feed[2], feed[3] + h], false, "rgba(31,102,193,.3)", "rgba(31,102,193,.2)");
      g.fillStyle = WEIGHT; if (l.busy || calm) for (u = (calm ? clock * 0.8 : d / r.clock / 5) % 0.2; u < 1; u += 0.2) dot(feed, u, 2.6, up);
      var sums = c >= N - 1, to = m.row + (Y.y + Y.h / 2 - m.row) * fast, move = (calm ? clock * 0.9 : d / 5) % 0.2;
      if (L.wide) { b = [A.x + A.w + 1, S.y + S.h / 2, Y.x - 2, to]; beam([b[0], b[1] - h, b[2], b[3] - 2.5], [b[0], b[1] + h, b[2], b[3] + 2.5], false, "rgba(176,36,110,.2)", "rgba(176,36,110,.3)"); g.fillStyle = SUM; if (sums) for (u = move; u < 1; u += 0.2) dot(b, u, 2.6); if (sums && !calm) { g.beginPath(); g.arc(Y.x + 2, to, 4.5, 0, 7); line(SUM, 1.8); } }
      else { beam([A.x, S.y - 3, m.out.x, Y.y + Y.h + 3], [A.x + A.w, S.y - 3, m.out.x + m.out.w, Y.y + Y.h + 3], true, "rgba(176,36,110,.16)", "rgba(176,36,110,.34)"); g.fillStyle = SUM; if (sums) for (i = 0; i < COLUMNS; i++) for (u = (move + i * 0.07) % 0.4; u < 1; u += 0.4) dot([columnX(i) + A.pitch / 2, S.y - 3, m.out.x + m.out.w * (i + 0.5) / COLUMNS, Y.y + Y.h + 3], u, 1.5, true); }
    }

    /* ---- the 1,024 cells, the next weights beside them, Accumulators and Weight Loader */
    function array(c, fast, on) {
      var A = L.A, r = job.rec, now = job.now, tile = newest(c), twin = r.work === 2, half = r.stay > r.work, slow = fast < 0.5, i, col, q, k, x, y, z;
      var fade = tile + 1 < r.tiles ? UI.ease(((c - tile * r.length) / r.length - 0.86) / 0.12) * (1 - 0.65 * fast) : 0, first = mix(NEW[0], OLD[0], fade), second = mix(NEW[1], OLD[1], fade);      // weights that will soon be old turn gray
      function calm(a, b) { return half ? mix(a, WHITE, 0.5) : twin ? mix(a, b, 0.5) : a; }                  // when it runs fast: the average color, so that nothing flickers
      var mean = calm(first, second), old = calm(OLD[0], OLD[1]), tone = [WHITE, mix(WHITE, mean, fast), mix(first, mean, fast), mix(second, mean, fast), mix(OLD[0], old, fast), mix(OLD[1], old, fast)], list = [[], [], [], [], [], []];
      for (i = 0; i < ROWS; i++) for (col = 0; col < COLUMNS; col++) { q = i * COLUMNS + col; k = on ? now.did[q] : 0; list[k < 2 ? k : (now.tile[q] === tile ? 2 : 4) + (k >> 2)].push(columnX(col), rowY(i)); }
      list.forEach(function (a, s) { if (!a.length) return; g.beginPath(); for (var j = 0; j < a.length; j += 2) g.rect(a[j] + 0.4, a[j + 1] + 0.4, A.cell - 0.8, A.row - 0.9); fill(rgb(tone[s])); if (s < 2) { g.globalAlpha = s ? 1 - 0.8 * fast : 1; line(s ? FAINT : "#dfe4e9", 0.8); g.globalAlpha = 1; } });
      if (job.name === "TWA") for (col = 0; col < COLUMNS; col++) for (k = 0; k < 4; k++) {                      // one Edge Memory for each chain, filled from the bottom
        var s = c - r.stay * col, n = s < 0 ? 0 : Math.floor(s / r.length) + 1, gives = on && slow && s >= 0 && s - (n - 1) * r.length <= N; x = columnX(col) + A.side; y = rowY(k * N + N - 1); g.beginPath(); g.rect(x, y, A.store, N * A.row); fill("#f1f8f0");
        if (on && n < r.tiles) for (z = 0; z < 2; z++) { var f = clamp(c / r.clock - job.load.begin[n] - 64 * z - N * k + 1, 0, N) / N; g.fillStyle = z ? "#7fbf68" : "#bfe0b5"; g.fillRect(x, y + N * A.row * (1 - f), A.store, N * A.row * f); }
        g.beginPath(); g.rect(x, y, A.store, N * A.row); line(gives ? INK : MEM, gives ? 1.6 : 0.9);
      } else {                                                      // the other arrays: one or two waiting weights beside every cell
        var full = [], empty = [], part = A.store / r.work; for (i = 0; i < ROWS; i++) for (col = 0; col < COLUMNS; col++) { q = i * COLUMNS + col; k = now.did[q] ? now.tile[q] + 1 : c < r.length ? 0 : r.tiles; for (z = 0; z < r.work; z++) (on && loaded(k, z, i, c) ? full : empty).push(columnX(col) + A.side + z * part, rowY(i)); }
        [[full, "#c6d0dc", "#7f8a98"], [empty, "#fff", FAINT]].forEach(function (f) { g.beginPath(); for (var j = 0; j < f[0].length; j += 2) g.rect(f[0][j] + 0.3, f[0][j + 1] + 0.6, part - 0.6, A.row - 1.4); fill(f[1]); line(f[2], 0.6); });
      }
      for (col = 0; col < COLUMNS; col++) {
        x = columnX(col); k = on && now.did[(ROWS - 1) * COLUMNS + col] >= 2; box(x, L.S.y, A.pitch - 2.5, L.S.h, 3); fill(k ? "#f6cfe0" : "#fff"); line(k ? SUM : "#d8c3ce", 1.1); write("\u03a3", x + A.pitch / 2 - 1.2, L.S.y + 14.5, "13px " + SANS, k ? SUM : EDGE, "center");
        g.beginPath(); g.moveTo(x + A.cell / 2, A.y - 2); g.lineTo(x + A.cell / 2, L.S.y + L.S.h + 1); line(k ? SUM : "#dcc5d0", 1.4); g.beginPath(); g.moveTo(x + A.side + A.store / 2, L.L.y - 1); g.lineTo(x + A.side + A.store / 2, A.y + A.h + 2); line(on ? WEIGHT : "#c3d3e8", 1.4);
      }
      box(A.x, L.L.y, A.w - 1, L.L.h, 4); fill(CELL); line(CELL_EDGE, 1.1); write("Weight Loader", A.x + A.w / 2, L.L.y + 16, "600 13px " + SANS, INK, "center"); if (!on) return;
      [over, marked].forEach(function (h, j) { if (!h || (!j && h.column === marked.column && h.chain === marked.chain)) return; box(columnX(h.column) - 3, rowY(h.chain * N + N - 1) - 2.5, A.side + A.store + 6, N * A.row + 5, 4); g.globalAlpha = j ? 1 : 0.45; line(INK, j ? 2.4 : 1.6); g.globalAlpha = 1; });
      if (L.wide) {                                                 // the marked chain is shown enlarged
        var Z = L.Z, x0 = columnX(marked.column) + A.side + A.store + 3, y0 = rowY(marked.chain * N + N - 1), y1 = rowY(marked.chain * N) + A.row; g.beginPath(); g.moveTo(x0, y0); g.lineTo(Z.x, Z.y + 5); g.lineTo(Z.x, Z.y + Z.h - 5); g.lineTo(x0, y1); g.closePath(); fill("rgba(26,26,26,.045)");
      }
    }

    /* ---- the marked chain with the numbers in its registers */
    function chain(c, p, fast) {
      var Z = L.Z, r = job.rec, twin = r.work === 2, own = job.name === "TWA", now = job.now, then = job.view.cells, W = r.weight, col = marked.column, big = Z.w > 455, size = big ? 11.5 : 11, rh = Z.row, i, z;
      if (fast > 0.5) {                                             // too fast to read: a new state only every 0.13 s
        if (!held || held.id !== job.id || performance.now() - heldAt > 130) { held = { id: job.id, c: c }; for (i in now) held[i] = now[i].slice(); heldAt = performance.now(); } now = then = held; c = held.c; p = 0;
      } else { held = null; p = UI.move(p); }
      /* columns: number of the cell, activation, A2, A1, product, sum, next weights */
      var tile = newest(c), wide = twin ? 0 : big ? 24 : 4, x = Z.x + 8, wA = 50, wS = big ? 102 : 96, b = x + 18, a2 = b + wA + 13, a1 = a2 + wA + 3, pr = a1 + wA + 14 + wide, su = big ? pr + 92 + wide : a1 + wA + 6 + wide, nx = su + wS + 9, wN = twin ? Math.min(41, (Z.x + Z.w - 11 - nx) / 2) : 0, words = wN > 34; if (!words) wN = Math.min(wN, 10);
      box(Z.x, Z.y, Z.w, Z.h, 5); fill("#fff"); line(INK, 1.6); write(big ? "Inside the marked chain: 16 cells" : "The marked chain", x, Z.y + 20, "600 15px " + COND, INK);
      function head(s, X, w, color) { write(s, X + w / 2, Z.y + 42, "12px " + SANS, color || SOFT, "center"); }
      head("activation", b, wA, ACT_TEXT); if (twin) head("weights A2, A1", a2, 2 * wA + 3, WEIGHT); else { head("weight", a2, wA, WEIGHT); head("waits", a1, wA); } if (big) head("product", pr, 84); head("sum", su, wS, SUM); if (words) head(own ? "Edge Memory" : "waiting", nx, 2 * wN + 3, own ? "#3d7429" : SOFT);
      function pill(v, X, Y, w, color) { box(X, Y - rh / 2 + 2, w, rh - 4, 9); fill(color); digits(v, X + w / 2, Y + 4, size, "#fff"); }
      function empty(X, Y, w) { box(X, Y - rh / 2 + 1.5, w, rh - 3, 2.5); g.setLineDash([3, 2]); line("#d5dae0", 1); g.setLineDash([]); }
      function chip(v, X, Y, w, of, set, how) {                     // a weight; thick frame: the multiplier uses it, dashed: it waits
        var fresh = of >= tile; box(X, Y - rh / 2 + 1.5, w, rh - 3, 2.5); fill(how === "waits" ? "#fff" : how === "stored" ? (set ? "#b5d9a8" : "#dff0da") : rgb((fresh ? NEW : OLD)[set])); if (how === "waits") g.setLineDash([3, 2]);
        line(how === "used" ? INK : how === "waits" ? EDGE : how === "stored" ? "#8cbf7a" : "rgba(26,26,26,.3)", how === "used" ? 2 : 1); g.setLineDash([]); if (w > 34) digits(v, X + w / 2, Y + 4, w < 45 ? 9.6 : size, how === "waits" ? SOFT : set && fresh && how !== "stored" ? "#fff" : INK);
      }
      var moving = [];                                              // weights on their way: value, from, to, height, tile, set, width and look at the start
      for (i = N - 1; i >= 0; i--) {
        var row = marked.chain * N + i, q = row * COLUMNS + col, y = Z.y + 50 + (N - 1 - i) * rh + rh / 2, did = now.did[q], has = now.tile[q], took = now.took[q], runs = did > 0, later = fast <= 0.5 && p > 0 && then.did[q] > 0, comes = later ? then.took[q] : 0;
        var after = runs ? has + 1 : c < r.length ? 0 : r.tiles, fresh = later && (!runs || then.row[q] !== now.row[q] || then.tile[q] !== has);      // after: the tile whose weights come next
        box(b - 3, y - rh / 2 + 0.5, su - b + wS + 6, rh - 1, 3); fill(did > 1 ? CELL : "#fffdf6"); line(did > 1 ? "#d9b84a" : "#ece3c4", 0.9); write(i, x + 12, y + 4, "11px " + MONO, EDGE, "right"); write("\u00d7", a2 - 6.5, y + 4.5, "13px " + SANS, did > 1 ? INK : FAINT, "center");
        g.save(); g.beginPath(); g.rect(b - 2, y - rh / 2, wA + 4, rh); g.clip();                               // the activations run through the cells from left to right
        if (runs) pill(now.b[q], b + (fresh ? p * (wA + 6) : 0), y, wA, ACT); if (fresh) pill(then.b[q], b - (1 - p) * (wA + 6), y, wA, ACT); g.restore();
        if (twin) {
          g.globalAlpha = comes === 2 ? 1 - p : 1; if (runs && !(took === 1 && has === 0)) chip(now.A2[q], a2, y, wA, took === 1 ? has - 1 : has, 0, did === 2 ? "used" : ""); else empty(a2, y, wA);
          g.globalAlpha = comes === 1 ? 1 - p : 1; if (runs && comes !== 2) chip(now.A1[q], a1, y, wA, has, took === 1 ? 0 : 1, did === 3 || did === 5 ? "used" : ""); else empty(a1, y, wA); g.globalAlpha = 1;
          for (z = 0; z < 2; z++) { var of = runs && took === 1 && z === 1 ? has : after, X = nx + z * (wN + 3); if (loaded(of, z, row, c) && comes !== z + 1) chip(W(of, z, row, col), X, y, wN, of, z, own ? "stored" : "waits"); else { box(X, y - rh / 2 + 1.5, wN, rh - 3, 2); line(own ? "#d9e8d4" : "#e3e7ec", 0.8); } }
          if (comes) moving.push([W(then.tile[q], comes - 1, row, col), nx + (comes - 1) * (wN + 3), a1, y, then.tile[q], comes - 1, wN, own ? "stored" : "waits"]); if (comes === 2) moving.push([now.A1[q], a1, a2, y, then.tile[q], 0, wA, ""]);
        } else {
          g.globalAlpha = comes ? 1 - p : 1; if (runs) chip(now.A2[q], a2, y, wA, has, 0, did === 2 ? "used" : ""); else empty(a2, y, wA); g.globalAlpha = 1;
          if (loaded(after, 0, row, c) && !comes) chip(W(after, 0, row, col), a1, y, wA, after, 0, "waits"); else empty(a1, y, wA); if (comes) moving.push([W(then.tile[q], 0, row, col), a1, a2, y, then.tile[q], 0, wA, "waits"]);
        }
        if (did === 1) write("idle", big ? pr + 84 : su + wS / 2, y + 4, "12px " + SANS, SOFT, big ? "right" : "center");
        if (did > 1) {
          if (big) { write("=", a1 + wA + 9 + wide / 2, y + 4, "13px " + SANS, INK, "center"); digits(now.b[q] * (did === 2 ? now.A2[q] : now.A1[q]), pr + 84, y + 4, size, INK, "right"); }
          g.globalAlpha = i === N - 1 ? 1 - p : 1; pill(now.P[q], su, y - p * rh, wS, SUM); g.globalAlpha = 1;      // the sums climb by one cell per cycle
          if (i === N - 1) write((big ? "\u2191 to Y, row " : "\u2191 Y, row ") + (now.row[q] + 1) + ", column " + (Math.floor(has / r.blocks) * COLUMNS * r.work + (did >> 2) * COLUMNS + col + 1), su + wS, Z.y + 20, "12px " + SANS, SUM, "right");
        }
      }
      moving.forEach(function (a) { var X = a[1] + (a[2] - a[1]) * p, w = a[6] + (wA - a[6]) * p, seen = a[7] ? Math.min(1, 3 * p) : 1; if (seen < 1) chip(a[0], X, a[3], w, a[4], a[5], a[7]); g.globalAlpha = seen; chip(a[0], X, a[3], w, a[4], a[5], ""); g.globalAlpha = 1; });      // never invisible, only the look changes
    }

    /* ---- the comparison: a line runs over Y, and 16 results of one column are shown with those of the ordinary multiplication */
    function comparison(sweep) {
      var Y = L.Y, Z = L.Z, n = Math.floor(M * sweep), wrong = 0, m, i, k; for (m = 0; m < n; m++) if (job.wrong[m]) { wrong += job.wrong[m]; var x = Y.x + Y.w * (m + 0.5) / M; g.fillStyle = "#fff"; g.fillRect(x - 2.5, Y.y, 5, Y.h); g.fillStyle = BAD; g.fillRect(x - 1.5, Y.y, 3, Y.h); }
      g.fillStyle = GOOD; g.fillRect(Y.x, Y.y + Y.h + 4, Y.w * sweep, 5); if (sweep < 1) g.fillRect(Y.x + Y.w * sweep - 1.2, Y.y - 6, 2.4, Y.h + 15);
      m = job.hit && n > job.hit.m ? job.hit.m : clamp(Math.floor(sweep * 20) * M / 20 - 1, 0, M - 1) | 0; var rh = Z.row, big = Z.w > 455, wS = big ? 124 : 104, a = Z.x + 46, b = a + wS + 30; box(Z.x, Z.y, Z.w, Z.h, 5); fill("#fff"); line(INK, 1.6);
      write((big ? "Comparison: column " : "Column ") + (m + 1) + " of Y", Z.x + 8, Z.y + 20, "600 15px " + COND, INK); write("row", Z.x + 36, Z.y + 42, "12px " + SANS, SOFT, "right"); write("array", a + wS / 2, Z.y + 42, "12px " + SANS, SUM, "center"); write(big ? "ordinary multiplication" : "ordinary", b + wS / 2, Z.y + 42, "12px " + SANS, SOFT, "center");
      for (i = 0; i < N; i++) {
        var t = i * N, y = Z.y + 50 + i * rh + rh / 2, v = job.rec.Y[t * M + m], w = 0; for (k = 0; k < K; k++) w += job.X[t * K + k] * job.W[k * M + m]; var same = v === w;
        write(t + 1, Z.x + 36, y + 4, "11px " + MONO, SOFT, "right"); box(a, y - rh / 2 + 2, wS, rh - 4, 9); fill(SUM); digits(v, a + wS / 2, y + 4, 11.5, "#fff"); write(same ? "=" : "\u2260", a + wS + 15, y + 5, "600 15px " + SANS, same ? GOOD : BAD, "center"); box(b, y - rh / 2 + 2, wS, rh - 4, 9); fill("#fff"); line(EDGE, 1); digits(w, b + wS / 2, y + 4, 11.5, INK);
        if (big) write(same ? "\u2713" : "differs by " + num(v - w), b + wS + 14, y + 4, same ? "600 13px " + SANS : "12px " + SANS, same ? GOOD : BAD);
      }
      var s = sweep < 1 ? num(n * T) + " compared" + (wrong ? ", " + num(wrong) + " wrong" : "") : wrong ? num(wrong) + " of 131,072 are wrong" : "\u2713 all 131,072 are equal"; g.font = "600 13px " + SANS; k = g.measureText(s).width + 18; box(Z.x + Z.w - k - 8, Z.y + 6, k, 22, 4); fill(wrong ? BAD : GOOD); write(s, Z.x + Z.w - k / 2 - 8, Z.y + 21.5, "600 13px " + SANS, "#fff", "center");
    }

    function counters(v) {
      var q = L.count, share = job.products ? Math.round(100 * job.idle / (job.idle + job.products)) : 0, f = (job.name === "Base-300" ? 3e8 : 6e8) / v, big = "600 " + (L.wide && q.w < 160 ? 23 : 28) + "px " + COND, small = "13px " + SANS, x = L.wide ? q.x : q.x + q.w * 0.62, y = L.wide ? q.y + 78 : q.y + 22;
      write(num(job.products), q.x, q.y + 22, big, INK); write(q.w > 165 ? "of 33,554,432 multiplications" : "multiplications", q.x, q.y + 41, small, SOFT); write(share + "%", x, y, big, share ? BAD : INK); write("idle after the start", x, y + 19, small, SOFT);
      if (L.wide && v) { write(f >= 2e6 ? num(Math.round(f / 1e6)) + " million \u00d7" : num(Math.round(f / 1e3) * 1000) + " \u00d7", q.x, q.y + 134, big, INK); write("slower than on the board", q.x, q.y + 153, small, SOFT); }
    }

    /* ------------------------------------------------------------------ one picture */
    function draw(t) {
      var w = canvas.clientWidth, ratio = Math.min(2, window.devicePixelRatio || 1); if (!w) return; if (!L || L.w !== w - 2 * INSET) { L = layout(w - 2 * INSET); canvas.style.height = L.h + "px"; }
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(L.h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(L.h * ratio); }
      g.setTransform(ratio, 0, 0, ratio, INSET * ratio, 0); g.fillStyle = "#fff"; g.fillRect(-INSET, 0, w, L.h); if (!job) return;
      var want = position(job.plan, t); waiting = !reach(want.c) || (want.sweep >= 0 && !job.ready); if (!waiting) pos = want; if (!pos) return;
      var on = pos.sweep < 0, speed = me && me.playing ? pos.v * me.speed : 0, fast = speed > 9 ? Math.min(1, Math.log(speed / 9) / Math.log(7)) : 0, m = matrices(job.c, fast, on);
      if (on) streams(job.c, UI.move(pos.p), fast, m, performance.now() / 1000); array(job.c, fast, on); if (on) chain(job.c, pos.p, fast); else comparison(pos.sweep); counters(on ? pos.v : 0);
      if (waiting) { box(L.A.x + L.A.w / 2 - 62, L.A.y + 40, 124, 30, 4); fill(INK); write("computing \u2026", L.A.x + L.A.w / 2, L.A.y + 60, "600 14px " + SANS, "#fff", "center"); }
      var at = 0; job.plan.chapters.forEach(function (x, i) { if (t >= x - 1e-6) at = i; }); [].forEach.call(o.steps, function (b, i) { UI.set(b, "aria-pressed", String(i === at)); });
      if (pos.sweep >= 1 && !waiting && !job.told) { job.told = true; o.done(job); }
    }

    function say() {
      if (!job || !pos) return "The two matrices are being prepared.";
      var r = job.rec, c = pos.c, twin = r.work === 2, plain = job.kind === "random"; function W(v) { return "<b class=\"w\">" + num(v) + "</b>"; }
      if (pos.sweep >= 1) return job.bad ? "<b>" + num(job.bad) + " results in column " + (job.hit.m + 1) + " of Y are wrong</b>, because the lowest bit of one weight in this column of W was flipped (red circle)." + (plain ? "" : " The picture looks the same, but the comparison finds the error.") : "<b>All 131,072 results are equal</b> to those of an ordinary multiplication." + (plain ? "" : " Neither X nor W shows the picture. It appears only in their product.");
      if (pos.sweep >= 0) return "Now the same product is computed by an ordinary multiplication, and every result of the array is compared with it.";
      if (c === 0) return "The first activation, <b class=\"a\">" + num(job.X[0]) + "</b>, reaches the lowest cell and is multiplied by the weight " + W(job.used[0]) + ". The product is the beginning of the first sum.";
      if (c === 1) return (twin ? "The same activation is multiplied by the second weight, " + W(job.used[COLUMNS]) + "." : r.stay > 1 ? "The activation is still there, but it has already been used. The lowest cell is idle." : "The next activation arrives in the lowest cell.") + " The first sum has moved up by one cell and grows by the next product.";
      if (c < N - 1) return "In every DSP cycle, each sum moves up by one cell and grows by one product. The activations move on to the right, so every column starts a little later than the one before.";
      if (c < Math.max(23, N - 1 + r.stay * (COLUMNS - 1))) return "The first sums have passed all 16 cells of their chains. The Accumulators (\u03a3) add up the four chains of each column, and the sums are written into Y.";
      if (c < r.length - 4) return (r.stay > r.work ? "Every activation stays for two DSP cycles, but each cell has only one weight for it. All cells are idle half of the time." : "All 1,024 cells multiply in every DSP cycle" + (twin ? ", and every activation is used twice" : "") + ".") + " For every tile of W, the 256 rows of X pass through the array, 64 columns at a time.";
      if (c < r.length + N + 3) return "The first tile is finished. " + (job.name === "TWA" ? "Cell by cell, the new weights arrive from the Edge Memory. Each one overwrites an old weight directly after its last use, and <b>no cell waits</b>." : twin ? "The next two weights have waited in registers beside every cell. Now they replace the old ones, cell by cell." : "The next weight has waited in register A1 of every cell. Now it moves to A2, cell by cell, and A1 is loaded again.");
      return "Four tiles belong to each group of " + COLUMNS * r.work + " columns of Y. Every tile adds 64 products to each of their results" + (plain ? "." : ", and <b>the picture becomes clearer</b>.");
    }

    /* ------------------------------------------------------------------ a new product */
    /* in the background: the complete simulation, with all registers saved at the start of every tile, so that every cycle can be shown at once; then the ordinary multiplication */
    function compute(j) {
      var r = j.rec, m = 0, column = new Int32Array(K), ms = UI.stopped ? 24 : 9; function alive() { return j === job; }
      slices(function () { var t0 = performance.now(), end; if (r.cycle === j.saved.length * r.length) j.saved.push(r.save()); end = r.step(Math.min(64, r.length - r.cycle % r.length)); j.work += performance.now() - t0; if (waiting) me.show(); return end; }, ms, alive, function () {
        slices(function () { var k, t, y; for (k = 0; k < K; k++) column[k] = j.W[k * M + m]; for (t = 0; t < T; t++) { y = 0; for (k = 0; k < K; k++) y += j.X[t * K + k] * column[k]; if (y !== r.Y[t * M + m]) { j.wrong[m]++; j.bad++; } } return ++m === M; }, ms, alive, function () { j.ready = true; if (waiting) me.show(); });
      });
    }
    function start(play) {
      var id = ++serial, s = o.settings(), name = s.array.split("/")[0], supply = +s.array.split("/")[1] || undefined; function alive() { return id === serial; }
      function go() {
        var n = numbers(s.numbers), used = n.W, hit = null; if (s.damage) { used = n.W.slice(); hit = { k: Math.floor(Math.random() * K), m: Math.floor(Math.random() * M) }; used[hit.k * M + hit.m] ^= 1; }
        var rec = Model.run(name, n.X, used, T, K, M, supply), now = {}; for (var k in rec.cells) now[k] = rec.cells[k].slice();
        job = { id: id, name: name, supply: supply, kind: s.numbers, X: n.X, W: n.W, used: used, hit: hit, y: n.y, rec: rec, view: Model.run(name, n.X, used, T, K, M, supply), now: now, c: -1, painted: -1, saved: [], plan: plan(rec), load: Model.loading(name, rec.tiles, rec.length / rec.clock), wrong: new Int32Array(M), bad: 0, work: 0, ready: false, told: false };
        MX.paint(n.X, n.x, 0, K); MW.paint(used, n.w, 0, M); MY.paint(rec.Y, 1, 0, M, true); pos = held = null; me.fit(job.plan.to); me.t = 0; o.begin(job); compute(job);
        if (play && UI.stopped) { me.pause(); me.t = job.plan.to; } else if (play) me.play(); me.show();
      }
      if (s.numbers === "random") { go(); return; } function ready() { if (alive()) prepare(alive, go); }
      if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("600 81px " + COND), document.fonts.load("italic 62px " + SANS), document.fonts.load("32px " + SANS)]).then(ready, ready); else ready();
    }

    me = UI.player({ figure: o.figure, eye: canvas, from: 0, to: 1, rate: 1, once: true, draw: draw, say: say,
      cycle: function (t) { if (!job) return 0; var p = position(job.plan, t); return p.sweep < 0 ? p.c : job.plan.end + Math.floor(50 * p.sweep) + (job.ready ? 1 : 0); },
      label: function (c) { return !job ? "" : c < job.plan.end ? "DSP cycle " + num(c) : "comparison"; },
      step: function (t, n) { if (!job) return 0; var p = position(job.plan, t), c = p.sweep < 0 ? p.c + n : n < 0 ? job.plan.end - 1 : job.plan.end; return c >= job.plan.end ? job.plan.to : job.plan.time[Math.max(0, c)]; } });
    var run = me.advance; me.advance = function (dt) { if (job && !waiting) run(dt); };                       // time waits for the numbers
    me.appear = function () { if (!serial) start(false); };
    window.addEventListener("resize", function () { me.show(); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { advance = {}; me.show(); });

    /* ------------------------------------------------------------------ chapters, choice of the chain, and the value of a single result */
    [].forEach.call(o.steps, function (b, i) { b.addEventListener("click", function () { if (!job) return; me.go(i === 3 && UI.stopped ? job.plan.to : job.plan.chapters[i]); if (!UI.stopped) me.play(); }); });
    function place(e) {
      var b = canvas.getBoundingClientRect(), x = e.clientX - b.left - INSET, y = e.clientY - b.top, A = L && L.A, Y = L && L.Y; if (!job || !A) return {};
      if (x >= A.x - 3 && x < A.x + A.w && y >= A.y - 3 && y <= A.y + A.h + 3) return { column: clamp(Math.floor((x - A.x) / A.pitch), 0, COLUMNS - 1), chain: clamp(3 - Math.floor((y - A.y) / (A.h / 4)), 0, 3) };
      return x >= Y.x && x < Y.x + Y.w && y >= Y.y && y < Y.y + Y.h ? { m: Math.floor((x - Y.x) / Y.w * M), t: Math.floor((y - Y.y) / Y.h * T) } : {};
    }
    function mark(q) { marked = { column: clamp(q.column, 0, COLUMNS - 1), chain: clamp(q.chain, 0, 3) }; held = null; me.show(); }
    function point(e) {
      var q = place(e), old = over; over = q.column === undefined ? null : q; canvas.style.cursor = over ? "pointer" : q.m === undefined ? "" : "crosshair"; if (!me.playing && (!old !== !over || (over && (old.column !== over.column || old.chain !== over.chain)))) me.show();
      if (q.m === undefined) { Results.untip(); return; } var k, y = 0, v = job.view.Y[q.t * M + q.m]; for (k = 0; k < K; k++) y += job.X[q.t * K + k] * job.W[k * M + q.m];
      Results.tip(e.clientX, e.clientY, "<b>Row " + (q.t + 1) + ", column " + (q.m + 1) + " of Y</b>array: " + (v ? num(v) : "not computed yet") + "<br>ordinary multiplication: " + num(y));
    }
    canvas.addEventListener("pointermove", point); canvas.addEventListener("pointerdown", point);
    canvas.addEventListener("pointerleave", function () { over = null; Results.untip(); if (!me.playing) me.show(); });
    canvas.addEventListener("click", function (e) { var q = place(e); if (q.column !== undefined) mark(q); });
    canvas.addEventListener("keydown", function (e) { var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { e.preventDefault(); mark({ column: marked.column + d[0], chain: marked.chain + d[1] }); } });
    return { start: start, player: me, look: function () { return job; } };
  }
  return { connect: connect };
})();
