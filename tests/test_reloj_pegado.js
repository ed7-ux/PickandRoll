// ESPN deja a veces «fin de cuarto» con el reloj ya corriendo: la app debe seguir al reloj (Pacers @ Nuggets, 27 dic 2026).
"use strict";
const fs = require("fs"), path = require("path"), A = require("assert"), s = fs.readFileSync(path.join(__dirname, "..", "js", "vivo.js"), "utf8");
const i = s.indexOf("function vvClock"), f = s.slice(i, s.indexOf("\n}\n", i) + 3);
const clkMin = (t) => { t = String(t); if (t.includes(":")) { const [a, b] = t.split(":"); return +a + b / 60; } return (+t || 0) / 60; };
const v = new Function("clkMin", "clkTxt", "esc", f + "; return vvClock;")(clkMin, String, String);
const c = (n, p, t, h = 90, a = 88) => v({ state: "in", tname: n, clk: { p, c: t, h, a } });
let x = c("STATUS_END_PERIOD", 3, "4:59"); A(!x.brk && x.p === 3 && x.seg === 720 + 299 && /3er cuarto · 4:59/.test(x.txt));
x = c("STATUS_HALFTIME", 3, "11:20"); A(!x.brk && x.p === 3 && !x.half);
x = c("STATUS_END_PERIOD", 3, "0.0"); A(x.brk && x.p === 3 && x.seg === 720);
x = c("STATUS_END_PERIOD", 4, "12:00"); A(x.brk && x.p === 3 && x.seg === 720);
x = c("STATUS_HALFTIME", 2, "0.0"); A(x.brk && x.half && x.seg === 1440);
x = c("STATUS_HALFTIME", 3, "12:00"); A(x.brk && x.half && x.seg === 1440);
x = c("STATUS_IN_PROGRESS", 3, "5:39"); A(!x.brk && x.seg === 720 + 339);
// Prórroga: si termina empatado faltan 5 minutos completos; si no, ya no falta nada
for (const [p, t] of [[4, "0.0"], [5, "5:00"]]) { x = c("STATUS_END_PERIOD", p, t, 112, 112); A(x.brk && x.ot && x.p === 5 && x.seg === 300 && x.txt === "Empate · viene tiempo extra", JSON.stringify(x)); }
x = c("STATUS_END_PERIOD", 4, "0.0", 112, 110); A(x.brk && !x.ot && x.seg === 0 && x.txt === "Fin del tiempo");
x = c("STATUS_IN_PROGRESS", 5, "2:10", 116, 117); A(!x.brk && x.ot && x.seg === 130 && /^Tiempo extra/.test(x.txt));
x = c("STATUS_END_PERIOD", 5, "0.0", 121, 121); A(x.p === 6 && x.seg === 300 && x.txt === "Empate · viene el 2º tiempo extra");
x = c("STATUS_END_PERIOD", 5, "0.0", 123, 121); A(x.seg === 0 && x.txt === "Fin del tiempo");
x = c("STATUS_IN_PROGRESS", 6, "1:05", 124, 127); A(/^2º tiempo extra/.test(x.txt) && x.seg === 65);
const N = require("../core.js").nbaLive, o = N.calc({ seg: 300, sh: 112, sa: 112, L: 228, S: 0, ot: true });
A(Math.abs(o.T - 245.6) < 0.5 && Math.abs(N.gana(o) - 0.5) < 0.01 && N.mas(o, 224.5) > 0.98); const z = N.calc({ seg: 0, sh: 121, sa: 118, L: 228, S: 0, ot: true }); A(z.T === 239 && N.gana(z) > 0.99);
console.log("reloj pegado: OK");
