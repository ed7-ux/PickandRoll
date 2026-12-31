// Total por equipo al descanso: nunca contradice el final esperado de la tarjeta ni propone una línea que ya se pasó, y se califica bien
const fs = require("fs"), path = require("path"), assert = require("assert"), src = fs.readFileSync(path.join(__dirname, "../js/aciertos.js"), "utf8");
const cut = src.slice(src.indexOf("const lineasEq"), src.indexOf("const sumaE")), r1 = (x) => String(Math.round(x * 10) / 10), { totEquipo, lineasEq } = new Function("r1", cut + "return { totEquipo, lineasEq };")(r1);
const { nbaLive: NL } = require("../core.js"), Phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = Math.exp(-x * x / 2) * 0.3989423, p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - p : p; };
let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, T = { ic: "", nm: "X" };
const pois = (m, n) => { let p = Math.exp(-m), a = 0; for (let k = 0; k <= n; k++) { a += p; p *= m / (k + 1); } return 1 - a; };
for (let n = 0; n < 6000; n++) {
  const gol = n % 2, ya = gol ? [rnd() * 5 | 0, rnd() * 5 | 0] : [40 + rnd() * 35 | 0, 40 + rnd() * 35 | 0], E = ya.map((v) => v + (gol ? 0.2 + rnd() * 2.2 : 45 + rnd() * 20)), fin = E.map((v, i) => Math.max(ya[i], Math.round(v + (rnd() - 0.5) * (gol ? 1 : 4))));
  const mas = (l, x) => { const i = l ? 1 : 0; return gol ? pois(E[i] - ya[i], Math.floor(x) - ya[i]) : 1 - Phi((x - E[i]) / 8.7); }, res = fin.map((v) => v + (rnd() * 3 | 0));
  totEquipo({ a: T, h: T, ya, fin, b: E.map((v) => v + (gol ? 0 : (rnd() - 0.5) * 6)), mas, res }).forEach((x, i) => {
    assert(x.x > ya[i] && x.x % 1 === 0.5 && x.p >= 0.5 && x.p <= 0.99); assert(x.o === fin[i] > x.x, JSON.stringify([gol, ya, E, fin, x])); assert.strictEqual(x.r, (res[i] > x.x) === x.o ? "ok" : "ko");
  });
}
const k = totEquipo({ a: T, h: T, ya: [50, 50], fin: [110, 108], b: [109, 109], K: [{ x: 107.5, p: 0.6 }, null], mas: () => 0.55, res: null }); assert(k[0].x === 107.5 && k[0].kp === 0.6 && k[0].r === null && k[1].kp === null);
{ // con las líneas de Kalshi: la más pareja que no contradice el final esperado, con su precio
  const L = lineasEq([["A", 70.5, 0.62, 9], ["A", 73.5, 0.48, 9], ["B", 80.5, 0.9, 9]], ["A", "B"]), z = totEquipo({ a: T, h: T, ya: [35, 40], fin: [72, 81], b: [72, 81], Ks: L, mas: (l, x) => 1 - Phi((x - (l ? 81 : 72)) / 8), res: null });
  assert(z[0].x === 73.5 && !z[0].o && Math.abs(z[0].kp - 0.52) < 1e-9 && z[1].kp === null && z[1].x === 81.5, JSON.stringify(z));
  const y = totEquipo({ a: T, h: T, ya: [35, 40], fin: [75, 81], b: [72, 81], Ks: L, mas: (l, x) => 1 - Phi((x - (l ? 81 : 72)) / 8), res: null }); assert(y[0].x === 70.5 && y[0].o && y[0].kp === 0.62);
}
{ // sin puntos por equipo en Kalshi: cuota aproximada con su hándicap y total; con línea propia manda la de verdad
  const o = { a: T, h: T, ya: [25, 44], fin: [59, 86], b: [59, 86], mas: (l, x) => 1 - Phi((x - (l ? 86 : 59)) / 7), km: (l, x) => 1 - Phi((x - (l ? 86.4 : 58.5)) / 7), res: null }, z = totEquipo(o);
  assert(z.every((x) => x.kp === null && x.ka > 0.5 && x.ka < 0.65)); assert(totEquipo({ ...o, K: [{ x: 57.5, p: 0.6 }, null] })[0].ka === null && totEquipo({ ...o, km: null })[0].ka === null);
}
assert(NL.equipoMas({ T: 230, M: 4, sdT: 13.75, sdM: 10.6, p0: 0 }, true, 116.9) > 0.5); console.log("✓ Total por equipo al descanso");
{ // línea en número entero: con par escoge la más pareja de las dos vecinas y no se contradice con el final esperado; sin par queda como antes
  const T = { ic: "", nm: "x" }, f = (m, fin, par) => totEquipo({ a: T, h: T, ya: [35, 35], fin: [fin, fin], b: [79, 79], mas: (l, x) => 1 - Phi((x - m) / 8), res: null, par })[0];
  const u = f(78.7, 79, true), w = f(79.4, 79, true), v = f(78.7, 79, false); assert(u.x === 78.5 && u.o && w.x === 79.5 && !w.o && v.x === 79.5 && !v.o); const z = f(78.7, 78, true); assert(!z.o && z.x > 78);
}
