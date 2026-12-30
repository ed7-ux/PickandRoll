// Colegial «¿Quién gana la mitad?»: los % suman 100, el marcador nunca baja de lo que llevan ni contradice al favorito, y al acabarse el tiempo queda decidido
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert"), R = path.join(__dirname, "..");
const w = { addEventListener() {} }, ctx = { window: w, document: { addEventListener() {}, querySelector: () => null, getElementById: () => null, hidden: true }, console, setInterval() {}, setTimeout() {}, localStorage: { getItem: () => null, setItem() {} }, PNCore: require(path.join(R, "core.js")), navigator: {}, location: { search: "" } };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(R, "js", "cbb.js"), "utf8"), ctx); const C = w.CBB;
const go = (seg, sa, sh, q, L, S, des = false, dM = 0) => { const v = C._calc(seg, sh, sa, L, S); return C._mitad({ seg, sa, sh, q, T: v.T, M: v.M + dM, sdM: v.sdM, M0: v.M, S, des, dicho: [0.5, 0.04, 0.46] }); };
let n = 0;
for (let seg = 5; seg <= 2400; seg += 35) for (const [a, h] of [[0, 0], [22, 31], [40, 12], [30, 30]]) for (const S of [-23.5, -3, 0, 12.5]) for (const des of seg === 1200 ? [true] : [false]) {
  const o = go(seg, seg < 1200 ? a + 35 : a, seg < 1200 ? h + 33 : h, [35, 33], 150, S, des), r = o[0].est === "vivo" ? o[0] : o[1]; n++;
  assert(Math.abs(r.x.a + r.x.h + r.x.e - 1) < 1e-9 && r.x.e >= 0); if (r.ya) assert(r.p[0] >= r.ya[0] && r.p[1] >= r.ya[1]); assert(r.x.h > r.x.a ? r.p[1] >= r.p[0] : r.p[0] >= r.p[1]);
  assert.strictEqual(o[0].est, seg > 1200 ? "vivo" : "fin");
}
assert(n > 900); assert(go(1202, 30, 36, null, 150, 0)[0].x.h > 0.99); assert(go(1203, 30, 30, null, 150, 0)[0].x.e > 0.5); assert(go(3, 60, 72, [35, 33], 150, 0)[1].x.h > 0.99);
assert(go(1800, 20, 20, null, 150, 0, false, 6)[0].x.h > go(1800, 20, 20, null, 150, 0)[0].x.h);      // si Kalshi se inclina al local, su % de la mitad sube
assert.strictEqual(go(900, 60, 60, null, 150, 0), null); console.log("mitades Colegial: ok");
