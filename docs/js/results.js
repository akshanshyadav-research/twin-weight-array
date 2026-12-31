/* The measured results: race, bars, comparison, line chart and table. All numbers come from results-data.js, which results/make_tables.py writes from the raw files of the board. */
"use strict";
var Results = (function () {
  var el = UI.el, text = UI.text, html = UI.html, set = UI.set, write = UI.write, A = RESULTS.arrays, ORDER = RESULTS.order;
  function num(v, d) { return v.toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function percent(a, b) { return Math.round(100 * (a / b - 1)); }
  function signed(p) { return (p > 0 ? "+" : p < 0 ? "\u2212" : "") + Math.abs(p) + "%"; }

  /* one small window for all charts */
  var float = html("div", "float", document.body); float.setAttribute("role", "status");
  function show(x, y, s) { float.innerHTML = s; float.className = "float show"; var w = float.offsetWidth, h = float.offsetHeight; float.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 14)) + "px"; float.style.top = Math.max(8, y - h - 12) + "px"; }
  function hide() { float.className = "float"; }
  function hover(g, s) {
    g.setAttribute("tabindex", "0"); g.addEventListener("pointermove", function (e) { show(e.clientX, e.clientY, s); }); g.addEventListener("pointerleave", hide); g.addEventListener("blur", hide);
    g.addEventListener("focus", function () { var r = g.getBoundingClientRect(); show(r.left + r.width / 2, r.top, s); });
  }

  /* the same product on the four arrays, with the measured times */
  var DATA = 256 * 256 * 512 * 2 / 1e6;       // one product: 256 x 256 x 512 MAC operations; two bytes per activation
  function race(box) {
    var notes = { "Base-300": "300 MHz, 64 activations", "Base-600": "600 MHz, 128 activations", "Base-2W": "600 MHz, 64 activations", "TWA": "600 MHz, 64 activations" }, uses = { "Base-300": 16, "Base-600": 16, "Base-2W": 32, "TWA": 32 }, end = 116;
    var rows = ORDER.map(function (a) { var row = html("div", "row" + (a === "TWA" ? " ours" : ""), box); html("div", "who", row, "<b>" + a + "</b><span>" + notes[a] + "</span>"); var track = html("div", "track", row), fill = html("div", "fill", track), n = html("div", "num", row), time = html("b", "", n), read = html("span", "", n); return { a: a, row: row, fill: fill, time: time, read: read }; });
    return { from: 0, to: 134, rate: 10, label: function (c) { return Math.min(c, 110) + " \u00b5s"; }, draw: function (t) {
      rows.forEach(function (r) { var us = A[r.a].us, v = Math.max(0, Math.min(t, us)), w = (100 * v / end).toFixed(2) + "%", done = t >= us; if (r.w !== w) { r.w = w; r.fill.style.width = w; } write(r.time, num(v, done ? 2 : 1) + " \u00b5s"); write(r.read, num(DATA / uses[r.a] * v / us, 2) + " MB of activations read"); set(r.row, "class", "row" + (r.a === "TWA" ? " ours" : "") + (done ? " done" : "")); }); },
      say: function (c) { return c < 56 ? "All four arrays multiply the same two matrices. The bars show how far they are." : c < 109 ? "The three arrays with a DSP clock of 600 MHz are finished. Base-600 had to read twice as many activations for it. Base-300 is still computing." : "Base-300 is finished as well. It took " + num(A["Base-300"].us, 2) + " \u00b5s, TWA " + num(A.TWA.us, 2) + " \u00b5s, with the same number of activations per logic cycle."; } };
  }

  function bars(box, value, unit, more) {
    var W = 340, h = 34, x0 = 74, s = UI.svg(box, W, ORDER.length * h + 8, ORDER.map(function (a) { return a + ": " + num(value(a)) + " " + unit; }).join(", ")), top = Math.max.apply(null, ORDER.map(value)), full = W - x0 - 66;
    ORDER.forEach(function (a, i) {
      var v = value(a), y = 6 + i * h, w = Math.max(1.5, full * v / top), r = Math.min(4, w / 2), g = el("g", { "class": "mark", role: "img", "aria-label": a + ": " + num(v) + " " + unit }, s);
      el("rect", { x: 0, y: y - 4, width: W, height: h, "class": "hit" }, g); text(g, x0 - 8, y + 18, a, a === "TWA" ? "b" : "", "end");
      el("path", { "class": "barmark" + (a === "TWA" ? " ours" : ""), d: "M" + x0 + " " + y + "h" + (w - r) + "q" + r + " 0 " + r + " " + r + "v" + (h - 8 - 2 * r) + "q0 " + r + " " + -r + " " + r + "h" + -(w - r) + "z" }, g); text(g, x0 + w + 7, y + 18, num(v), "num" + (a === "TWA" ? " b" : "")); hover(g, "<b>" + a + ": " + num(v) + " " + unit + "</b>" + more[a]);
    });
    el("path", { "class": "axis", d: "M" + x0 + " 0V" + (ORDER.length * h + 6) }, s);
  }
  function effects(a, b, c) {
    bars(a, function (n) { return n === "Base-600" ? A[n].gmac64[600] : A[n].gmac[600]; }, "GMAC/s", { "Base-300": "One working weight at 300 MHz.", "Base-600": "One working weight at 600 MHz. The multipliers are idle in every second cycle.", "Base-2W": "Two working weights at 600 MHz.", "TWA": "Two working weights at 600 MHz." });
    var w = { "Base-300": "The next weight waits in the second register of the DSP.", "Base-600": "The next weight waits in the second register of the DSP.", "Base-2W": "Two next weights wait in registers beside every DSP.", "TWA": "The next weights wait in an Edge Memory shared by 16 DSPs." };
    bars(b, function (n) { return A[n].size.ff_next_weights; }, "FFs", w); bars(c, function (n) { return A[n].size.lut_next_weights; }, "LUTs", w);
  }

  /* TWA compared with one of the baselines: every quantity in percent, better and worse */
  function compare(box, buttons, sentence) {
    var Q = [["Throughput", "GMAC/s", 1, function (a) { return A[a].gmac[600]; }, 0], ["Time for one product", "\u00b5s", -1, function (a) { return A[a].us; }, 2], ["Activations per logic cycle", "", -1, function (a) { return RESULTS.activations[a]; }, 0], ["LUTs", "", -1, function (a) { return A[a].size.lut; }, 0], ["FFs", "", -1, function (a) { return A[a].size.ff; }, 0],
      ["BRAMs (partial sums)", "", -1, function (a) { return A[a].size.bram; }, 0], ["URAMs (activations)", "", -1, function (a) { return A[a].size.uram_activations; }, 0], ["Board power", "W", -1, function (a) { return A[a].watts[600]; }, 2], ["Energy per operation", "pJ", -1, function (a) { return A[a].pj[600]; }, 2]];
    var SAY = { "Base-300": "<b>Same number of activations, twice the throughput.</b> TWA needs more logic and more power for it, but a third less energy per operation.", "Base-600": "<b>Same throughput, half the activations.</b> TWA needs fewer flip-flops and less power, but more lookup tables, mainly for the Edge Memory and the multiplexers of the Weight Buses.", "Base-2W": "<b>Same throughput, less logic.</b> Base-2W keeps two next weights beside every DSP. TWA replaces them in place. The power is almost equal: TWA needs 0.21 W more." };
    var rows = Q.map(function (q) { var row = html("div", "row", box); html("div", "", row, q[0]); var plot = html("div", "plot", row); return { q: q, mark: html("div", "mark", plot), val: html("div", "val", plot) }; }), list = ORDER.slice(0, 3).map(function (b) { var k = html("button", "", buttons, b); k.type = "button"; k.addEventListener("click", function () { pick(b); }); return { b: b, k: k }; });
    function pick(b) {
      list.forEach(function (l) { l.k.setAttribute("aria-pressed", l.b === b); }); sentence.innerHTML = SAY[b];
      rows.forEach(function (r) {
        var t = r.q[3]("TWA"), v = r.q[3](b), p = percent(t, v), zero = 30, scale = 0.2, w = Math.abs(p) * scale, good = p * r.q[2] > 0, left = p < 0 ? zero - w : zero; r.mark.className = "mark " + (good ? "better" : "worse"); r.mark.style.left = left + "%"; r.mark.style.width = w + "%";
        r.val.style.left = "calc(" + (p < 0 ? zero : zero + w) + "% + 0.6rem)"; r.val.innerHTML = p === 0 ? "equal (" + num(t, r.q[4]) + (r.q[1] ? " " + r.q[1] : "") + ")" : "<b>" + signed(p) + "</b> " + (good ? "better" : "worse") + " (" + num(v, r.q[4]) + " to " + num(t, r.q[4]) + (r.q[1] ? " " + r.q[1] : "") + ")";
      });
    }
    pick("Base-300");
  }

  /* throughput at four clock frequencies, both arrays with 64 activations per logic cycle */
  function clocks(box) {
    var W = 720, H = 330, x0 = 58, x1 = 540, y0 = 280, y1 = 24, s = UI.svg(box, W, H, "Throughput at a DSP clock of 300, 400, 500 and 600 megahertz with 64 activations per logic cycle: TWA reaches twice the throughput of Base-600 at every clock."), C = RESULTS.clocks, X = function (m) { return x0 + 20 + (m - 300) / 300 * (x1 - x0 - 20); }, Y = function (v) { return y0 - (y0 - y1) * v / 700; };
    [0, 200, 400, 600].forEach(function (v) { el("path", { "class": v ? "grid" : "axis", d: "M" + x0 + " " + Y(v) + "H" + (x1 + 10) }, s); text(s, x0 - 9, Y(v) + 5, v, "soft num sm", "end"); }); text(s, x0 - 48, 14, "GMAC/s", "soft sm"); C.forEach(function (m) { text(s, X(m), y0 + 21, m, "soft num sm", "middle"); }); text(s, X(450), y0 + 43, "DSP clock (MHz)", "soft sm", "middle");
    var cross = el("path", { "class": "cross", opacity: 0 }, s);
    [["Base-600", "gmac64", "Base-600", "one working weight"], ["TWA", "gmac", "TWA", "two working weights"]].forEach(function (l) {
      var v = A[l[0]][l[1]], c = l[0] === "TWA" ? " ours" : ""; el("path", { "class": "ln" + c, d: "M" + C.map(function (m) { return X(m) + " " + Y(v[m]); }).join("L") }, s); C.forEach(function (m) { el("circle", { cx: X(m), cy: Y(v[m]), r: 5.5, "class": "pt" + c }, s); });
      text(s, X(600) + 16, Y(v[600]) + 1, l[2] + ", " + num(v[600]), "b"); text(s, X(600) + 16, Y(v[600]) + 18, l[3], "soft sm");
    });
    C.forEach(function (m) { var g = el("g", { role: "img", "aria-label": m + " MHz: TWA " + num(A.TWA.gmac[m], 1) + ", Base-600 " + num(A["Base-600"].gmac64[m], 1) + " GMAC/s" }, s), w = (x1 - x0) / 3; el("rect", { x: X(m) - w / 2, y: 0, width: w, height: y0 + 25, "class": "hit" }, g);
      hover(g, "<b>DSP clock " + m + " MHz</b>TWA: " + num(A.TWA.gmac[m], 1) + " GMAC/s<br>Base-600: " + num(A["Base-600"].gmac64[m], 1) + " GMAC/s<br>factor " + (A.TWA.gmac[m] / A["Base-600"].gmac64[m]).toFixed(2));
      function on() { cross.setAttribute("d", "M" + X(m) + " " + y1 + "V" + y0); cross.setAttribute("opacity", 0.5); } g.addEventListener("pointerenter", on); g.addEventListener("focus", on); g.addEventListener("pointerleave", function () { cross.setAttribute("opacity", 0); }); g.addEventListener("blur", function () { cross.setAttribute("opacity", 0); }); });
  }

  function table(node) {
    var rows = [["DSP clock (MHz)", function (a) { return a === "Base-300" ? "300" : "600"; }], ["Activations per logic cycle", function (a) { return RESULTS.activations[a]; }], ["Throughput (GMAC/s)", function (a) { return num(A[a].gmac[600], 1); }], ["Time for one product (\u00b5s)", function (a) { return num(A[a].us, 2); }], ["LUTs", function (a) { return num(A[a].size.lut); }], ["FFs", function (a) { return num(A[a].size.ff); }],
      ["\u2003of these, for the next weights: LUTs", function (a) { return num(A[a].size.lut_next_weights); }], ["\u2003of these, for the next weights: FFs", function (a) { return num(A[a].size.ff_next_weights); }], ["BRAMs (partial sums)", function (a) { return A[a].size.bram; }], ["URAMs (activations)", function (a) { return A[a].size.uram_activations; }], ["Board power (W)", function (a) { return num(A[a].watts[600], 2); }], ["Energy (pJ per MAC operation)", function (a) { return num(A[a].pj[600], 2); }], ["Results compared on the board", function (a) { return num(A[a].compared); }], ["Wrong results", function (a) { return A[a].wrong; }]];
    var head = html("tr", "", html("thead", "", node)); html("th", "", head, "Array").scope = "col"; ORDER.forEach(function (a) { html("th", a === "TWA" ? "ours" : "", head, a).scope = "col"; }); var body = html("tbody", "", node);
    rows.forEach(function (r) { var tr = html("tr", "", body); html("th", "", tr, r[0]).scope = "row"; ORDER.forEach(function (a) { html("td", a === "TWA" ? "ours" : "", tr, String(r[1](a))); }); });
  }
  return { tip: show, untip: hide, race: race, effects: effects, compare: compare, clocks: clocks, table: table, num: num };
})();
