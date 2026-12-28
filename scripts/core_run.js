// Ejecuta el núcleo de la app (core.js) en GitHub con Node, para guardar EXACTAMENTE lo que la app muestra.
// Uso: node scripts/core_run.js <predict|value|props|propslive> <nba.json> <live.json> [id del partido] [ahora ISO]
"use strict";
const fs = require("fs");
const path = require("path");
const PNCore = require(path.join(__dirname, "..", "core.js"));

const [cmd, nbaPath, livePath, gidArg, nowArg] = process.argv.slice(2);
const D = JSON.parse(fs.readFileSync(nbaPath, "utf8"));
let LV = {};
try { LV = JSON.parse(fs.readFileSync(livePath, "utf8")); } catch (e) { /* sin titulares todavía */ }
D.hist = {};
PNCore.mergeLive(D, LV);
const { byTeam } = PNCore.prepare(D);
D.today = (D.today || []).filter((g) => D.teams[g.home] && D.teams[g.away]);
const C = PNCore.create({ D: () => D, byTeam: () => byTeam, injOf: (pid) => (D.injById && D.injById.get(pid)) || null });
const now = nowArg ? Date.parse(nowArg) : Date.now();
const r = (x, n = 2) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);

function predict(g) {
  const P = C.gamePredict(g.home, g.away);
  if (!P) return null;
  const B = C.gameBlend(P, g, 10, g.lines);            // mismo "Últimos 10" que ve la app por defecto
  const Q = C.quarters(P, g, { T: B.T, M: B.M, casino: !!B.mixed });
  const inj = (m) => m.list.map((x) => ({ id: x.p.id, n: x.p.n, lvl: x.lvl, v: r(x.ppg, 1) }));
  return {
    ph: r(B.h), pa: r(B.a), pHome: r(C.Phi(B.M / B.sdM), 4), sdM: r(B.sdM), sdT: r(B.sdT),
    q: [Q.qA, Q.qH],                                     // [visitante, local]: fórmula de antes (se sigue midiendo)
    q2: [Q.nw.qA, Q.nw.qH],                              // fórmula nueva por cuartos (la que se ve en la app desde el 22 dic)
    stats: { ph: r(P.ph), pa: r(P.pa), pHome: r(P.pHome, 4), sdM: r(P.sdM), sdT: r(P.sdT) },
    mkt: B.CC ? { T: r(B.CC.Tc), M: r(B.CC.Mc), kalshi: !!B.CC.kalshi } : null,
    ctx: { injHome: inj(P.mh), injAway: inj(P.ma), b2bHome: P.b2bH, b2bAway: P.b2bA },
    v: PNCore.MODEL_VERSION,
  };
}

// Props de un partido: el lado que marca la pestaña Props con la línea principal de DraftKings
function props(g) {
  const rows = [];
  [[g.home, g.away, true], [g.away, g.home, false]].forEach(([t, opp, home]) => C.teamPlayers(t).forEach((p) => {
    PNCore.STATS.filter((s) => s.k !== "SB").forEach((sd) => {
      const b = D.odds && D.odds[String(p.id)] && D.odds[String(p.id)][sd.k];
      if (!b || !b.main || b.main[0] == null) return;
      const [line, oO, oU] = b.main, m = C.model(p, sd, opp, home, line);
      if (!m || m.pOver == null || !isFinite(m.pOver)) return;
      const ov = m.pOver >= 0.5;
      rows.push({ pid: p.id, k: sd.k, line, side: ov ? "o" : "u", p: r(ov ? m.pOver : 1 - m.pOver, 3), odds: (ov ? oO : oU) || null });
    });
  }));
  return rows;
}

// Props EN VIVO al medio tiempo: el mismo cálculo de la tarjeta "En vivo" (propLive), con la línea de antes del partido.
// LV._box = {ps: {pid: [MIN, PTS, REB, AST, 3PT, STL, BLK, PF]}, h, a} · LV._lin = [[pid, k, línea], ...]
function propsLive(g) {
  const bx = LV._box || {}, rows = [], casa = [];
  const kOk = D.kalshiLiveUpdated && Math.abs(now - Date.parse(D.kalshiLiveUpdated)) < 180000;
  const kp = (kOk && D.kalshiLive && D.kalshiLive[g.id] && D.kalshiLive[g.id].props) || {};
  const byPid = new Map(); [g.home, g.away].forEach((t) => (byTeam.get(t) || []).forEach((p) => byPid.set(p.id, p)));
  (LV._lin || []).forEach(([pid, k, line]) => {
    const p = byPid.get(+pid), v = (bx.ps || {})[String(pid)], sd = PNCore.STATS.find((s) => s.k === k);
    if (!p || !v || !(v[0] > 0) || !sd) return;
    const home = p.t === g.home, m = C.model(p, sd, home ? g.away : g.home, home, line);
    const kl = kp[String(pid)] && kp[String(pid)][k] ? kp[String(pid)][k].slice().sort((a, b) => a[0] - b[0]) : null;
    const x = PNCore.propLive({ p, sd, line, proj0: m.proj, ps: [0, "", 0, ...v], done: false, E: 24, Ttot: 48, P0: 2, ck: { p: 2, c: "0:00", h: bx.h, a: bx.a }, brk: true, oc: null, kl });
    // Contra la línea de Kalshi de ese momento (la más pareja, la que de verdad se puede jugar)
    const kv = (kl || []).filter((q) => q[0] > x.cur && q[1] > 0.2 && q[1] < 0.8).sort((a, b) => Math.abs(a[1] - 0.5) - Math.abs(b[1] - 0.5))[0];
    if (LV._casa && kv) { const q = x.over(kv[0]), pa = 0.2 * q + 0.8 * kv[1], o = q >= kv[1]; if (isFinite(q)) casa.push([p.id, k, kv[0], o ? "o" : "u", r(o ? pa : 1 - pa, 3), r(o ? kv[1] : 1 - kv[1], 3), x.cur]); }
    if (x.cur > line || !isFinite(x.pAll)) return;                       // ya se decidió antes del descanso: no cuenta
    const ov = x.pAll >= 0.5;
    rows.push([p.id, k, line, ov ? "o" : "u", r(ov ? x.pAll : 1 - x.pAll, 3), x.pK == null ? null : r(ov ? x.pK : 1 - x.pK, 3), x.cur]);
  });
  return LV._casa ? { v: rows, w: casa } : rows;
}

// Lo que dice la pestaña En vivo en un momento del partido (LV._e = {k: cuarto que terminó, h, a, half: datos del medio tiempo o null, K: líneas de Kalshi})
function enVivo(g) {
  const E = LV._e || {}, L = g.lines || {}, N = PNCore.nbaLive; if (L.total == null || L.spreadHome == null) return [];
  const S = -L.spreadHome, K = N.kalshi(E.K, g.home, g.away), hf = E.half && E.half.teams;
  if (E.k === 2 && hf && hf[g.home] && hf[g.away]) {
    const v = N.medio(hf[g.home], hf[g.away], +L.total, S, K && K.mainT ? K.mainT.x : null, K && K.mainS ? K.mainS.x : null);
    return N.picks(v, C.Phi(v.M / v.sdM), K, +L.total, S, g.home, g.away);
  }
  const { v, pH } = N.mezcla({ seg: (4 - E.k) * 720, ot: false, sh: E.h, sa: E.a, L: +L.total, S, K });
  return N.picks(v, pH, K, +L.total, S, g.home, g.away);
}

let out = {};
if (cmd === "props") {
  const g = D.today.find((x) => x.id === gidArg);
  out = g ? props(g) : [];
} else if (cmd === "propslive") {
  const g = D.today.find((x) => x.id === gidArg);
  out = g ? propsLive(g) : [];
} else if (cmd === "envivo") {
  const g = D.today.find((x) => x.id === gidArg);
  out = g ? enVivo(g) : [];
} else if (cmd === "predict") {
  D.today.forEach((g) => { if (g.id && g.utc && Date.parse(g.utc) > now) { const p = predict(g); if (p) out[g.id] = p; } });
} else if (cmd === "value") {
  const g = D.today.find((x) => x.id === gidArg);
  const pick = (rg) => (x) => Object.assign({
    pid: x.p.id, n: x.p.n, t: x.p.t, opp: x.opp, k: x.sd.k, line: x.line, side: x.side === "over" ? "o" : "u",
    odds: r(x.odd, 3), p: r(x.pr, 3), edge: r(x.edge, 3), mv: PNCore.MODEL_VERSION,
  }, rg ? { rg } : {});
  out = g ? C.valueCandidates([g], ["PTS", "REB", "AST"], null).map(pick(null))
    .concat(C.valueCandidates([g], ["PTS", "REB", "AST"], null, "baja").map(pick("baja"))) : [];
} else {
  console.error("comando desconocido: " + cmd);
  process.exit(2);
}
process.stdout.write(JSON.stringify(out));
