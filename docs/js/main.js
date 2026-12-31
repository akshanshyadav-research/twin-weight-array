/* Connects the page with the diagrams. */
"use strict";
(function () {
  function $(s) { return document.querySelector(s); }
  function figure(id, scene) { scene.figure = $(id); return UI.player(scene); }

  /* diagrams without a time line: they repeat by themselves and stand still at a useful moment */
  function loop(node, draw, rate, to, still) {
    var p = { t: still, playing: false, visible: false, started: false, figure: node, play: function () { p.playing = p.started = true; if (p.fresh !== false) { p.t = 0; p.fresh = false; } }, pause: function () { p.playing = false; p.started = true; }, advance: function (dt) { p.t += dt * rate; if (p.t >= to) p.t -= to; draw(p.t); }, show: function () { draw(p.t); } };
    draw(still); UI.players.push(p); UI.watch(p); window.addEventListener("resize", p.show); return p;
  }
  var one = Scenes.strip($("#strip-one"), false, 10), two = Scenes.strip($("#strip-two"), true, 10); loop($("#strips"), function (t) { one(t); two(t); }, 7, 4000, 34);
  figure("#f-basic", Scenes.basic($("#basic"), $("#basic-y")));
  loop($("#f-tiles"), Scenes.tiles($("#tiles")), 1.1, 64, 20);
  loop($("#f-issue1"), Scenes.issue1($("#issue1")), 1.9, 19, 16); loop($("#f-issue2"), Scenes.issue2($("#issue2")), 1.35, 13.6, 12);
  figure("#f-cells", Scenes.cells($("#cell-one"), $("#cell-two")));
  figure("#f-replace", Scenes.replace($("#rep-cell"), $("#rep-time")));
  figure("#f-chain", Scenes.chain($("#chain-cells"), $("#chain-time")));
  var bus = Scenes.buses($("#buses")), choice = document.querySelectorAll("#bus-switch button"); [].forEach.call(choice, function (b, i) { b.addEventListener("click", function () { [].forEach.call(choice, function (c) { c.setAttribute("aria-pressed", c === b); }); bus(i === 1); }); }); bus(false);
  var array = Scenes.array($("#array-svg")); figure("#f-array", array);
  [].forEach.call(document.querySelectorAll(".parts li[data-part]"), function (li) { var id = li.getAttribute("data-part"); function mark(on) { for (var k in array.parts) array.parts[k].classList.toggle("dim", on && k !== id); } li.addEventListener("pointerenter", function () { mark(true); }); li.addEventListener("pointerleave", function () { mark(false); }); });
  figure("#f-race", Results.race($("#race"))); Results.effects($("#eff-a"), $("#eff-b"), $("#eff-c")); Results.compare($("#diff"), $("#diff-switch"), $("#diff-say")); Results.clocks($("#clocks")); Results.table($("#table2"));

  /* one button for all motion */
  var stop = $("#motion"); function label() { stop.textContent = UI.stopped ? "Start motion" : "Stop motion"; } stop.addEventListener("click", function () { UI.motion(UI.stopped); label(); }); label();

  /* the full product in the browser */
  var run = $("#run"), out = $("#outcome"), num = Results.num;
  function facts(list) { out.innerHTML = "<dl>" + list.map(function (f) { return "<div><dt>" + f[0] + "</dt><dd>" + f[1] + "<small" + (f[3] ? " class=\"" + f[3] + "\"" : "") + ">" + f[2] + "</small></dd></div>"; }).join("") + "</dl>"; }
  var pipeline = Pipeline.connect({
    figure: $("#f-run"), canvas: $("#pipe"), steps: document.querySelectorAll("#run-steps button"),
    settings: function () { return { array: $("#run-array").value, numbers: $("#run-numbers").value, damage: $("#run-damage").checked }; },
    begin: function () { out.innerHTML = "<p>131,072 results are computed and then compared. The result appears here.</p>"; run.textContent = UI.stopped ? "Multiply now" : "Multiply again"; },
    done: function (job) {
      var r = job.rec, board = job.supply ? 0 : RESULTS.arrays[job.name].cycles; run.textContent = "Multiply again";
      facts([["Results compared with an ordinary multiplication", num(256 * 512), job.bad ? num(job.bad) + " wrong: the damaged weight was noticed" : "0 wrong", job.bad ? "wrong" : ""],
        ["Duration in logic cycles", num(r.cycles), board ? (board === r.cycles ? "the board counted the same number" : "the board counted " + num(board)) : "about twice as many as with 128 activations"],
        ["Idle cells", Math.round(100 * r.idle / (r.idle + r.products)) + "%", "of all cells and DSP cycles"], ["Activations read", num(r.activations), "simulated in " + num(job.work / 1000, 1) + " s"]]);
    } });
  run.addEventListener("click", function () { pipeline.start(true); });
  ["#run-array", "#run-numbers", "#run-damage"].forEach(function (s) { $(s).addEventListener("change", function () { pipeline.start(!UI.stopped); }); });

  /* links to the files of the repository: on GitHub Pages they lead to GitHub, in a local copy to the folder */
  var m = /^([^.]+)\.github\.io$/.exec(location.hostname), project = location.pathname.split("/")[1], home = m && project ? "https://github.com/" + m[1] + "/" + project + "/" : "";
  [].forEach.call(document.querySelectorAll("a[data-repo]"), function (a) { var p = a.getAttribute("data-repo"), folder = /\/$/.test(p) || !p; a.href = home ? home + (p ? (folder ? "tree" : /\.bit$/.test(p) ? "raw" : "blob") + "/HEAD/" + p : "") : "../" + p; });

  /* copy buttons, and the current section in the top bar */
  [].forEach.call(document.querySelectorAll(".code"), function (c) { if (!navigator.clipboard) return; var b = UI.html("button", "", c, "Copy"); b.type = "button"; b.addEventListener("click", function () { navigator.clipboard.writeText(c.querySelector("[data-copy]") ? c.querySelector("[data-copy]").textContent : c.querySelector("pre").textContent).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1600); }); }); });
  if (window.IntersectionObserver) { var links = {}; [].forEach.call(document.querySelectorAll(".bar nav a"), function (a) { links[a.getAttribute("href").slice(1)] = a; }); var eye = new IntersectionObserver(function (list) { list.forEach(function (e) { if (e.isIntersecting) { for (var k in links) links[k].classList.toggle("here", k === e.target.id); } }); }, { rootMargin: "-30% 0px -60% 0px" }); for (var id in links) if (document.getElementById(id)) eye.observe(document.getElementById(id)); }
})();
