// Marcador final más probable de la NFL en vivo: nunca baja de lo que llevan y siempre coincide con el ganador
const { nflMarcador: f } = require("../core.js"), assert = require("assert");
let r = f({ sa: 27, sh: 16, eA: 28, eH: 17, ok: (a, h) => a > h }); assert.deepStrictEqual([r.a, r.h], [27, 16]);   // casi no queda tiempo
r = f({ sa: 24, sh: 24, eA: 24.1, eH: 24, ok: (a, h) => a > h }); assert.deepStrictEqual([r.a, r.h], [27, 24]);      // empate al final
let s = 7, dif = 0, n = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, P = [0, 3, 6, 7, 10, 13, 16, 20, 24, 28];
for (let k = 0; k < 4000; k++) {
  const sa = P[k % 10], sh = P[(k / 10 | 0) % 10], q = rnd(), eA = sa + q * 27 * rnd(), eH = sh + q * 27 * rnd(), w = eA > eH, x = f({ sa, sh, eA, eH, ok: (a, h) => (w ? a > h : h > a) });
  assert(x.a >= sa && x.h >= sh && (w ? x.a > x.h : x.h > x.a), JSON.stringify([sa, sh, eA, eH, x])); assert(![1, 2, 4, 5].includes(x.a - sa) && ![1, 2, 4, 5].includes(x.h - sh));
  dif += Math.abs(x.a + x.h - eA - eH); n++;
}
assert(dif / n < 1.5); console.log("✓ NFL: marcador probable (diferencia media con el total esperado " + (dif / n).toFixed(2) + ")");
