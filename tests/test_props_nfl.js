// Props NFL: el % es realista (la línea de la casa manda), baja al subir la línea y "Esperamos" nunca contradice el lado marcado
const fs = require("fs"), path = require("path"), vm = require("vm"), ok = require("assert"), R = path.join(__dirname, "..");
const run = fs.readFileSync(path.join(R, "scripts/nfl/props_run.js"), "utf8"), nada = () => null;
const ctx = new Function("nada", run.slice(run.indexOf("const ctx"), run.indexOf("vm.createContext")) + ";return ctx")(nada);
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(R, "js/nfl.js"), "utf8"), ctx);
const d = JSON.parse(fs.readFileSync(path.join(R, "data/nfl.json"), "utf8")), E = ctx.window.PRNFL._eval; let n = 0, mx = 0, s = 0;
Object.entries(d.props || {}).forEach(([id, pr]) => Object.keys(pr).forEach((k) => {
  if (!d.players.some((p) => String(p.id) === id)) return; const L = pr[k][0], x = E(d, id, k, L); if (!x) return;
  const p = Math.max(x.pOver, 1 - x.pOver); n++; s += p; mx = Math.max(mx, p); ok(p < 0.65, `${id} ${k} ${p}`); ok(x.pOver >= 0.5 ? x.med > L : x.med < L);
  const a = E(d, id, k, L + 1), b = E(d, id, k, Math.max(0.5, L - 1)); ok(a.pOver <= x.pOver + 1e-6 && b.pOver >= x.pOver - 1e-6, `${id} ${k} no baja con la línea`);
}));
console.log(n ? `✓ props NFL: ${n} líneas, promedio ${(100 * s / n).toFixed(1)}%, máximo ${(100 * mx).toFixed(1)}%` : "✓ props NFL (sin líneas ahora)");
