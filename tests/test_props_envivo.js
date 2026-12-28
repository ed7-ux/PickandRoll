// Props en vivo: la fórmula de la NFL se porta bien en cualquier momento y la de la NBA nunca se contradice.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), A = require("assert"), nada = () => null, P = require("../core.js");
const ctx = { window: {}, document: { querySelector: nada, getElementById: nada, querySelectorAll: () => [], addEventListener: nada }, localStorage: { getItem: nada, setItem: nada }, console, Date, Math, JSON, setInterval: nada, setTimeout: nada, clearTimeout: nada, fetch: nada, navigator: {}, location: { search: "" } };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "nfl.js"), "utf8"), ctx);
const N = ctx.window.PRNFL, MU = { PY: 235, PC: 21, PTD: 1.5, REC: 4.2, RECY: 48, RY: 55, CAR: 14 };
for (const k in MU) for (let el = 0; el <= 1; el += 0.02) for (const r of [0, 0.5, 1, 2]) for (const d of [-20, 0, 20]) {
  const f = 1 - el, cur = MU[k] * el * r, m = N._falta(k, MU[k], cur, d, r, el, f);
  A(isFinite(m) && m > 0 && m < MU[k] * 2.2 * f + 0.02, `${k} ${el} ${r} ${d} ${m}`);
  let ant = 1.0001; for (const q of [0.5, 1.5, 3.5, 8.5, 20.5, 60.5, 150.5]) { const p = N._pasa(k, m, q, f); A(p >= 0 && p <= ant, `${k} baja con la línea ${p} ${ant}`); ant = p + 1e-9; }
}
A(N._falta("RECY", 48, 40, 0, 1.6, 0.05, 0.95) < 70, "un gran inicio no dispara la proyección");
A(N._pasa("RY", 27, 27, 0.5) < 0.5, "yardas: el promedio queda arriba del punto medio");
// NBA
const p = { g: Array.from({ length: 12 }, (_, i) => [20261200 + i, "BOS", 1, 34, 24, 6, 5, 2, 1, 1]) }, sd = P.STATS[0];
for (const line of [14.5, 20.5, 24.5, 28.5, 35.5]) for (const E of [6, 18, 24, 36, 45, 47.9]) for (const kl of [null, [[15.5, 0.9], [24.5, 0.42], [35.5, 0.05]]]) {
  const cur = Math.round(E / 2), x = P.propLive({ p, sd, line, proj0: 24, ps: [0, "", 0, E * 0.7, cur, 3, 2, 1, 0, 0, 2], done: false, E, Ttot: 48, P0: Math.min(4, Math.floor(E / 12) + 1), ck: { h: 55, a: 50 }, brk: false, oc: null, kl });
  A(x.pAll >= 0 && x.pAll <= 1 && isFinite(x.esp) && x.esp >= x.cur, "finito"); if (x.cur <= line) A((x.esp > line) === (x.pAll >= 0.5), `no se contradice ${line} ${E} ${x.pAll} ${x.esp}`);
  A(x.over(line) >= x.over(line + 3), "a línea más alta, menos probable");
}
console.log("props en vivo: OK");
