/* Pick&Roll · NBA · Pestaña En vivo: ganador, hándicap, total y ganador de cada cuarto mientras se juega. Cálculo: core.js (nbaLive). */
"use strict";
const NL = PNCore.nbaLive;
const vvSg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + r1(Math.abs(v));
const vvCrest = (t, cls = "") => `<img class="nf-crest ${cls}" src="https://a.espncdn.com/i/teamlogos/nba/500/${LOGO[t] || String(t).toLowerCase()}.png" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const vvSum = '<span class="nf-crest" style="font-size:13px" aria-hidden="true">Σ</span>';
const vvChip = (r) => (r ? `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : r === "ko" ? "✕ Falló" : "Empate"}</span>` : "");
const vvRow = (ic, k, v, sub, p, res) => `<div class="nf-row">${ic}<div class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${res || ""}<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${Math.round(p * 100)}%</b><i><s style="width:${Math.round(p * 100)}%"></s></i></div></div>`;
// Cuota de Kalshi en vivo (1 entre su precio) de la misma línea que se muestra; sin línea en vivo no sale nada
const vvCuo = (p) => { const o = p > 0 ? 1 / p : 0; return o > 1 && o < 100 ? `<span class="nf-cuo"><small>Cuota</small><b>${o.toFixed(2)}</b></span>` : ""; };
// Estado del partido para esta pestaña: pre | in | post
function vvState(g) {
  const lb = liveBox[g.id] || {};
  if (g.done || lb.done || lb.state === "post") return "post";
  return lb.state === "in" && lb.clk && lb.clk.p > 0 ? "in" : "pre";
}
const vvLiveGames = () => (D.today || []).filter((g) => vvState(g) === "in");
// Al entrar: si el partido elegido no está en juego, pasa al primero que sí
function vvElige() {
  if (st.vvManual && st.game && !st.manual) return;
  const T = D.today || [], cur = st.game && T.find((g) => g.home === st.game.home && g.away === st.game.away);
  if (cur && !st.manual && vvState(cur) === "in") return;
  const g = vvLiveGames()[0] || T.find((x) => vvState(x) === "pre") || T[T.length - 1];
  if (g && g !== cur) setGame(g, false);
}
// Línea de antes del partido: total y ventaja esperada del local
function vvBase(g) {
  const h = D.hist && D.hist[g.id], L = (h && h.lines && h.lines.total != null ? h.lines : g.lines) || {}, p = h && h.pred ? shownPred(h) : null;
  const total = L.total != null ? +L.total : p ? p.ph + p.pa : null, sp = L.spreadHome != null ? +L.spreadHome : p ? p.pa - p.ph : null;
  return total == null || sp == null ? null : { L: total, S: -sp, casa: L.total != null };
}
// Líneas principales de Kalshi en juego (solo si tienen menos de 3 minutos)
function vvKalshi(g) {
  const K = D.kalshiLive && D.kalshiLive[g.id]; if (!K || !K.t || Date.now() - Date.parse(K.t) > 18e4) return null;
  return NL.kalshi(K, g.home, g.away);
}
// Reloj: cuarto, segundos por jugar del cuarto y del partido, y si están en descanso
function vvClock(lb) {
  const ck = lb.clk || {}; let nm = String(lb.tname || ""), p = ck.p || 1;
  const r = Math.max(0, Math.min(p > 4 ? 300 : 720, Math.round(clkMin(ck.c) * 60))), zero = !!ck.c && r <= 0;
  // ESPN a veces deja pegado «fin de cuarto» o «medio tiempo» con el reloj ya corriendo: manda el reloj (Pacers @ Nuggets, 27 dic 2026)
  if (/HALFTIME|END_PERIOD/.test(nm) && ck.c && r > 2 && r < (p > 4 ? 300 : 720)) nm = "";
  // En el descanso ESPN a veces ya pone el cuarto que sigue con el reloj lleno: el que terminó es el anterior
  if (/HALFTIME/.test(nm)) p = 2; else if (/END_PERIOD/.test(nm) && p > 1 && r >= (p > 4 ? 300 : 720)) p--;
  const brk = /HALFTIME|END_PERIOD/.test(nm) || (zero && lb.state === "in");
  // Terminó empatado: viene tiempo extra (5 minutos completos por jugarse). Si no hay empate, ya no falta nada
  if (brk && p >= 4) { const emp = ck.h != null && ck.h === ck.a, q = p - 3; return { p: emp ? p + 1 : p, r: 0, brk, half: false, seg: emp ? 300 : 0, ot: emp || p > 4, txt: emp ? `Empate · viene ${q > 1 ? `el ${q}º ` : ""}tiempo extra` : "Fin del tiempo" }; }
  return { p, r: brk ? 0 : r, brk, half: p === 2 && (brk || /HALFTIME/.test(nm)), seg: p > 4 ? r : (4 - p) * 720 + (brk ? 0 : r), ot: p > 4,
    txt: brk ? (p === 2 ? "Medio tiempo" : `Fin del ${p === 1 ? "1er" : "3er"} cuarto`) : `${p > 4 ? (p > 5 ? `${p - 4}º tiempo extra` : "Tiempo extra") : ["1er", "2º", "3er", "4º"][p - 1] + " cuarto"} · ${esc(clkTxt(ck.c))}` };
}
// El partido que estás viendo, directo de ESPN cada 2 s; la VPS (cada 5 s) trae los demás y es el respaldo
const vvSel = () => (st.game && (D && D.today || []).find((x) => x.home === st.game.home && x.away === st.game.away)) || null;
let vvR = null;
const vvRapido = () => vvR || (vvR = rapido({
  juego: () => { const g = ligaVista() === "nba" && st.tab === "live" && !st.vvRend ? vvSel() : null, t = g && Date.parse(g.utc); return g && vvState(g) !== "post" && t <= Date.now() && Date.now() - t < 4 * 36e5 ? g : null; },
  async pide(g) {
    const x = await espnEvento("basketball/nba", g.id); if (!x) return false;
    const ch = ponMarcador(g.id, { state: x.state, done: x.done, clk: { p: x.period, c: x.clock, h: x.sh, a: x.sa }, tname: x.tname, lq: x.lq }), lb = liveBox[g.id]; if (lb) { lb.lp = x.lp; lb.dT = Date.now(); }
    if (ch && st.tab === "live" && ligaVista() === "nba" && !escribiendo()) { const y = window.scrollY; renderVivo(); window.scrollTo(0, y); } return true;
  }
}));
const vvAct = () => (vvRapido().mal() && Date.now() - rapidoT < 2e4 ? "act. cada 5 s" : vvRapido().txt());
const vvReloj = (lb, ck) => minSeg(relojCorre(lb, ck.p, ck.r, ck.r < 60 || (ck.p >= 4 && ck.r < 120)));
function vvPinta() { const g = !document.hidden && ligaVista() === "nba" && st.tab === "live" && vvSel(), lb = g && liveBox[g.id]; if (!lb || !lb.clk) return; const ck = vvClock(lb); if (!ck.brk) ponTxt("vvCk", vvReloj(lb, ck)); ponTxt("vvAct", vvAct()); }
// Cálculo del partido en juego (core.js: 30% nuestra fórmula, 70% Kalshi en vivo)
const vv99 = (p) => Math.max(0.01, Math.min(0.99, p));      // con el partido en juego nada está decidido: tope de 99%
function vvCalc(g) {
  const lb = liveBox[g.id], B = vvBase(g), ck = vvClock(lb); if (!B) return null;
  const K = vvKalshi(g), { v, pH } = NL.mezcla({ seg: ck.seg, ot: ck.ot, sh: lb.clk.h || 0, sa: lb.clk.a || 0, L: B.L, S: B.S, K });
  return { v, pH: vv99(pH), K, B, ck, sh: lb.clk.h || 0, sa: lb.clk.a || 0 };
}
// Ganador de cada cuarto. "dicho": lo que se dijo al empezar cada cuarto (se recalcula igual con el marcador de ese momento)
function vvCuartos(g, B, ck, fin) {
  const lb = liveBox[g.id] || {}, q = lb.lq || {}, h = q.h || [], a = q.a || [], out = [];
  let m = 0;
  for (let k = 1; k <= 4; k++) {
    const jugado = fin || ck.p > k || (ck.p === k && ck.brk), hay = h[k - 1] != null && a[k - 1] != null;
    if (jugado) { const x = NL.cuarto(k, 720, 0, 0, m, B.L, B.S), sH = x.h >= x.a, dif = hay ? h[k - 1] - a[k - 1] : null;
      out.push({ k, est: "fin", x, sH, p: sH ? x.h : x.a, real: hay ? [a[k - 1], h[k - 1]] : null, res: !hay ? null : dif === 0 ? "push" : (dif > 0) === sH ? "ok" : "ko" }); if (hay) m += dif; continue; }
    const mAct = (lb.clk.h || 0) - (lb.clk.a || 0), vivo = ck.p === k;
    let x;
    if (vivo) { const pH = hay ? h[k - 1] : 0, pA = hay ? a[k - 1] : 0; x = NL.cuarto(k, ck.r, pH, pA, mAct, B.L, B.S); x.ya = [pA, pH]; }
    else x = ck.brk && ck.p === k - 1 ? NL.cuarto(k, 720, 0, 0, mAct, B.L, B.S) : NL.futuro(ck.p, k, mAct, B.L, B.S);
    const sH = x.h >= x.a; out.push({ k, est: vivo ? "vivo" : "prox", x, sH, p: sH ? x.h : x.a });
  }
  return out;
}
const VV_ORD = ["", "1er", "2º", "3er", "4º"];
// Dos colores de equipo que se distingan entre sí y del fondo
function vvCols(g) {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), d = (x, y) => Math.hypot(...rgb(x).map((v, i) => v - rgb(y)[i])), a = tcol(g.away); let h = tcol(g.home);
  if (d(a, h) < 110) h = d(a, "#1D6FD8") >= 110 ? "#1D6FD8" : "#E8621D"; return [a, h];
}
function vvQCard(g, Q, ck) {
  const c = Q.find((x) => x.est === "vivo") || Q.find((x) => x.est === "prox"); if (!c || ck.ot) return "";
  const col = vvCols(g), x = c.x, bar = (t, p, cc) => `<div class="nf-drvr"><div><span>${esc(teamName(t))}</span><b class="pp">${Math.round(p * 100)}%</b></div><i><s style="width:${Math.round(p * 100)}%;background:${cc}"></s></i></div>`;
  const ya = x.ya && x.ya[0] + x.ya[1] > 0 ? (x.ya[0] === x.ya[1] ? `Van empatados ${x.ya[0]}–${x.ya[1]}` : `Va ${esc(teamName(x.ya[0] > x.ya[1] ? g.away : g.home))} ${Math.max(...x.ya)}–${Math.min(...x.ya)}`) + ` · faltan ${esc(clkTxt((liveBox[g.id].clk || {}).c))}` : c.est === "vivo" ? "Apenas empieza" : "Empieza después del descanso";
  const tile = (t) => { const n = t.sH ? g.home : g.away, p = `${n} ${Math.round(t.p * 100)}%`;
    return `<div class="${t === c ? "nffin" : ""}">Q${t.k}<b>${p}</b>${t.est === "fin" ? (t.real ? `<i class="${t.res === "ko" ? "ko" : t.res === "ok" ? "ok" : ""}">${t.res === "ok" ? "✓" : t.res === "ko" ? "✕" : "="} ${t.real[0]}–${t.real[1]}</i>` : "") : t.est === "vivo" ? '<i class="vvon">en juego</i>' : `<small>${t.x.pa}–${t.x.ph}</small>`}</div>`; };
  return `<section class="nf-card"><div class="nf-drvh" style="display:block;text-align:center"><b style="font-size:15.5px">¿Quién gana el ${VV_ORD[c.k]} cuarto?</b><small>${ya}</small></div>
    <div class="nf-drv" style="margin-top:0">${bar(g.away, x.a, col[0])}${bar(g.home, x.h, col[1])}
    <div class="nf-note">Empate ${Math.round(x.e * 100)}% · marcador probable <b style="color:var(--txt);white-space:nowrap">${x.pa}–${x.ph} = ${x.pa + x.ph}</b></div></div>
    <div class="nf-qs four">${Q.map(tile).join("")}</div></section>`;
}
// Al terminar: lo que dijo la IA antes del partido, calificado
function vvAntes(g, sh, sa) {
  const h = D.hist && D.hist[g.id]; if (!h || !h.pred) return "";
  const p = shownPred(h), L = h.lines || {}, M = sh - sa, T = sh + sa, rs = [], rows = [];
  const add = (ic, k, v, pr, res) => { rs.push(res); rows.push(vvRow(ic, k, v, "", pr, vvChip(res))); };
  const f = p.pHome >= 0.5; add(vvCrest(f ? h.home : h.away), "Ganador (ML)", `${esc(teamName(f ? h.home : h.away))} gana`, f ? p.pHome : 1 - p.pHome, (M > 0) === f ? "ok" : "ko");
  if (L.spreadHome != null) { const S = +L.spreadHome, q = 1 - Phi((-S - (p.ph - p.pa)) / p.sdM), s = q >= 0.5; add(vvCrest(s ? h.home : h.away), "Hándicap", `${esc(teamName(s ? h.home : h.away))} ${vvSg(s ? S : -S)}`, s ? q : 1 - q, M + S === 0 ? "push" : (M + S > 0) === s ? "ok" : "ko"); }
  if (L.total != null) { const q = 1 - Phi((+L.total - p.ph - p.pa) / p.sdT), o = q >= 0.5; add(vvSum, "Total", `${o ? "Más" : "Menos"} de ${r1(+L.total)}`, o ? q : 1 - q, T === +L.total ? "push" : (T > +L.total) === o ? "ok" : "ko"); }
  const n = rs.filter((x) => x !== "push").length;
  return `<section class="nf-card"><div class="nf-h"><b>¿Se cumplió el análisis de antes?</b><small>${rs.filter((x) => x === "ok").length} de ${n}</small></div>${rows.join("")}</section>`;
}
function vvHalf(g) {
  const hf = D.half && D.half[g.id], B = vvBase(g); if (!hf || !B) return "";
  let P = null; try { P = C.gamePredict(g.home, g.away); } catch (e) { /* sin datos de equipo */ }
  const o = { g, P: { home: g.home, away: g.away, poss: (P && P.poss) || 98 }, QP: { T: B.L, M: B.S }, QM: null, GL: g.lines, H: teamName(g.home), A: teamName(g.away), hf, K0: D.kalshi && D.kalshi[g.id] };
  const html = halfCardHTML(o); g.vvMT = o.calc || null; return html;
}
// Puntos de cada equipo: lo que lleva, lo que esperamos al final y el % para la línea de tu casa (− / + la cambian)
function vvEquipos(g, v, sh, sa, ex) {
  st.vvEq = st.vvEq || {}; const my = st.vvEq[g.id] = st.vvEq[g.id] || {}, B = vvBase(g), col = vvCols(g), K = vvKalshi(g);
  const fila = (t, h, ya) => {
    const e = Math.max(ya, NL.equipo(v, h)), kl = K && K.mainE[t], base = v.eq ? v.eq[t] : kl ? kl.x : B ? Math.floor((B.L + (h ? B.S : -B.S)) / 2) + 0.5 : Math.floor(e) + 0.5, L = my[t] != null ? my[t] : base, kp = K && (K.eq[t] || []).find((r) => Math.abs(r.x - L) < 0.01);
    const org = my[t] != null && my[t] !== base ? `tu línea · <button class="vvre" data-eqr="${t}">usar ${kl ? "Kalshi" : "la de antes"} ${r1(base)}</button>` : kl ? "línea de Kalshi en vivo" : "línea de antes del partido";
    const q = ya > L ? 1 : Math.min(0.99, Math.max(0.01, NL.equipoMas(v, h, L))), mas = q >= 0.5, p = mas ? q : 1 - q, falta = Math.max(0, Math.floor(L) + 1 - ya);
    let esp = ex ? (h ? ex.h : ex.a) : Math.round(e); if (mas && esp <= L) esp = Math.floor(L) + 1; else if (!mas && esp >= L) esp = Math.max(ya, Math.ceil(L) - 1);
    return `<div class="vveq"><div class="vveh">${vvCrest(t)}<div class="grow"><b>${esc(teamName(t))}</b><small>lleva ${ya} · ${falta ? `le faltan ${falta} para el Más` : "ya pasó la línea"}</small></div><div class="vvee"><small>Esperamos</small><b>${esp}</b></div></div>
      <div class="vvel"><div class="vvst"><button data-eq="${t}" data-d="-1" aria-label="Bajar la línea de ${esc(teamName(t))}">−</button><b>${r1(L)}</b><button data-eq="${t}" data-d="1" aria-label="Subir la línea de ${esc(teamName(t))}">+</button></div><span class="grow">${ya > L ? "✓ Ya se dio" : mas ? "Más" : "Menos"}${kp && ya <= L ? `<small>Kalshi ${Math.round((mas ? kp.p : 1 - kp.p) * 100)}%</small>` : ""}</span>${kp && ya <= L ? vvCuo(mas ? kp.p : 1 - kp.p) : ""}<b class="vvep${p < 0.55 ? " mid" : ""}">${Math.round(p * 100)}%</b></div>
      <small class="vvor">${org}</small>
      <i class="vveb"><s style="width:${Math.min(100, ya / Math.max(e, L) * 100).toFixed(1)}%;background:${col[h ? 1 : 0]}"></s></i></div>`;
  };
  return `<section class="nf-card"><div class="nf-h"><b>Puntos por equipo</b><small>− / + para tu casa</small></div>${fila(g.away, false, sa)}${fila(g.home, true, sh)}</section>`;
}
function vvValor(g, c) {
  if (!c.K) return ""; let b = null;
  // Mismas reglas que en el medio tiempo: cuota de 1.7 a 2.2, ventaja de 3 a 12 puntos y línea con movimiento en Kalshi
  // Solo del mismo lado que el análisis de arriba (nunca "Más" arriba y "Menos" aquí)
  const B = vvBase(g) || {}, xS = c.K.mainS ? c.K.mainS.x : B.S, xT = c.K.mainT ? c.K.mainT.x : B.L, casa = xS == null || NL.por(c.v, xS) >= 0.5, mas = xT == null || NL.mas(c.v, xT) >= 0.5;
  const add = (t, txt, p, kp, v) => { const o = 1 / kp; if ((t ? (t === g.home) !== casa : txt.startsWith("Más") !== mas) || (v != null && v < 2000) || o < 1.7 || o > 2.2 || p - kp < 0.03 || p - kp > 0.12) return; if (!b || p - kp > b.p - b.kp) b = { t, txt, p, kp, o }; };
  c.K.sp.forEach((r) => { const q = NL.por(c.v, r.x); add(g.home, `${teamName(g.home)} ${vvSg(-r.x)}`, q, r.p, r.v); add(g.away, `${teamName(g.away)} ${vvSg(r.x)}`, 1 - q, 1 - r.p, r.v); });
  c.K.tot.forEach((r) => { const q = NL.mas(c.v, r.x); add(null, `Más de ${r1(r.x)}`, q, r.p, r.v); add(null, `Menos de ${r1(r.x)}`, 1 - q, 1 - r.p, r.v); });
  return b ? `<section class="nf-val">${b.t ? vvCrest(b.t) : vvSum}<div style="flex-grow:1"><div class="t">★ VALOR EN VIVO</div><b class="v">${esc(b.txt)}</b></div><div class="o"><b>${b.o.toFixed(2)}</b><div>IA ${Math.round(b.p * 100)}% · Kalshi ${Math.round(b.kp * 100)}%</div></div></section>` : "";
}
function vivoHTML(g) {
  const s = vvState(g), A = teamName(g.away), H = teamName(g.home);
  if (s === "pre") {
    const n = vvLiveGames().length, t = Date.parse(g.utc), ya = isFinite(t) && t <= Date.now();
    return `<div class="nf-empty">${n ? `Hay ${n} partido${n > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${esc(A)} @ ${esc(H)}</b> ${ya ? "está por comenzar." : `empieza ${esc(new Date(g.utc).toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(/\./g, ""))}.`}<br>El análisis en vivo aparece al empezar.<br><button class="nf-more" id="vvIr" style="margin-top:12px">Ver el análisis de antes ›</button></div>`;
  }
  const lb = liveBox[g.id] || {}, ck = vvClock(Object.assign({}, lb, { clk: lb.clk || {} })), fin = s === "post", res = D.hist && D.hist[g.id] && D.hist[g.id].res;
  const sh = lb.clk && lb.clk.h != null ? lb.clk.h : res ? res.hs : 0, sa = lb.clk && lb.clk.a != null ? lb.clk.a : res ? res.as : 0;
  if (!lb.lq && res && res.q) lb.lq = { a: res.q[0], h: res.q[1] };
  const c = fin || !lb.clk ? null : vvCalc(g), col = vvCols(g), viejo = Date.now() - (lb.t || 0) > 9e4;
  const board = `<section class="nf-live"><div class="nfst">${fin ? '<em style="background:#2B313B">FINAL</em>' : ck.brk ? '<em style="background:#D97706">⏸ DESCANSO</em>' : "<em>EN VIVO</em>"}<span>${fin ? esc(new Date(g.utc).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(/ de /g, " ").replace(",", "")) : ck.brk ? ck.txt : `${ck.txt.replace(/ · [^·]*$/, "")} · <span id="vvCk">${vvReloj(lb, ck)}</span>`}</span><span style="flex-grow:1"></span><span>${fin ? "" : viejo ? "⟳ actualizando…" : `<span id="vvAct">${vvAct()}</span>`}</span></div>
    <div class="nfsc"><div class="nftm">${vvCrest(g.away, "l")}<span>${esc(A)}</span></div><div class="nfbig">${sa}<span>–</span>${sh}</div><div class="nftm">${vvCrest(g.home, "l")}<span>${esc(H)}</span></div></div>
    ${c ? `<div class="nfwp"><div><span>Probabilidad de ganar</span><b>${esc(g.away)} ${100 - Math.round(c.pH * 100)}% · ${esc(g.home)} ${Math.round(c.pH * 100)}%</b></div><i style="background:${col[1]}"><s style="width:${100 - Math.round(c.pH * 100)}%;background:${col[0]}"></s></i></div>` : ""}</section>`;
  const B = vvBase(g), props = `<button class="nf-more" id="vvProps">Ver props ${fin ? "" : "en vivo "}de este partido ›</button>`;
  if (fin) {
    let q = "";
    if (B && lb.lq) { const Q = vvCuartos(g, B, ck, true).filter((x) => x.real), n = Q.filter((x) => x.res !== "push");
      q = Q.length ? `<section class="nf-card"><div class="nf-h"><b>Ganador de cada cuarto</b><small>${n.filter((x) => x.res === "ok").length} de ${n.length}</small></div><div class="nf-drv" style="margin-top:0">${Q.map((x) => `<div class="nf-drvr"><div><span><small>Q${x.k}</small> &nbsp;${esc(teamName(x.sH ? g.home : g.away))}</span><i class="vvq ${x.res}">${x.res === "ok" ? "✓" : x.res === "ko" ? "✕" : "="} ${x.real[0]}–${x.real[1]}</i><b class="pp" style="font-size:17px">${Math.round(x.p * 100)}%</b></div><i><s style="width:${Math.round(x.p * 100)}%;background:${col[x.sH ? 1 : 0]}"></s></i></div>`).join("")}</div><div class="nf-note">El % es el que se dio al empezar cada cuarto. Primero va el marcador de ${esc(A)}.</div></section>` : ""; }
    return board + vvAntes(g, sh, sa) + q + vvHalf(g) + props;
  }
  if (!c) return board + `<div class="nf-empty">Este partido no tiene línea guardada; el análisis en vivo necesita la de antes del partido.</div>` + props;
  const Q = vvCuartos(g, B, ck, false), qc = vvQCard(g, Q, ck), hd = ck.half ? vvHalf(g) : "";
  if (hd) return board + vvEquipos(g, g.vvMT || c.v, sh, sa, g.vvMT && g.vvMT.ex) + hd + qc + props;                                   // en el descanso manda el análisis de medio tiempo (tiros, triples y ritmo)
  const K = c.K, f = c.pH >= 0.5, P = (x) => Math.round(x * 100);
  // Marcador esperado: nunca contradice al ganador, el hándicap, el total ni los puntos por equipo que se marcan abajo
  const xS = K && K.mainS ? K.mainS.x : B.S, xT = K && K.mainT ? K.mainT.x : B.L, me = (t, h) => { const k = K && K.mainE[t]; return k ? [k.x, NL.equipoMas(c.v, h, k.x) >= 0.5] : null; };
  const ex = NL.esperado({ T: c.v.T, M: c.v.M, sa, sh, hw: f, xS, s: NL.por(c.v, xS) >= 0.5, xT, o: NL.mas(c.v, xT) >= 0.5, eA: me(g.away, false), eH: me(g.home, true) }), fa = ex.a, fh = ex.h;
  let rows = vvRow(vvCrest(f ? g.home : g.away), "Ganador (ML)", `${esc(f ? H : A)} gana`, K && K.win != null ? `Kalshi ${P(f ? K.win : 1 - K.win)}%` : "", f ? c.pH : 1 - c.pH, K && K.win != null ? vvCuo(f ? K.win : 1 - K.win) : "");
  { const x = K && K.mainS ? K.mainS.x : B.S, q = vv99(NL.por(c.v, x)), h = q >= 0.5; rows += vvRow(vvCrest(h ? g.home : g.away), `Hándicap · ${K && K.mainS ? "Kalshi" : "línea de antes"}`, `${esc(h ? H : A)} ${vvSg(h ? -x : x)}`, K && K.mainS ? `Kalshi ${P(h ? K.mainS.p : 1 - K.mainS.p)}%` : "", h ? q : 1 - q, K && K.mainS ? vvCuo(h ? K.mainS.p : 1 - K.mainS.p) : ""); }
  { const x = K && K.mainT ? K.mainT.x : B.L, q = sh + sa > x ? 1 : vv99(NL.mas(c.v, x)), o = q >= 0.5; rows += vvRow(vvSum, `Total · ${K && K.mainT ? "Kalshi" : "línea de antes"}`, `${o ? "Más" : "Menos"} de ${r1(x)}`, `Esperamos ${fa + fh}${K && K.mainT ? `<br>Kalshi ${P(o ? K.mainT.p : 1 - K.mainT.p)}%` : ""}`, o ? q : 1 - q, K && K.mainT && sh + sa <= x ? vvCuo(o ? K.mainT.p : 1 - K.mainT.p) : ""); }
  return board + `<section class="nf-card"><div class="nf-h"><b style="white-space:nowrap">Análisis IA en vivo</b><small><span style="white-space:nowrap">esperado ${fa}–${fh} <b style="color:var(--txt);font-size:inherit">= ${fa + fh}</b></span></small></div>${rows}</section>` + vvEquipos(g, c.v, sh, sa, ex) + qc + vvValor(g, c) + props
    + (D.half && D.half[g.id] && (ck.p > 2) ? vvHalf(g) : "");
}
function renderVivo() {
  const box = $("#gview"), T = D.today || []; if (!box) return;
  // Aro de avance: entra al rendimiento; ahí mismo, la flecha regresa al partido
  const sg = st.vvRend ? '<button class="vvic" data-vvs="p" aria-label="Regresar al partido"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
    : `<button class="vvic" data-vvs="r" aria-label="Ver rendimiento" title="Rendimiento">${RD_ICO}</button>`;
  const bindSg = () => box.querySelectorAll("[data-vvs]").forEach((b) => b.addEventListener("click", () => { st.vvRend = b.dataset.vvs === "r"; renderVivo(); abrirTab(); }));
  if (st.vvRend) {
    const s2 = st.rv = st.rv || {}; box.innerHTML = `<div class="nf">${rvHTML(s2, sg)}</div>`; bindSg(); rendimientoBind(box, s2, () => keepScroll(renderVivo));
    const m = $("#rvM"); m.addEventListener("change", () => { s2.rvMom = m.value; m.blur(); keepScroll(renderVivo); }); return;
  }
  vvElige();
  const g = st.game && T.find((x) => x.home === st.game.home && x.away === st.game.away);
  if (!g) { box.innerHTML = `<div class="vvtop" style="justify-content:flex-end">${sg}</div><div class="nf-empty"><b>Hoy no hay partidos.</b><br>El análisis en vivo aparece cuando se juegan.</div>`; bindSg(); return; }
  const tag = (x) => { const s = vvState(x), lb = liveBox[x.id] || {}, k = lb.clk || {}; return s === "in" ? `${vvClock(lb).half ? "Desc." : "Vivo"} ${k.a}–${k.h}` : s === "post" ? `Final${k.h != null ? ` ${k.a}–${k.h}` : ""}` : new Date(x.utc).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }); };
  const grp = (t, s) => { const a = T.filter((x) => vvState(x) === s); return a.length ? `<optgroup label="${t}">${a.map((x) => `<option value="${x.id}" data-t="${esc(tag(x))}"${x === g ? " selected" : ""}>${esc(teamName(x.away))} @ ${esc(teamName(x.home))}${x === g ? "" : ` · ${esc(tag(x))}`}</option>`).join("")}</optgroup>` : ""; };
  box.innerHTML = `<div class="nf"><div class="vvtop"><label class="sr" for="vvG">Partido</label><div class="nf-gsel"><select id="vvG">${grp("En vivo", "in")}${grp("Próximos", "pre")}${grp("Terminados", "post")}</select></div>${sg}</div>${vivoHTML(g)}</div>`;
  bindSg();
  const s = $("#vvG"); s.addEventListener("change", () => { const x = T.find((y) => y.id === s.value); s.blur(); if (!x) return; st.vvManual = true; setGame(x, false); keepScroll(renderAll); liveScoreboard().then((ch) => { if (ch && st.tab === "live") keepScroll(renderAll); }); });
  const go = (id, tab) => { const b = $(id); if (b) b.addEventListener("click", () => { st.tab = tab; st.iaTab = tab; renderAll(); abrirTab(); window.scrollTo(0, 0); }); };
  box.querySelectorAll("[data-eq]").forEach((b) => b.addEventListener("click", () => {
    const t = b.dataset.eq, E = st.vvEq[g.id], v = parseFloat(b.parentElement.querySelector("b").textContent); E[t] = v + +b.dataset.d; keepScroll(renderVivo);
  }));
  box.querySelectorAll("[data-eqr]").forEach((b) => b.addEventListener("click", () => { delete st.vvEq[g.id][b.dataset.eqr]; keepScroll(renderVivo); }));
  go("#vvIr", "game"); go("#vvProps", "player");
  box.querySelectorAll("[data-hl]").forEach((inp) => inp.addEventListener("change", () => { st.hl = st.hl || {}; st.hl[g.id] = st.hl[g.id] || {}; st.hl[g.id][inp.dataset.hl] = inp.value.replace("−", "-").replace(",", "."); inp.blur(); keepScroll(renderVivo); }));
}
