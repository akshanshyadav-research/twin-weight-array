/* The moving diagrams. Every scene is a function of time only: draw(t) shows cycle floor(t) and the way to the next one.
   What a cell holds and uses comes from Model.cell, which is tested against the simulation of the implemented circuit. */
"use strict";
var Scenes = (function () {
  var el = UI.el, set = UI.set, write = UI.write, text = UI.text, at = UI.at, move = UI.move, N = Model.N;
  function mod(a, n) { return ((a % n) + n) % n; }
  function cycle(c) { return "DSP cycle " + (c < 0 ? "\u2212" : "") + Math.abs(c); }
  function V(s, prime) { return "<i>w</i><sub>" + s + "</sub>" + (prime ? "\u2032" : ""); }

  /* ------------------------------------------------------------------ opening picture: the same input values pass a conventional cell and a Twin-Weight Cell */
  function opening(box, twin) {
    var s = UI.svg(box, 300, 170, twin ? "Twin-Weight Cell: every input value is multiplied by both weights." : "Conventional cell: every input value is multiplied by one weight, the other weight waits."), X = [92, 208], y = 121;
    var cell = el("rect", { x: 16, y: 2, width: 268, height: 166, rx: 7 }, s), links = [], boxes = [], balls = []; el("path", { "class": "wire act", d: "M0 " + y + "H300" }, s); text(s, 150, 160, "input values", "big act", "middle");
    X.forEach(function (x, k) { links.push(el("path", { d: "M" + x + " " + y + "V80" }, s)); boxes.push(el("rect", { x: x - 53, y: 18, width: 106, height: 66, rx: 4 }, s)); var on = twin || !k; text(s, x, 47, "weight", "big" + (on && k ? " inv" : on ? "" : " soft"), "middle"); text(s, x, 70, on ? "computes" : "waits", "big" + (on && k ? " inv b" : on ? " b" : " soft"), "middle"); });
    for (var n = 0; n < 3; n++) balls.push(el("circle", { cy: y, r: 14, "class": "disc" }, s));
    return function (t) {
      var c = Math.floor(t + 1e-6), p = move(t - c), turn = mod(c, 2), busy = twin || !turn;
      balls.forEach(function (b, n) { var q = turn + p + 2 * (n - 1); set(b, "cx", (X[0] + (X[1] - X[0]) * q).toFixed(1)); });      // two stops in the cell: under the first weight, under the second one
      set(cell, "class", "cell" + (busy ? "" : " off")); X.forEach(function (x, k) { var on = twin || !k; set(boxes[k], "class", "reg " + (on ? "w1" + k + (k === turn ? " used" : "") : "waits")); set(links[k], "class", "wire" + (on && k === turn ? " act on" : " faint")); });
    };
  }

  /* ------------------------------------------------------------------ a small systolic array with real numbers */
  function basic(box, table) {
    var W = [[2, 1, 3], [1, 4, 2], [3, 2, 1]], X = [[1, 2, 1], [3, 1, 2], [2, 3, 1], [1, 2, 3]], R = 3, C = 3, T = X.length, cw = 104, ch = 84, gx = 142, gy = 44, dx = cw + 14, dy = ch + 16;
    var s = UI.svg(box, 500, 352, "Three by three cells. Activations move to the right, partial sums move up."), cells = [], acts = [], sums = [];
    function cx(g) { return gx + g * dx; } function cy(r) { return gy + (R - 1 - r) * dy; }
    text(s, 10, 22, "activations, from the rows of X", "act"); text(s, cx(2) + cw, 22, "sums leave at the top", "sum", "end");
    for (var r = 0; r < R; r++) for (var g = 0; g < C; g++) {
      var c = el("g", {}, s); cells.push({ r: r, g: g, box: el("rect", { x: cx(g), y: cy(r), width: cw, height: ch, rx: 4, "class": "cell" }, c), times: text(c, cx(g) + 28, cy(r) + 47, "\u00d7", "op", "middle") });
      el("rect", { x: cx(g) + 12, y: cy(r) + 9, width: 32, height: 25, rx: 2.5, "class": "reg w10" }, c); text(c, cx(g) + 28, cy(r) + 27, W[r][g], "num", "middle");
    }
    X.forEach(function (row, n) { row.forEach(function (v, r) { var a = el("g", {}, s); el("circle", { r: 13.5, "class": "disc" }, a); text(a, 0, 5.2, v, "num inv", "middle"); acts.push({ n: n, r: r, g: a }); }); });
    X.forEach(function (row, n) { for (var g = 0; g < C; g++) { var a = el("g", {}, s); el("rect", { x: -19, y: -13, width: 38, height: 26, rx: 13, "class": "pill" }, a); var part = 0;
      sums.push({ n: n, c: g, g: a, text: text(a, 0, 5.2, "", "num inv", "middle"), value: row.map(function (v, r) { return part += v * W[r][g]; }) }); } });
    var rows = X.map(function (row, n) { var tr = UI.html("tr", "", table); return W[0].map(function (_, g) { return UI.html("td", "", tr, ""); }); });
    function draw(t) {
      var c = Math.floor(t + 1e-6), p = move(t - c);
      cells.forEach(function (k) { var n = c - k.r - k.g, on = n >= 0 && n < T; set(k.box, "class", "cell" + (on ? "" : " off")); set(k.times, "opacity", on ? 1 : 0); });
      acts.forEach(function (a) { var q = c - a.n - a.r + p, x = q >= 0 ? cx(0) + 28 + q * dx : q > -1 ? gx - 24 + (q + 1) * 52 : gx - 24 + (q + 1) * 38; at(a.g, x, cy(a.r) + 66, q < -3.1 ? 0 : q < -3 ? (q + 3.1) * 10 : q > 2 ? Math.max(0, 3 - q) : 1); });
      sums.forEach(function (a) { var q = c - a.n - a.c, y = cy(0) + ch / 2 - (q + p) * dy; if (q === 2) y = cy(2) + ch / 2 - p * 58; at(a.g, cx(a.c) + cw - 26, y, q < 0 ? 0 : q > 2 ? 0 : q === 2 ? 1 - p * p : 1); if (q >= 0 && q < 3) write(a.text, String(a.value[q])); });
      rows.forEach(function (row, n) { row.forEach(function (td, g) { var ready = c - n - g; var v = ready >= R ? String(sums[n * C + g].value[R - 1]) : ""; if (td.textContent !== v) td.textContent = v; td.className = ready === R ? "new" : ""; }); });
    }
    function say(c) {
      if (c < 0) return "The activations of each row of X wait at the left. Every row of cells starts one cycle after the row below.";
      if (c === 0) return "The first activation meets the first weight: 1 \u00d7 2 = 2. The sum starts with 2.";
      if (c === 1) return "The sum moves up and the next cell adds its product: 2 + 2 \u00d7 1 = 4. The activation moves on to the right and is used again.";
      if (c === 2) return "The third cell adds 1 \u00d7 3. The sum is complete: 7.";
      if (c === 3) return "The first result, 7, leaves at the top. It is the first number of X \u00b7 W.";
      var n = cells.filter(function (k) { var a = c - k.r - k.g; return a >= 0 && a < T; }).length;
      return n ? (n === 1 ? "One cell computes" : n + " cells compute") + " in this cycle. Results leave column by column, one cycle apart." : "All twelve results of X \u00b7 W are complete.";
    }
    return { from: -1, to: 9.99, rate: 0.9, draw: draw, say: say, label: function (c) { return "cycle " + (c < 0 ? "\u2212" : "") + Math.abs(c); } };
  }

  /* ------------------------------------------------------------------ a weight matrix of 256 x 512 is processed in 64 tiles of 64 x 32 weights */
  function tiles(box) {
    var s = UI.svg(box, 520, 236, "A weight matrix with 256 rows and 512 columns is divided into 64 tiles. The array computes them one after another."), x0 = 34, y0 = 34, w = 20, h = 40, list = [];
    text(s, x0, 18, "W: 256 \u00d7 512 weights = 64 tiles", "b"); text(s, 432, 18, "in the array", "b", "middle");
    for (var n = 0; n < 64; n++) list.push(el("rect", { x: x0 + Math.floor(n / 4) * w + 1, y: y0 + (n % 4) * h + 1, width: w - 2, height: h - 2, rx: 1.5 }, s));
    var big = el("g", {}, s), old = []; el("rect", { x: 384, y: 34, width: 96, height: 162, rx: 4, "class": "cell" }, big); for (var r = 0; r < 8; r++) for (var c = 0; c < 4; c++) old.push({ d: c + (7 - r), e: el("rect", { x: 391 + c * 21, y: 41 + r * 18.7, width: 19, height: 16.7, rx: 1.5 }, big) });
    var name = text(s, 432, 216, "", "num", "middle"), link = el("path", { "class": "wire" }, s);
    text(s, x0, 216, "one tile: 64 \u00d7 32 weights", "soft sm");
    return function (t) {
      var n = Math.floor(t), f = t - n; n = Math.min(63, n); list.forEach(function (e, k) { set(e, "class", k < n ? "w00" : k === n ? "w1" + n % 2 : "blk idle"); }); write(name, "tile " + (n + 1)); var k = Math.floor(n / 4) * w + x0 + w; set(link, "d", "M" + k + " " + (y0 + (n % 4 + 0.5) * h) + "H384");
      old.forEach(function (q) { var fresh = f * 14 > q.d; set(q.e, "class", "w1" + ((fresh ? n : n + 1) % 2 ? 1 : 0)); });
    };
  }

  /* ------------------------------------------------------------------ issue 1 and issue 2 as time lines */
  function lane(s, y, title, blocks, x0, unit) {
    text(s, 0, y, title, "b"); var g = el("g", {}, s), list = blocks.map(function (b) {
      var k = el("g", {}, g), r = el("rect", { x: x0 + b.at * unit + 1, y: y + 40, width: b.len * unit - 2, height: 30, rx: 2, "class": "blk " + b.cls }, k), mid = x0 + (b.at + b.len / 2) * unit; if (b.text) text(k, mid, y + 60, b.text, b.small ? "sm" : "", "middle"); else UI.formula(k, mid, y + 59, b.parts, b.small ? "sm" : "", "middle"); return { b: b, r: r, g: k }; });
    var head = el("path", { "class": "head", d: "M0 " + (y + 34) + "V" + (y + 76) }, s);
    return function (u) { list.forEach(function (k) { set(k.g, "opacity", u >= k.b.at ? 1 : 0.28); set(k.r, "class", "blk " + k.b.cls + (u >= k.b.at && u < k.b.at + k.b.len ? " here" : "")); }); set(head, "transform", "translate(" + (x0 + u * unit).toFixed(2) + " 0)"); };
  }
  function issue1(box) {
    var s = UI.svg(box, 540, 268, "Two ways to replace weights. In the original TPU and Gemmini, a second weight waits in every cell. In RaPiD, the array stops while it loads."), x0 = 158, unit = 24;
    var a = [0, 1, 2, 3].map(function (k) { return { at: k * 4, len: 4, cls: "w10", text: "tile " + (k + 1) }; }), b = [], u = 0;
    for (var k = 1; k <= 3; k++) { b.push({ at: u, len: 4, cls: "w10", text: "tile " + k }); u += 4; if (k < 3) { b.push({ at: u, len: 2, cls: "idle", text: "load", small: 1 }); u += 2; } }
    var A = lane(s, 18, "Original TPU, Gemmini: a second weight waits in every cell", a, x0, unit), B = lane(s, 156, "RaPiD: the array stops until the new weights are loaded", b, x0, unit);
    function icon(y, two) { el("rect", { x: 1, y: y, width: 138, height: 50, rx: 4, "class": "cell" }, s); var n = two ? 2 : 1, l = []; for (var i = 0; i < n; i++) { l.push({ r: el("rect", { x: 8 + i * 64, y: y + 8, width: two ? 58 : 122, height: 34, rx: 2.5 }, s), t: text(s, 8 + i * 64 + (two ? 29 : 61), y + 30, "", "sm", "middle") }); } return l; }
    var ia = icon(48, true), ib = icon(186, false); text(s, 1, 118, "one cell, two weight registers", "soft sm"); text(s, 1, 256, "one cell, one weight register", "soft sm");
    return function (t) { var v = Math.min(16, t); A(v); B(v); var tile = Math.min(3, Math.floor(v / 4)) + 1, q = b.filter(function (k) { return v >= k.at; }).pop();
      set(ia[0].r, "class", "reg w10"); write(ia[0].t, "works"); set(ia[1].r, "class", "reg waits"); write(ia[1].t, "waits");
      set(ib[0].r, "class", "reg " + (q.cls === "idle" ? "empty" : "w10")); write(ib[0].t, q.cls === "idle" ? "stopped, loading" : "works"); void tile; };
  }
  function issue2(box) {
    var s = UI.svg(box, 540, 268, "At 300 megahertz the multiplier is always busy. At 600 megahertz with the same activations it is idle in every second cycle."), x0 = 158, unit = 32, a = [], b = [];
    for (var k = 0; k < 6; k++) { a.push({ at: 2 * k, len: 2, cls: "w10", parts: [["b", "it"], [k, "sub"], [" \u00d7 "], ["w", "it"]] }); b.push({ at: 2 * k, len: 1, cls: "w10", parts: [["b", "it"], [k, "sub"], ["w", "it"]], small: 1 }, { at: 2 * k + 1, len: 1, cls: "idle", text: "idle", small: 1 }); }
    var A = lane(s, 18, "Multiplier at 300 MHz: always busy", a, x0, unit), B = lane(s, 156, "Multiplier at 600 MHz, same activations: idle half of the time", b, x0, unit), discs = [];
    [18, 156].forEach(function (y) { for (var k = 0; k < 6; k++) { var g = el("g", {}, s); el("circle", { r: 8.5, "class": "disc" }, g); text(g, 0, 4, k, "xs inv", "middle"); discs.push({ g: g, k: k, y: y + 40, x: x0 + 2 * k * unit + (y === 18 ? unit : unit / 2) }); } });
    function icon(y) { el("rect", { x: 1, y: y, width: 138, height: 50, rx: 4, "class": "cell" }, s); return { c: el("circle", { cx: 32, cy: y + 25, r: 15, "class": "ring" }, s), x: text(s, 32, y + 31, "\u00d7", "op", "middle"), t: text(s, 58, y + 30, "", "sm") }; }
    var ia = icon(48), ib = icon(186), na = text(s, 1, 118, "", "soft sm num"), nb = text(s, 1, 256, "", "soft sm num");
    return function (t) { var v = Math.min(12, t); A(v); B(v); var busy = v < 12 && Math.floor(v) % 2 === 0;
      discs.forEach(function (d) { var u = v - 2 * d.k, p = UI.ease((u + 1.2) / 1.2); at(d.g, d.x, d.y - 30 + p * 26, u < -1.2 ? 0 : u > 0.5 ? Math.max(0, 1 - (u - 0.5) * 2) : Math.min(1, p * 2)); });
      set(ia.c, "class", "ring on"); write(ia.t, "multiplies"); set(ib.c, "class", "ring" + (busy ? " on" : "")); set(ib.x, "opacity", busy ? 1 : 0.25); write(ib.t, busy ? "multiplies" : "idle");
      write(na, "products: " + Math.min(6, Math.floor(v / 2) + 1)); write(nb, "products: " + Math.min(6, Math.floor(v / 2) + 1)); };
  }

  /* ------------------------------------------------------------------ inside one cell (one DSP block) */
  function drawCell(s, o) {
    var y = o.y || 0, g = el("g", { transform: "translate(0 " + y + ")" }, s), k = {};
    el("rect", { x: 56, y: 58, width: 362, height: 240, rx: 6, "class": "cell" }, g);
    k.bus = el("path", { "class": "wire" + (o.bus ? "" : " faint"), d: "M136 14V82" }, g); text(g, o.bus ? 174 : 146, 26, o.bus ? "Weight Bus" : "new weights", o.bus ? "wgt" : "soft");
    k.p1 = el("path", { "class": "wire", d: "M136 124V139H178V152" }, g); k.p2 = el("path", { "class": "wire", d: "M284 124V139H242V152" }, g); k.shift = el("path", { "class": "wire", d: "M190 104H230" }, g); el("path", { "class": "tip", d: "M230 104l-7 -4v8z" }, g);
    el("path", { "class": "part", d: "M152 152H268L250 176H170Z" }, g); k.sel = text(g, 210, 169, "", "xs", "middle"); k.pm = el("path", { "class": "wire", d: "M210 176V204" }, g);
    el("path", { "class": "wire act", d: "M-20 226H86M142 226H188" }, g); el("path", { "class": "tip act", d: "M86 226l-8 -4.5v9zM188 226l-8 -4.5v9z" }, g); text(g, -23, 206, "activation", "act");
    el("path", { "class": "wire sum", d: "M376 340V246M376 206V10" }, g); el("path", { "class": "tip sum", d: "M376 6l-4.5 9h9zM376 246l-4.5 9h9z" }, g); text(g, 366, 26, "sum to the", "sum", "end"); text(g, 366, 43, "cell above", "sum", "end"); text(g, 366, 318, "sum from the", "sum", "end"); text(g, 366, 335, "cell below", "sum", "end");
    k.line = el("path", { "class": "wire", d: "M232 226H356" }, g); el("path", { "class": "tip", d: "M356 226l-8 -4.5v9z" }, g);
    el("circle", { cx: 376, cy: 226, r: 20, "class": "ring" }, g); text(g, 376, 233, "+", "op", "middle"); k.ring = el("circle", { cx: 210, cy: 226, r: 22, "class": "ring" }, g); k.times = text(g, 210, 233, "\u00d7", "op", "middle");
    text(g, 78, 78, "A1", "soft sm"); text(g, 230, 78, "A2", "soft sm"); k.A1 = UI.register(g, 78, 84, 112, 40); k.wait = text(g, 134, 108, "", "xs soft", "middle"); k.A2 = UI.register(g, 230, 84, 112, 40);
    el("rect", { x: 86, y: 207, width: 56, height: 38, rx: 2.5, "class": "reg empty" }, g); k.b = el("g", {}, g); el("circle", { r: 14, "class": "disc" }, k.b); k.bt = text(k.b, 0, 5, "", "num inv", "middle"); k.bn = el("g", {}, g); el("circle", { r: 14, "class": "disc" }, k.bn); k.bnt = text(k.bn, 0, 5, "", "num inv", "middle");
    k.prod = text(g, 296, 215, "", "num", "middle"); k.idle = text(g, 296, 215, "", "soft", "middle"); k.word = el("g", {}, g); k.wr = UI.register(k.word, -30, -14, 60, 28); k.over = el("g", {}, g); k.or = UI.register(k.over, -30, -14, 60, 28); k.note = text(g, 70, 288, o.note || "", "soft sm");
    /* v: A1, A2, from, b, next (activation that comes), p (progress to the next cycle), product, word (weight on the bus), shift (A1 moves to A2) */
    return function (v) {
      k.A1.set(v.A1, v.waits ? "waits" : v.from === "A1" ? "used" : "", v.more1); write(k.wait, v.next1 || ""); k.A2.set(v.A2, v.from === "A2" ? "used" : "", v.more2);
      var tone = v.from ? " on" + v[v.from].tile + v[v.from].set : ""; set(k.p1, "class", "wire" + (v.from === "A1" ? tone : " faint")); set(k.p2, "class", "wire" + (v.from === "A2" ? tone : " faint")); set(k.pm, "class", "wire" + (v.from ? tone : " faint"));
      set(k.line, "class", "wire" + (v.from ? tone : " faint")); set(k.ring, "class", "ring" + (v.from ? " on" : "")); set(k.times, "opacity", v.from ? 1 : 0.25); write(k.sel, v.from ? "uses " + v.from : ""); write(k.prod, v.from ? v.product : ""); write(k.idle, v.from ? "" : "idle");
      write(k.bt, v.b); var leaving = v.next !== undefined; at(k.b, 114, 226, leaving ? 1 - v.p : 1); write(k.bnt, leaving ? v.next : ""); at(k.bn, leaving ? -8 + 122 * v.p : -8, 226, leaving ? Math.min(1, v.p * 3) : 0);
      if (v.word) { k.wr.set(v.word); at(k.word, 136, 0 + 104 * v.wp, v.wp < 1 ? Math.min(1, v.wp * 4) : 0); } else at(k.word, 136, 0, 0);
      if (v.shift) { k.or.set({ tile: 1, set: 0 }); at(k.over, 134 + 152 * v.p, 104, v.p < 1 ? Math.min(1, v.p * 5) : 0); } else at(k.over, 134, 104, 0);
      set(k.bus, "class", "wire" + (v.word ? " on1" + v.word.set : o.bus ? "" : " faint")); set(k.shift, "class", "wire" + (v.shift ? " on10" : " faint"));
    };
  }

  /* contribution 1: the same activations and the same clock, one or two working weights */
  function cells(boxA, boxB) {
    var acts = [3, 1, 4, 2, 5, 3], w = [2, 5], count = 8, S = [], draws = [];
    [boxA, boxB].forEach(function (box, twin) {
      var s = UI.svg(box, 430, 424, twin ? "Twin-weight cell: the activation is multiplied by the first and then by the second weight." : "Conventional cell: one weight works, the other waits, and the multiplier is idle in every second cycle."), slots = [];
      s.setAttribute("viewBox", "-26 0 456 424"); draws.push(drawCell(s, { bus: false, note: "" }));
      for (var c = 0; c < count; c++) { var busy = twin || c % 2 === 0, g = el("g", {}, s); el("rect", { x: 3 + c * 53.4, y: 362, width: 49.4, height: 34, rx: 2, "class": "blk " + (busy ? "w1" + (c % 2) : "idle") }, g);
        text(g, 28 + c * 53.4, 384, busy ? acts[c >> 1] + "\u00d7" + w[c % 2] : "idle", (busy && c % 2 ? "inv " : "") + (busy ? "num sm" : "sm"), "middle"); slots.push(g); }
      text(s, 3, 416, "one slot = one DSP cycle", "soft sm"); S.push({ slots: slots, n: text(s, 427, 416, "", "num sm", "end") });
    });
    function draw(t) {
      var c = Math.min(count - 1, Math.floor(t + 1e-6)), p = move(t - c), turn = c % 2, b = acts[c >> 1], arrive = turn === 1 ? { next: acts[(c >> 1) + 1], p: p } : {};
      [0, 1].forEach(function (twin) {
        var busy = twin || !turn, from = !busy ? null : twin && turn ? "A1" : "A2", v = { A1: { tile: 1, set: 1, plain: 1 }, A2: { tile: 1, set: 0, plain: 1 }, from: from, b: String(b), product: b + "\u00d7" + w[turn] + " = " + b * w[turn], waits: !twin, more1: twin ? " = " + w[1] : "", more2: " = " + w[0], next: arrive.next === undefined ? undefined : String(arrive.next), p: arrive.p };
        if (!twin) { v.A1 = null; v.next1 = "next weight waits"; }
        draws[twin](v); S[twin].slots.forEach(function (g, k) { set(g, "opacity", k <= c ? 1 : 0.25); });
        write(S[twin].n, "activations " + ((c >> 1) + 1) + ", products " + (twin ? c + 1 : (c >> 1) + 1));
      });
    }
    function say(c) {
      c = Math.min(count - 1, c); var b = acts[c >> 1];
      return c % 2 === 0 ? "A new activation (" + b + ") arrives. Both cells multiply it by their first weight: " + b + " \u00d7 2 = " + b * 2 + "." :
        "The activation is still there. The conventional cell has nothing to do. The Twin-Weight Cell multiplies it by its second weight: " + b + " \u00d7 5 = " + b * 5 + ".";
    }
    return { from: 0, to: count - 0.01, rate: 0.75, draw: draw, say: say, label: function (c) { return "DSP cycle " + (Math.min(count - 1, c) + 1); } };
  }

  /* contribution 2 in one cell: registers, bus and multiplier around cycle e */
  var STORY = {
    "-4": "Normal operation on the old tile: first the weight in A2, then the weight in A1.", "-3": "Normal operation on the old tile: first the weight in A2, then the weight in A1.",
    "-2": "The old " + V(0) + " is used for the last time.", "-1": "The old " + V(1) + " is used for the last time. Register A1 may now be overwritten. The new " + V(0, 1) + " is on its way.",
    "0": "The new " + V(0, 1) + " enters A1 and is used <b>in the same cycle</b>. The old " + V(0) + " in A2 is no longer needed.", "1": V(0, 1) + " moves from A1 to A2 and overwrites the old " + V(0) + ". The new " + V(1, 1) + " enters A1 and is used at once.",
    "2": "Normal operation on the new tile: the weight in A2 \u2026", "3": "\u2026 then the weight in A1. Two weights were replaced, and the multiplier worked in every cycle.", "4": "Normal operation on the new tile." };
  function name(c) { return c === 0 ? "e" : c < 0 ? "e \u2212 " + -c : "e + " + c; }
  function replace(boxA, boxB) {
    var from = -4, count = 9, s = UI.svg(boxA, 430, 346, "One cell with its two weight registers, the Weight Bus and the multiplier."), d = drawCell(s, { bus: true }); s.setAttribute("viewBox", "-26 0 456 346");
    var q = UI.svg(boxB, 600, 322, "Time table of the replacement: contents of the Weight Bus, of the registers A1 and A2, and the weight that the multiplier uses."), x0 = 112, w = 54, X = function (c) { return x0 + (c - from) * w; }, bars = [], marks = [];
    text(q, X(0) - 8, 20, "old tile", "soft", "end"); text(q, X(0) + 8, 20, "new tile", "wgt"); text(q, 0, 48, "DSP cycle", "soft"); for (var c = from; c < from + count; c++) marks.push(text(q, X(c) + w / 2, 48, name(c), "it", "middle"));
    [["Weight Bus", 66, [[0, 1, 1, 0], [1, 2, 1, 1]]], ["Register A1", 122, [[from, 0, 0, 1], [0, 1, 1, 0], [1, 5, 1, 1]]], ["Register A2", 178, [[from, 1, 0, 0], [1, 5, 1, 0]]]].forEach(function (row) {
      text(q, 0, row[1] + 25, row[0], "b"); row[2].forEach(function (b) { var g = el("g", {}, q), r = UI.register(g, X(b[0]) + 1, row[1], (b[1] - b[0]) * w - 2, 40); r.set({ tile: b[2], set: b[3] }); bars.push({ l: r.label, at: b[0], end: b[1] }); }); });
    text(q, 0, 259, "Multiplier", "b"); for (c = from; c < from + count; c++) { var k = Model.cell(c), g = el("g", {}, q), r = UI.register(g, X(c) + 1, 234, w - 2, 40); r.set({ tile: k.tile, set: k.set }); text(q, X(c) + w / 2, 292, k.from, "soft sm", "middle"); } text(q, 0, 292, "takes it from", "soft sm");
    var cover = el("rect", { y: 56, height: 226, "class": "cover" }, q); el("path", { "class": "border", d: "M" + X(0) + " 10V304" }, q); var here = el("rect", { y: 56, width: w, height: 246, rx: 3, "class": "column" }, q);
    function draw(t) {
      var c = Math.floor(t + 1e-6), p = move(t - c), k = Model.cell(c), next = Model.takes(c + 1), odd = !Model.even(c);
      d({ A1: k.A1, A2: k.A2, from: k.from, b: "b", product: "", word: next >= 0 ? { tile: 1, set: next } : null, wp: next >= 0 ? p : 0, shift: c === 0 && p > 0.05, next: odd ? "b" : undefined, p: p });
      set(here, "x", X(c)); set(cover, "x", X(c + 1)); set(cover, "width", Math.max(0, X(from + count) - X(c + 1)) + 2); marks.forEach(function (m, i) { set(m, "class", "t it" + (i + from === c ? " b" : " soft")); }); bars.forEach(function (b) { var end = b.at <= c ? Math.min(b.end, c + 1) : b.end, first = end === c + 1 && end - b.at === 2; /* the middle of two cycles would lie on the frame */ set(b.l, "x", first ? X(b.at) + w / 2 : (X(b.at) + X(end)) / 2); });
    }
    return { from: from, to: from + count - 0.01, rate: 0.6, draw: draw, say: function (c) { return STORY[c]; }, label: function (c) { return "cycle " + name(c); } };
  }

  /* contribution 2 in a chain: the change climbs like a wave, the weights arrive from the shared Edge Memory just in time */
  function chain(boxA, boxB, o) {
    o = o || {}; var from = -4, to = 22, h = 27, y0 = 52, H = y0 + N * h, Y = function (i) { return y0 + (N - 1 - i) * h; }, s = UI.svg(boxA, 610, H + 46, "A chain of 16 cells, two Weight Buses and the Edge Memory with two halves."), rows = [], mem = [[], []];
    text(s, 8, 20, "activations", "act"); text(s, 148, 20, "16 cells", "b"); text(s, 208, 42, "A2", "soft sm", "middle"); text(s, 262, 42, "A1", "soft sm", "middle"); text(s, 340, 20, "Weight Buses", "wgt", "middle"); text(s, 322, 42, "odd", "soft sm", "middle"); text(s, 360, 42, "even", "soft sm", "middle");
    text(s, 500, 20, "Edge Memory", "mem", "middle"); text(s, 446, 42, "this half delivers", "soft sm", "middle"); text(s, 556, 42, "this half is filled", "soft sm", "middle");
    el("path", { "class": "wire sum", d: "M160 " + (H + 14) + "V" + (y0 - 10) }, s); el("path", { "class": "tip sum", d: "M160 " + (y0 - 14) + "l-4.5 9h9z" }, s); text(s, 160, H + 30, "sums climb", "sum", "middle");
    var bus = [el("path", { "class": "busline", d: "M360 " + y0 + "V" + H }, s), el("path", { "class": "busline", d: "M322 " + y0 + "V" + H }, s)];
    for (var half = 0; half < 2; half++) el("rect", { x: 396 + half * 110, y: y0 - 2, width: 100, height: N * h + 2, rx: 4, "class": "mem" }, s);
    for (var i = 0; i < N; i++) {
      var g = el("g", {}, s), y = Y(i), r = { box: el("rect", { x: 112, y: y + 1.5, width: 184, height: h - 3, rx: 3, "class": "cell" }, g) }; text(g, 119, y + 18, i, "num sm soft"); r.dot = el("circle", { cx: 160, r: 4, "class": "drop" }, g);
      r.act = el("g", {}, g); el("circle", { r: 10, "class": "disc" }, r.act); r.n = text(r.act, 0, 4, "", "xs inv num", "middle"); el("path", { "class": "wire act", d: "M58 " + (y + h / 2) + "H110" }, g); el("path", { "class": "tip act", d: "M112 " + (y + h / 2) + "l-7 -4v8z" }, g);
      r.A2 = UI.register(g, 184, y + 4, 48, h - 8, "sm"); r.A1 = UI.register(g, 238, y + 4, 48, h - 8, "sm"); r.tap = el("path", { "class": "tap", d: "M" + (i % 2 ? 322 : 360) + " " + (y + h / 2) + "H288" }, g); rows.push(r);
      for (half = 0; half < 2; half++) mem[half].push([0, 1].map(function (z) { var m = UI.register(s, 401 + half * 110 + z * 46, y + 4, 44, h - 8, "sm"); return m; }));
    }
    var words = [0, 1].map(function () { var g = el("g", {}, s), r = UI.register(g, -20, -h / 2 + 5, 40, h - 10, "sm"); return { g: g, r: r }; }), loader = text(s, 556, H + 30, "Weight Loader", "wgt", "middle"); el("path", { "class": "wire", d: "M556 " + (H + 16) + "V" + (H + 2) }, s); void loader;
    /* staircase: which weight every cell uses in every cycle */
    var q = UI.svg(boxB, 470, H + 46, "Which weight each of the 16 cells uses in every DSP cycle. The border between old and new tile climbs like a staircase."), cw = 432 / (to - from + 1), QX = function (c) { return 34 + (c - from) * cw; }, squares = [], stairs = "";
    text(q, 34, 20, "Weight used in every DSP cycle", "b"); [["w00", 0], ["w10", 1]].forEach(function (k) { void k; });
    for (i = 0; i < N; i++) { text(q, 26, Y(i) + 18, i, "num sm soft", "end"); for (var c = from; c <= to; c++) { var u = Model.cell(c - i); squares.push({ c: c, e: el("rect", { x: QX(c) + 0.7, y: Y(i) + 1, width: cw - 1.4, height: h - 2, "class": "sq w" + u.tile + u.set }, q) }); } }
    for (i = 0; i < N; i++) stairs += (i ? "L" : "M") + QX(i) + " " + (Y(i) + h) + "L" + QX(i) + " " + Y(i); el("path", { "class": "stairs", d: stairs }, q);
    text(q, QX(-4) + 6, Y(15) - 8, "old tile", "soft"); text(q, QX(to) + cw, H + 18, "new tile", "wgt", "end"); for (c = 0; c <= 16; c += 4) text(q, QX(c) + cw / 2, H + 18, c, "num sm soft", "middle"); text(q, 34, H + 38, "DSP cycle, 0 = cell 0 starts the new tile", "soft sm"); var column = el("rect", { y: y0 - 3, width: cw, height: N * h + 6, "class": "column" }, q);
    function draw(t) {
      var c = Math.floor(t + 1e-6), p = move(t - c), used = [false, false];
      rows.forEach(function (r, i) {
        var s = c - i, k = Model.cell(s), y = Y(i) + h / 2; r.A1.set(k.A1, k.from === "A1" ? "used" : ""); r.A2.set(k.A2, k.from === "A2" ? "used" : ""); set(r.dot, "cy", (y - p * h).toFixed(2));
        write(r.n, String(mod(Math.floor(s / 2) + 100, 100))); at(r.act, 50, y); var w = Model.takes(s), n = Model.takes(s + 1); set(r.tap, "class", "tap" + (w >= 0 && p < 0.5 ? " on" + w : "")); if (w >= 0) used[i % 2] = true;
        [0, 1].forEach(function (z) { mem[0][i][z].set({ tile: 1, set: z }, s >= z ? "gone" : ""); var filled = c >= 0 && Math.floor(c / 2) > i && z === 0; mem[1][i][z].set(filled ? { tile: 2, set: z } : null, filled ? "later" : ""); });
        if (n >= 0) { var W = words[n], lane = i % 2 ? 322 : 360, from = 423 + n * 46, x = p < 0.45 ? from + (lane - from) * p / 0.45 : lane + (262 - lane) * (p - 0.45) / 0.55; W.r.set({ tile: 1, set: n }); at(W.g, x, y, p > 0 && p < 1 ? 1 : 0); W.seen = true; }
      });
      words.forEach(function (w) { if (!w.seen) at(w.g, 0, -50, 0); w.seen = false; }); [0, 1].forEach(function (z) { set(bus[z], "class", "busline" + (used[z] ? " on" : "")); });
      squares.forEach(function (k) { set(k.e, "opacity", k.c <= c ? 1 : 0.16); }); set(column, "x", QX(c).toFixed(2));
    }
    function parity(i) { return i % 2 ? "odd" : "even"; }
    function say(c) {
      if (c < 0) return "All 16 cells still compute the old tile (gray). The weights of the new tile wait in the Edge Memory beside the chain, not in the cells.";
      if (c === 0) return "Cell 0 starts the new tile. " + V(0, 1) + " arrives on the even bus and is used at once. Cells 1 to 15 still compute the old tile.";
      if (c < 16) return "Cell " + c + " starts the new tile with " + V(0, 1) + " from the " + parity(c) + " bus. In the same cycle, cell " + (c - 1) + " receives " + V(1, 1) + " from the " + parity(c - 1) + " bus." + (c < 15 ? " The cells above still finish the old tile." : "");
      if (c === 16) return "Cell 15 receives its last new weight. All 32 weights of the chain were replaced within 17 DSP cycles.";
      return "The whole chain computes the new tile. The buses are free again, and the Weight Loader goes on filling the other half of the Edge Memory. No cell was idle in any cycle.";
    }
    return { from: from, to: to + 0.99, rate: 1.1, draw: draw, say: say, label: cycle };
  }

  /* why two buses: which cell needs a weight in which cycle */
  function buses(box) {
    var n = 6, w = 56, h = 28, x0 = 124, s = UI.svg(box, 590, 296, "Each cell needs its two new weights in two successive cycles. With one bus, two cells would need a weight in the same cycle."), rows = [], busRows;
    text(s, 0, 20, "DSP cycle", "soft"); for (var c = 1; c <= 8; c++) text(s, x0 + (c - 0.5) * w, 20, c, "num soft", "middle");
    for (var i = 0; i < n; i++) { var y = 32 + (n - 1 - i) * (h + 3); text(s, 0, y + 19, "Cell " + i + " needs", ""); for (var z = 0; z < 2; z++) { var r = UI.register(s, x0 + (i + z) * w + 1, y, w - 2, h, "sm"); r.set({ tile: 1, set: z }); rows.push({ r: r, i: i, z: z }); } }
    el("path", { "class": "rule", d: "M0 226H590" }, s); busRows = el("g", {}, s);
    return function (two) {
      busRows.textContent = ""; (two ? ["Even bus", "Odd bus"] : ["One bus"]).forEach(function (label, b) {
        var y = 234 + b * 31; text(busRows, 0, y + 19, label, "b");
        for (var c = 1; c <= 7; c++) { var need = []; for (var i = 0; i < n; i++) for (var z = 0; z < 2; z++) if (i + z + 1 === c && (!two || i % 2 === b)) need.push({ i: i, z: z });
          if (!need.length) continue; var x = x0 + (c - 1) * w + 1;
          if (need.length === 1) UI.register(busRows, x, y, w - 2, h, "sm").set({ tile: 1, set: need[0].z }); else { el("rect", { x: x, y: y, width: w - 2, height: h, rx: 2.5, "class": "clash" }, busRows); text(busRows, x + w / 2 - 1, y + 19, "conflict", "sm b bad", "middle"); } } });
      if (!two) text(busRows, 0, 286, "A bus carries one weight per DSP cycle, but from cycle 2 on two cells need one at the same time.", "sm soft"); };
  }

  /* the complete array: 16 columns with 4 chains of 16 cells */
  function array(box) {
    var from = -6, to = 58, W = 1100, H = 560, s = UI.svg(box, W, H, "The complete array with 1,024 cells. The change of the tile climbs through every chain and moves from column to column."), cx = function (c) { return 100 + c * 46; }, ch = 98, cy = function (k) { return 92 + (3 - k) * (ch + 10); }, cell = ch / 16, parts = {}, squares = [], edges = [], accs = [];
    function part(id, n, x, y) { var g = parts[id] || (parts[id] = el("g", { "class": "part-" + id }, s)); if (n) { el("circle", { cx: x, cy: y, r: 12, "class": "badge" }, g); text(g, x, y + 5, n, "inv b", "middle"); } return g; }
    var g = part("act"); el("rect", { x: 8, y: cy(3), width: 46, height: 4 * ch + 30, rx: 4, "class": "store" }, g); text(g, 0, 0, "Activation Buffer", "b", "middle").setAttribute("transform", "translate(36 " + (cy(3) + 2 * ch + 15) + ") rotate(-90)");
    g = part("load"); el("rect", { x: 92, y: 524, width: 742, height: 28, rx: 4, "class": "cell" }, g); text(g, 463, 543, "Weight Loader: one weight per column and logic cycle", "b", "middle"); g = part("acc"); g = part("out"); el("rect", { x: 92, y: 6, width: 742, height: 24, rx: 4, "class": "store" }, g); text(g, 463, 23, "Output Buffer", "b", "middle");
    for (var c = 0; c < 16; c++) {
      g = parts.acc; accs.push(el("rect", { x: cx(c), y: 46, width: 36, height: 26, rx: 3, "class": "cell" }, g)); text(g, cx(c) + 18, 64, "\u03a3", "op sm", "middle"); el("path", { "class": "wire sum", d: "M" + (cx(c) + 11) + " " + (cy(3) - 2) + "V74M" + (cx(c) + 18) + " 46V32" }, g);
      for (var k = 0; k < 4; k++) {
        if (c === 0) { el("path", { "class": "wire act", d: "M56 " + (cy(k) + ch / 2) + "H94" }, parts.act); el("path", { "class": "tip act", d: "M98 " + (cy(k) + ch / 2) + "l-8 -4.5v9z" }, parts.act); }
        var e = part("edge"); edges.push({ c: c, r: [el("rect", { x: cx(c) + 26, y: cy(k), width: 10, height: ch / 2 - 1, rx: 1.5, "class": "mem" }, e), el("rect", { x: cx(c) + 26, y: cy(k) + ch / 2 + 1, width: 10, height: ch / 2 - 1, rx: 1.5, "class": "mem" }, e)] });
        for (var i = 0; i < 16; i++) squares.push({ i: i, c: c, e: el("rect", { x: cx(c), y: (cy(k) + (15 - i) * cell + 0.4).toFixed(2), width: 22, height: (cell - 0.8).toFixed(2) }, s) });
      }
      el("path", { "class": "wire faint", d: "M" + (cx(c) + 31) + " 522V" + (cy(0) + ch + 2) }, parts.load);
    }
    part("act", 1, 31, cy(3) - 2); part("load", 2, 92, 524); part("edge", 3, cx(0) + 31, cy(3) - 6); part("acc", 8, cx(0) + 2, 46);
    el("rect", { x: cx(15) - 5, y: cy(3) - 5, width: 46, height: ch + 10, rx: 4, "class": "column" }, s);

    /* two cells of the marked chain, enlarged: here the parts 4 to 7 are visible */
    var fx = cx(15) + 41, zoom = [], bus = [], back = el("g", {}); s.insertBefore(back, s.firstChild);
    el("path", { "class": "wire faint", d: "M" + fx + " " + (cy(3) - 5) + "L852 6M" + fx + " " + (cy(3) + ch + 5) + "L852 552" }, back); el("rect", { x: 852, y: 6, width: 244, height: 546, rx: 6, "class": "panel" }, back); [62, 276].forEach(function (y) { el("rect", { x: 876, y: y, width: 144, height: 200, rx: 5, "class": "cell" }, back); });
    text(s, 864, 27, "One chain, enlarged", "b"); text(s, 864, 44, "two of its 16 cells", "sm soft");
    el("rect", { x: 1066, y: 62, width: 22, height: 450, rx: 3, "class": "mem on" }, part("edge")); text(parts.edge, 0, 0, "Edge Memory", "b", "middle").setAttribute("transform", "translate(1082 287) rotate(-90)");
    g = part("bus"); [1036, 1052].forEach(function (x, b) { bus.push(el("path", { "class": "wire", d: "M1066 " + (488 + 14 * b) + "H" + x + "V62" }, g)); }); text(g, 1088, 536, "even and odd Weight Bus", "sm", "end");
    [0, 1].forEach(function (i) {
      var y = i ? 62 : 276, z = { i: i }; text(s, 1012, y + 191, "Cell " + i, "sm soft", "end");
      g = part("bus"); z.tap = el("path", { "class": "wire", d: "M" + (i ? 1052 : 1036) + " " + (y + 39) + "H1012" }, g); el("circle", { cx: i ? 1052 : 1036, cy: y + 39, r: 3.2, "class": "tip" }, g);
      g = part("reg"); text(g, 992, y + 18, "A1", "sm soft", "middle"); text(g, 948, y + 18, "A2", "sm soft", "middle"); el("path", { "class": "wire", d: "M972 " + (y + 39) + "H964" }, g); z.A1 = UI.register(g, 973, y + 24, 38, 30); z.A2 = UI.register(g, 925, y + 24, 38, 30);
      g = part("mux"); z.p1 = el("path", { "class": "wire", d: "M992 " + (y + 54) + "V" + (y + 72) }, g); z.p2 = el("path", { "class": "wire", d: "M944 " + (y + 54) + "V" + (y + 72) }, g); el("path", { "class": "part", d: "M930 " + (y + 72) + "H1006L988 " + (y + 92) + "H948Z" }, g); z.sel = text(g, 968, y + 87, "", "xs", "middle"); z.pm = el("path", { "class": "wire", d: "M968 " + (y + 92) + "V" + (y + 107) }, g);
      el("path", { "class": "wire act", d: "M858 " + (y + 166) + "H1012M968 " + (y + 166) + "V" + (y + 139) }, s); el("path", { "class": "tip act", d: "M1016 " + (y + 166) + "l-8 -4.5v9zM968 " + (y + 135) + "l-4.5 8h9z" }, s);
      el("circle", { cx: 968, cy: y + 121, r: 14, "class": "ring" }, s); text(s, 968, y + 127, "\u00d7", "op", "middle");
      g = part("add"); el("path", { "class": "wire", d: "M954 " + (y + 121) + "H916" }, g); el("path", { "class": "tip", d: "M912 " + (y + 121) + "l8 -4.5v9z" }, g); el("path", { "class": "wire sum", d: "M898 " + (y + 214) + "V" + (y + 137) + "M898 " + (y + 107) + "V" + (y - 6) }, g); el("path", { "class": "tip sum", d: "M898 " + (y + 135) + "l-4.5 9h9zM898 " + (y - 10) + "l-4.5 9h9z" }, g);
      el("circle", { cx: 898, cy: y + 121, r: 14, "class": "ring" }, g); text(g, 898, y + 128, "+", "op", "middle"); zoom.push(z);
    });
    part("bus", 4, 1044, 56); part("reg", 5, 924, 84); part("mux", 6, 1009, 144); part("add", 7, 878, 166);
    function draw(t) {
      var c = Math.floor(t + 1e-6), n = 0; squares.forEach(function (q) { var u = Model.cell(c - q.i - 2 * q.c); n += u.tile; set(q.e, "class", "w" + u.tile + u.set); });
      edges.forEach(function (e) { var s = c - 2 * e.c; set(e.r[1], "class", "mem" + (s >= -1 && s <= 16 ? " on" : s > 16 ? " spent" : "")); });
      var d = c - 30;                                                                   // column 15 follows column 0 after 30 DSP cycles; a weight is on the bus one cycle before it is in A1
      bus.forEach(function (e, b) { set(e, "class", "wire" + (d >= b - 1 && d < b + 15 ? " on1" + ((d - b + 1) % 2) : "")); });
      zoom.forEach(function (z) { var v = d - z.i, u = Model.cell(v), one = u.from === "A1", tone = "wire on" + u.tile + u.set; z.A1.set(u.A1, one ? "used" : ""); z.A2.set(u.A2, one ? "" : "used"); write(z.sel, "uses " + u.from);
        set(z.p1, "class", one ? tone : "wire faint"); set(z.p2, "class", one ? "wire faint" : tone); set(z.pm, "class", tone); set(z.tap, "class", "wire" + (v === -1 ? " on10" : v === 0 ? " on11" : "")); });
    }
    function say(c) {
      draw.fresh = 0; squares.forEach(function (q) { draw.fresh += Model.cell(c - q.i - 2 * q.c).tile; }); var a = "<b>" + (1024 - draw.fresh).toLocaleString("en-US") + "</b> cells compute the old tile, <b>" + draw.fresh.toLocaleString("en-US") + "</b> the new one, <b>0</b> are idle.";
      if (c < 0) return "The old tile is computed in all 16 columns. " + a; if (c < 47) return "The change enters at the bottom of all four chains of column 0 and reaches the next column one logic cycle (two DSP cycles) later. " + a; return "2,048 weights were replaced. The array never stopped. " + a;
    }
    return { from: from, to: to + 0.99, rate: 5, draw: draw, say: say, label: cycle, parts: parts };
  }
  return { opening: opening, basic: basic, tiles: tiles, issue1: issue1, issue2: issue2, cells: cells, replace: replace, chain: chain, buses: buses, array: array, weight: V };
})();
