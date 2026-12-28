// ESPN deja a veces «fin de cuarto» con el reloj ya corriendo: la app debe seguir al reloj (Pacers @ Nuggets, 27 dic 2026).
"use strict";
const fs = require("fs"), path = require("path"), A = require("assert"), s = fs.readFileSync(path.join(__dirname, "..", "js", "vivo.js"), "utf8");
const i = s.indexOf("function vvClock"), f = s.slice(i, s.indexOf("\n}\n", i) + 3);
const clkMin = (t) => { t = String(t); if (t.includes(":")) { const [a, b] = t.split(":"); return +a + b / 60; } return (+t || 0) / 60; };
const v = new Function("clkMin", "clkTxt", "esc", f + "; return vvClock;")(clkMin, String, String);
const c = (n, p, t) => v({ state: "in", tname: n, clk: { p, c: t } });
let x = c("STATUS_END_PERIOD", 3, "4:59"); A(!x.brk && x.p === 3 && x.seg === 720 + 299 && /3er cuarto · 4:59/.test(x.txt));
x = c("STATUS_HALFTIME", 3, "11:20"); A(!x.brk && x.p === 3 && !x.half);
x = c("STATUS_END_PERIOD", 3, "0.0"); A(x.brk && x.p === 3 && x.seg === 720);
x = c("STATUS_END_PERIOD", 4, "12:00"); A(x.brk && x.p === 3 && x.seg === 720);
x = c("STATUS_HALFTIME", 2, "0.0"); A(x.brk && x.half && x.seg === 1440);
x = c("STATUS_HALFTIME", 3, "12:00"); A(x.brk && x.half && x.seg === 1440);
x = c("STATUS_IN_PROGRESS", 3, "5:39"); A(!x.brk && x.seg === 720 + 339);
console.log("reloj pegado: OK");
