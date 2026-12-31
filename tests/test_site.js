/* node tests/test_site.js     the model behind the moving diagrams, compared with the simulation of the implemented circuit and with ordinary multiplication */
const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), Model = require(path.join(root, "docs/js/model.js"));
let failed = 0;
const lines = fs.readFileSync(path.join(root, "model/hardware_record.csv"), "utf8").trim().split("\n").slice(1).map(l => l.split(","));
let same = 0;
for (const [c, i, a1, a2, uses, act, even, odd] of lines) {              // names of the weights: 64 * tile + 32 * set + cell; the new tile starts with activation 25
  const s = c - i, k = Model.cell(s), name = r => 64 * r.tile + 32 * r.set + +i;
  let bus = [0, 0];                                                       // the word on a bus is in register A1 one cycle later
  for (let j = 0; j < 16; j++) { const w = Model.takes(c - j + 1); if (w >= 0) bus[j % 2] = 64 + 32 * w + j; }
  same += name(k.A1) === +a1 && name(k.A2) === +a2 && k.from === uses && 25 + Math.floor(s / 2) === +act && bus[0] === +even && bus[1] === +odd && name(k) === (uses === "A1" ? +a1 : +a2);
}
console.log(`diagrams: ${same} of ${lines.length} lines of the hardware record are equal`); failed += same !== lines.length;
function random(n, seed) { const x = new Int16Array(n); for (let i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; x[i] = seed >> 16; } return x; }
global.RESULTS = null; eval(fs.readFileSync(path.join(root, "docs/js/results-data.js"), "utf8").replace("var RESULTS", "global.RESULTS"));
for (const [name, supply] of [["Base-300"], ["Base-600"], ["Base-600", 64], ["Base-2W"], ["TWA"]]) {
  const T = 256, K = 256, M = 512, X = random(T * K, 11), W = random(K * M, 12), t0 = Date.now(), r = Model.run(name, X, W, T, K, M, supply);
  while (!r.step(4096)); const ms = Date.now() - t0; let wrong = 0;
  for (let t = 0; t < T; t++) for (let m = 0; m < M; m++) { let y = 0; for (let k = 0; k < K; k++) y += X[t * K + k] * W[k * M + m]; wrong += y !== r.Y[t * M + m]; }
  const board = supply ? r.cycles : RESULTS.arrays[name].cycles, ok = !wrong && !r.early && r.products === T * K * M && r.cycles === board && (supply ? r.idle > 0 : r.idle === 0);
  console.log(`${name}${supply ? " (64 activations)" : ""}: ${T * M} results, ${wrong} wrong, ${r.cycles} logic cycles${supply ? "" : " (board: " + board + ")"}, ${r.activations} activations, idle ${(100 * r.idle / (r.idle + r.products)).toFixed(0)} %, ${ms} ms  ${ok ? "ok" : "FAILED"}`); failed += !ok;
}
process.exit(failed ? 1 : 0);
