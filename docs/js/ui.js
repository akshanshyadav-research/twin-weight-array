/* Small helpers for the moving diagrams: SVG elements, labels, and a player with play, step and a time line. No library is needed. */
"use strict";
var UI = (function () {
  var NS = "http://www.w3.org/2000/svg", reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches), stopped = reduced, players = [];
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function set(e, name, value) { var k = "_" + name; if (e[k] !== value) { e[k] = value; e.setAttribute(name, value); } }          // touches the page only when something changes
  function write(e, s) { if (e._s !== s) { e._s = s; e.textContent = s; } }
  function svg(parent, w, h, label) { return el("svg", { viewBox: "0 0 " + w + " " + h, role: "img", "aria-label": label }, parent); }
  function text(parent, x, y, s, cls, anchor) { var t = el("text", { x: x, y: y, "class": "t " + (cls || ""), "text-anchor": anchor || "start" }, parent); t.textContent = s; return t; }
  function html(tag, cls, parent, s) { var e = document.createElement(tag); if (cls) e.className = cls; if (s !== undefined) e.innerHTML = s; if (parent) parent.appendChild(e); return e; }
  function ease(x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); }
  function move(f) { return ease((f - 0.42) / 0.58); }                                  // things stand still in the first part of a cycle and move in the second

  function formula(parent, x, y, parts, cls, anchor) {
    var t = el("text", { x: x, y: y, "class": "t " + (cls || ""), "text-anchor": anchor || "start" }, parent), low = false;
    parts.forEach(function (p) { var sub = p[1] === "sub", s = el("tspan", { "class": p[1] || "" }, t); if (sub !== low) s.setAttribute("dy", sub ? "0.3em" : "-0.21em"); s.textContent = p[0]; low = sub; }); return t;
  }

  /* w0, w1, w0', w1' with a real subscript */
  function weightLabel(parent, x, y, cls, anchor) {
    var t = el("text", { x: x, y: y, "class": "t wl " + (cls || ""), "text-anchor": anchor || "middle" }, parent), w = el("tspan", { "class": "it" }, t), n = el("tspan", { "class": "sub", dy: "0.32em" }, t), p = el("tspan", { dy: "-0.224em" }, t);
    return { node: t, set: function (k, more) {
      var s = k ? "w" + k.set + k.tile + (more || "") : "", mark = k ? { 1: "\u2032", 2: "\u2033" }[k.plain ? 0 : k.tile] || "\u200a" : "";
      if (t._s !== s) { t._s = s; w.textContent = k ? "w" : ""; n.textContent = k ? k.set : ""; p.textContent = k ? mark + (more || "") : ""; } } };
  }
  /* a box that holds a weight; its color says which tile and which of the two weights */
  function register(parent, x, y, w, h, cls) {
    var g = el("g", {}, parent), r = el("rect", { x: x, y: y, width: w, height: h, rx: 2.5 }, g), l = weightLabel(g, x + w / 2, y + h / 2 + 5, cls);
    return { g: g, rect: r, label: l.node, set: function (k, state, more) {
      set(r, "class", "reg " + (k ? "w" + Math.min(1, k.tile) + k.set : "empty") + (state ? " " + state : "")); set(l.node, "class", "t wl " + (cls || "") + (k && k.tile && k.set && state !== "waits" ? " inv" : "")); l.set(k, more); } };
  }
  function at(g, x, y, opacity) { set(g, "transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")"); if (opacity !== undefined) set(g, "opacity", +opacity.toFixed(3)); }

  var ICON = { play: "M7 4.5v15l12-7.5z", pause: "M6.5 5h4v14h-4zM13.5 5h4v14h-4z", back: "M17 5v14L8 12zM5.5 5h2v14h-2z", next: "M7 5v14l9-7zM16.5 5h2v14h-2z" };
  function button(parent, name, label, click) {
    var b = html("button", "pl-" + name, parent); b.type = "button"; b.setAttribute("aria-label", label); b.title = label;
    var s = el("svg", { viewBox: "0 0 24 24", width: 20, height: 20, "aria-hidden": "true" }, b); b._path = el("path", { d: ICON[name] }, s); b.addEventListener("click", click); return b;
  }

  /* o: figure (element with .player and .now), from, to (cycles), rate (cycles per second), draw(t), say(c), label(c)
     If t is not a number of cycles: cycle(t) = the cycle that is shown, step(t, n) = the time n cycles later.  once: stop at the end.  eye: the element that must be on the screen */
  function player(o) {
    var bar = o.figure.querySelector(".player"), now = o.figure.querySelector(".now"), last = null, said = null;
    var cycle = o.cycle || function (t) { return Math.floor(t + 1e-6); }, step = o.step || function (t, n) { return n < 0 ? Math.ceil(t - 1e-6) - 1 : Math.floor(t + 1e-6) + 1; };
    var me = { t: o.from, playing: false, visible: false, started: false, speed: 1, figure: o.figure, eye: o.eye || o.figure };
    button(bar, "back", "One cycle back", function () { me.pause(); me.go(step(me.t, -1)); });
    var play = button(bar, "play", "Play", function () { if (me.playing) me.pause(); else me.play(); });
    button(bar, "next", "One cycle forward", function () { me.pause(); me.go(step(me.t, 1)); });
    var range = html("input", "", bar); range.type = "range"; range.min = o.from; range.max = o.to; range.step = 0.01; range.setAttribute("aria-label", "Time");
    range.addEventListener("input", function () { me.pause(); me.t = +range.value; me.show(); });
    range.addEventListener("change", function () { if (!o.step) me.go(Math.round(me.t)); });
    range.addEventListener("keydown", function (e) { var d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); me.pause(); me.go(o.step ? step(me.t, d) : Math.round(me.t) + d); } });
    var clock = html("output", "", bar), rate = html("button", "pl-speed", bar, "1\u00d7"); rate.type = "button"; rate.title = "Speed"; rate.setAttribute("aria-label", "Change speed");
    rate.addEventListener("click", function () { me.speed = me.speed === 1 ? 2 : me.speed === 2 ? 0.5 : 1; rate.textContent = (me.speed === 0.5 ? "\u00bd" : me.speed) + "\u00d7"; });
    me.go = function (c) { me.t = Math.max(o.from, Math.min(o.to, c)); me.show(); };
    me.play = function () { me.playing = me.started = true; if (me.t >= o.to - 1e-6) me.t = o.from; play._path.setAttribute("d", ICON.pause); play.setAttribute("aria-label", "Pause"); play.title = "Pause"; };
    me.pause = function () { me.playing = false; me.started = true; play._path.setAttribute("d", ICON.play); play.setAttribute("aria-label", "Play"); play.title = "Play"; };
    me.fit = function (to) { o.to = range.max = to; };
    me.advance = function (dt) { me.t += dt * o.rate * me.speed; var end = me.t >= o.to; if (end) me.t = o.once ? o.to : o.from; me.show(); if (end && o.once) me.pause(); };
    me.show = function () {
      var c = cycle(me.t); o.draw(me.t); if (document.activeElement !== range || me.playing || Math.abs(range.value - me.t) > 0.02) range.value = me.t;
      range.style.setProperty("--p", (100 * (me.t - o.from) / (o.to - o.from)).toFixed(1) + "%");
      if (c !== last) { last = c; clock.textContent = o.label(c); range.setAttribute("aria-valuetext", o.label(c)); var s = now && o.say ? o.say(c) : null; if (s !== said) { said = s; now.setAttribute("aria-live", me.playing ? "off" : "polite"); now.innerHTML = "<span>" + s + "</span>"; } }
    };
    me.show(); players.push(me); watch(me); return me;
  }

  /* diagrams run only while they are on the screen, and start by themselves the first time */
  var eye = window.IntersectionObserver ? new IntersectionObserver(function (list) {
    list.forEach(function (e) { var p = e.target._player; p.visible = e.isIntersecting; if (p.visible && p.appear) p.appear(); if (p.visible && !p.started && !stopped) p.play(); }); }, { threshold: 0.35 }) : null;
  function watch(p) { var e = p.eye || p.figure; e._player = p; if (eye) eye.observe(e); else p.visible = true; }
  var before = 0;
  function tick(now) { var dt = Math.min(0.1, (now - before) / 1000); before = now; players.forEach(function (p) { if (p.playing && p.visible) p.advance(dt); }); requestAnimationFrame(tick); }
  requestAnimationFrame(tick);

  /* one switch for all motion on the page */
  function motion(on) { stopped = !on; players.forEach(function (p) { if (on) p.play(); else p.pause(); }); }
  return { el: el, set: set, write: write, svg: svg, text: text, html: html, ease: ease, move: move, formula: formula, weightLabel: weightLabel, register: register, at: at, player: player, players: players, watch: watch, motion: motion,
           get reduced() { return reduced; }, get stopped() { return stopped; } };
})();
