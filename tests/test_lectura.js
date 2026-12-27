// Lectura del movimiento de líneas: lado del dinero, fuerza y a qué equipo le cambiaron los puntos
const L = require("../js/lectura.js"), ok = require("assert"), t = (h) => new Date(Date.now() - h * 36e5).toISOString();
let r = L.leer({ lg: "nfl", filas: [["open", 45.5, 1.5, 2.05, 1.8], [t(5), 40.5, 3, 2.45, 1.58, 1.86, 1.97, 1.98, 1.85]] });      // Buccaneers @ Falcons, semana 16
ok(r.tot.lado === "u" && r.hcp.lado === "a" && r.gan.lado === "a" && r.f[2] === 3); ok.deepStrictEqual([r.eq.h, r.eq.a], [[22, 18.75], [23.5, 21.75]]); ok(r.hcp.llega === 3);
r = L.leer({ lg: "nfl", filas: [["open", 47.5, -1.5], [t(3), 47.5, -3.5]] }); ok(r.hcp.lado === "h" && r.hcp.cruza[0] === 3);
ok(r.hcp.p > L.leer({ lg: "nfl", filas: [["open", 47.5, -10.5], [t(3), 47.5, -12.5]] }).hcp.p);            // cruzar el 3 pesa más
r = L.leer({ lg: "nba", filas: [["open", 220.5, -5], [t(3), 220.5, -5]] }); ok(r.f[2] === 0 && !r.tot.lado && !r.hcp.lado);
r = L.leer({ lg: "nba", filas: [["open", 220.5, -5], [t(9), 224.5, -5], [t(3), 221, -5]] }); ok(r.tot.regreso === 224.5);
ok(L.leer({ lg: "nba", filas: [] }) === null && L.html({ lg: "nba", filas: [] }) === "");
const h = L.html({ lg: "nfl", filas: [["open", 45.5, 1.5], [t(5), 40.5, 3]], home: "Falcons", away: "Buccaneers", fueraH: ["Bijan Robinson"], fueraA: [], pT: 0.48, pH: 0.53, pre: true });
ok(/3.3 puntos menos/.test(h) && /Falcons sin Bijan Robinson/.test(h) && /Menos de 40.5<\/b> \(52%\) y <b>Falcons \+3<\/b> \(53%, contra el dinero\)/.test(h) && !/undefined|NaN/.test(h), h);
// Jugador: línea y cuota dan un solo sentido, nunca dos
const S = L.sentido, J = (sec, pOver) => L.jugador({ sec, vals: [20, 25, 18, 30, 22], pOver }).html;
ok(S([[0, 18.5, 1.87, 1.87], [1, 19.5, 1.87, 1.87]]).lado === "o" && S([[0, 18.5, 1.87, 1.87], [1, 18.5, 2, 1.76]]).lado === "u" && S([[0, 18.5, 1.87, 1.87], [1, 18.5, 1.88, 1.86]]).lado === null);
ok(S([[0, 18.5, 1.8, 1.95], [1, 19, 1.98, 1.78]]).lado !== "o"); ok(S([["open", 45.5], [1, 47.5, 1.87, 1.87]]).lado === "o");
for (let i = 0; i < 400; i++) { const r = (a, b) => a + (i * 7919 % 97) / 97 * (b - a), h2 = J([[0, 20.5, r(1.7, 2.1), 1.87], [1, 20.5 + [-1, 0, 1][i % 3], 1.87, r(2.1, 1.7)]], 0.4 + (i % 21) / 100); ok(!/undefined|NaN/.test(h2)); const m = h2.match(/dinero va al <b>(Más|Menos)/g) || []; ok(m.length <= 1); }
console.log("✓ lectura del movimiento de líneas");
