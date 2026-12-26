// Ejecuta el cálculo de props de js/nfl.js en GitHub con Node, para guardar EXACTAMENTE lo que la app muestra.
// Uso: node scripts/nfl/props_run.js <nfl.json> <entrada.json>
// entrada: {"antes": [ids], "vivo": {gid: {"sh", "sa", "ps": {pid: {PY, PC, ...}}, "lin": [[pid, k, línea], ...]}}}
// salida:  {"antes": {gid: [[pid, k, línea, "o"/"u", prob], ...]}, "vivo": {gid: [[pid, k, línea, "o"/"u", prob, llevaba], ...]}}
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const nada = () => null;
const ctx = { window: {}, document: { querySelector: nada, getElementById: nada, querySelectorAll: () => [], addEventListener: nada }, localStorage: { getItem: nada, setItem: nada }, console, Date, Math, JSON, setInterval: nada, setTimeout: nada };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "js", "nfl.js"), "utf8"), ctx);
const [f, g] = process.argv.slice(2);
process.stdout.write(JSON.stringify(ctx.window.PRNFL._props(JSON.parse(fs.readFileSync(f, "utf8")), JSON.parse(fs.readFileSync(g, "utf8")))));
