// NBA en vivo y props en vivo: que los números tengan sentido en cualquier momento del partido.
"use strict";
const path = require("path"), P = require(path.join(__dirname, "..", "core.js")), N = P.nbaLive;
let mal = 0; const ok = (c, t) => { if (!c) { mal++; console.error("✕ " + t); } };
const L = 226, S = 4;
for (let seg = 2880; seg >= 0; seg -= 15) for (const m of [-25, -8, 0, 8, 25]) {
  const jug = (2880 - seg) / 2880, base = Math.round(L * jug / 2), sh = Math.max(0, base + Math.round(m / 2)), sa = Math.max(0, base - Math.round(m / 2));
  const v = N.calc({ seg, sh, sa, L, S }), g = N.gana(v);
  ok([v.T, v.M, v.sdT, v.sdM, g].every(isFinite) && g >= 0 && g <= 1, `finito ${seg} ${m}`);
  ok(v.T >= sh + sa, `el total nunca baja de lo anotado (${seg})`);
  ok(N.mas(v, L - 5) >= N.mas(v, L + 5) && N.por(v, -5) >= N.por(v, 5), `a línea más alta, menos probable (${seg})`);
}
const fin = N.calc({ seg: 0, sh: 110, sa: 108, L, S });
ok(N.gana(fin) > 0.99 && N.mas(fin, 217.5) > 0.99 && N.mas(fin, 219.5) < 0.01, "al terminar no quedan dudas");
ok(Math.abs(N.calc({ seg: 2880, sh: 0, sa: 0, L, S }).T - L) < 1.5, "al empezar se espera la línea");
for (let q = 1; q <= 4; q++) for (let r = 720; r >= 0; r -= 30) { const x = N.cuarto(q, r, 14, 14, 3, L, S); ok(Math.abs(x.h + x.a + x.e - 1) < 1e-6 && x.ph !== x.pa, `cuarto ${q} ${r}`); }
ok(N.cuarto(2, 5, 30, 24, 6, L, S).h > 0.98, "cuarto casi terminado");
ok(N.cuarto(1, 720, 0, 0, 0, L, 8).h > N.cuarto(1, 720, 0, 0, 0, L, -8).h, "el favorito gana más cuartos");
const p = { g: Array.from({ length: 12 }, (_, i) => [20261200 + i, "BOS", 1, 34, 24, 6, 5, 2, 1, 1]) }, sd = P.STATS[0];
const x = P.propLive({ p, sd, line: 24.5, proj0: 24, ps: [0, "", 0, 17, 12, 3, 2, 1, 0, 0, 2], done: false, E: 24, Ttot: 48, P0: 2, ck: { h: 55, a: 50 }, brk: true, oc: null, kl: null });
ok(x.proj > 20 && x.proj < 28 && x.pAll > 0.3 && x.pAll < 0.6, `prop a medio tiempo ${x.proj} ${x.pAll}`);
if (mal) { console.error(`${mal} fallas`); process.exit(1); }
{ // Marcador esperado: siempre del mismo lado que lo que se marca (Pelicans @ Nets, 26 dic: decía "Más de 211.5" y "Esperamos 211")
  const N = require("../core.js").nbaLive, ok = require("assert"); let s = 11, lejos = 0; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 3000; k++) {
    const seg = 5 + r() * 2800, sa = Math.round((2880 - seg) / 2880 * (95 + r() * 30)), sh = Math.round((2880 - seg) / 2880 * (95 + r() * 30)), v = N.calc({ seg, sh, sa, L: 205 + r() * 40, S: (r() - .5) * 20, ot: false });
    const xT = Math.floor(v.T + (r() - .5) * 6) + .5, xS = Math.floor(v.M + (r() - .5) * 6) + .5, hw = N.gana(v) >= .5, o = N.mas(v, xT) >= .5, c = N.por(v, xS) >= .5, x = N.esperado({ T: v.T, M: v.M, sa, sh, hw, xS, s: c, xT, o });
    ok(x.a >= sa && x.h >= sh && (hw ? x.h > x.a : x.a > x.h)); if ((x.a + x.h > xT) !== o || (x.h - x.a > xS) !== c) lejos++;
  }
  ok(lejos < 90, "se contradice en " + lejos); global._lejos = lejos;
}
console.log("✓ NBA en vivo: total, hándicap, ganador, cuartos y props");
