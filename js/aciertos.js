/* Pick&Roll · Rendimiento de las props por día, antes del partido y en vivo (NBA: data/aciertos.json · NFL: data/registro/aciertos_nfl.json).
 * Todo lo guarda y califica GitHub. Fila: [pid, k, línea, "o"/"u", prob, cuota o Kalshi, hizo, r, llevaba]  r: 1 acertó · 0 falló · -1 no jugó */
"use strict";
const rdFmt = (k, wd = "short") => { const d = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100); return d.toLocaleDateString("es-MX", { weekday: wd, day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "").replace(/ de /g, " "); };
const rdPct = (xs) => (xs.length ? Math.round(xs.filter((x) => x.ok).length / xs.length * 100) : null);
// Calendario del mes: % de aciertos de cada día (rows: [{day, ok}])
function rdCal(rows, days, day, s) {
  const cl = (p) => (p >= 55 ? "hi" : p >= 50 ? "md" : "lo");
  // Calendario del mes: cada día con partidos muestra su %
  const ym = s.rdMes || Math.floor(day / 100), y = Math.floor(ym / 100), mo = ym % 100, m1 = new Date(y, mo - 1, 1), nd = new Date(y, mo, 0).getDate(), h = new Date(), hoy = h.getFullYear() * 10000 + (h.getMonth() + 1) * 100 + h.getDate();
  let mes = m1.toLocaleDateString("es-MX", { month: "long", year: "numeric" }).replace(" de ", " "); mes = mes.charAt(0).toUpperCase() + mes.slice(1);
  const cel = Array.from({ length: (m1.getDay() + 6) % 7 }, () => "<span></span>");
  for (let d = 1; d <= nd; d++) { const k = ym * 100 + d, p = days.includes(k) ? rdPct(rows.filter((x) => x.day === k)) : null, q = `${k === day ? "on" : ""}${k === hoy ? " today" : ""}${k > hoy ? " fut" : ""}`;
    cel.push(p != null ? `<button class="${q}" data-rdd="${k}" aria-pressed="${k === day}" aria-label="${esc(rdFmt(k, "long"))}: ${p}% acertadas">${d}<em class="${cl(p)}">${p}%</em></button>` : `<span class="${q}">${d}</span>`); }
  const M0 = Math.floor(days[days.length - 1] / 100), M1 = Math.floor(days[0] / 100);
  s.rdYm = ym;
  return `<div class="cal accal"><div class="calh"><button data-rdm="-1" aria-label="Mes anterior"${ym <= M0 ? " disabled" : ""}>‹</button><b>${esc(mes)}</b><button data-rdm="1" aria-label="Mes siguiente"${ym >= M1 ? " disabled" : ""}>›</button></div><div class="calg">${["L", "M", "M", "J", "V", "S", "D"].map((x) => `<small>${x}</small>`).join("")}${cel.join("")}</div></div>`;
}
// ---- Partido pasado de NFL y Colegial, con la misma tarjeta de la NBA
const rdDe = (v) => (v && v[1] ? `${v[0]} de ${v[1]}` : "—"), rdCls = (v) => (v && v[1] ? (v[0] / v[1] >= 0.5 ? "ok" : "ko") : "");
// c = { utc, extra, away: [escudo, nombre], home, sa, sh, secs: [[clave, texto, [aciertos, total]]], sel }
function pasadoHTML(c) {
  const hw = c.sh > c.sa;
  return `<section class="card pfin"><div class="pfinh"><span>TERMINÓ${c.extra ? " · TIEMPO EXTRA" : ""}</span><span>${new Date(c.utc).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })}</span></div>
    <div class="herosc"><div>${c.away[0]}<small>${c.away[1]}</small></div><b><span class="${hw ? "lost" : ""}">${c.sa}</span><i>–</i><span class="${hw ? "" : "lost"}">${c.sh}</span></b><div>${c.home[0]}<small>${c.home[1]}</small></div></div>
    <div class="pmenu">${c.secs.map(([k, l, v]) => `<button data-csec="${k}" aria-pressed="${k === c.sel}"><span>${l}</span><b class="${rdCls(v)}">${rdDe(v)}</b><i>${k === c.sel ? "●" : "›"}</i></button>`).join("")}</div></section>`;
}
// Final esperado [visita, local] en enteros, siempre del mismo lado que el pick del total ("Más de 59.5" nunca espera 59)
function finalMT(T, M, mas, L) {
  let a = Math.round((T - M) / 2), h = Math.round((T + M) / 2), S = a + h; if (L == null || S !== L && S > L === mas) return [a, h];
  S = mas ? Math.floor(L) + 1 : Math.ceil(L) - 1; h = Math.round((S + M) / 2); a = S - h; if (M > 0 && h <= a) { h++; a--; } if (M < 0 && a <= h) { a++; h--; } return [a, h];
}
// Total de cada equipo al descanso: [visita, local] como selecciones de mtCard. a, h: {ic, nm} · ya, fin, b (línea sugerida) y res: [visita, local] · K: línea de Kalshi {x, p} de cada uno o null
// mas(local, x): P(ese equipo termina con más de x). Sin Kalshi, la línea se acomoda para no contradecir el final esperado de la tarjeta
// Ks: todas las líneas de Kalshi por equipo [[equipo, x, p]] e ids [visita, local]: se usa la más pareja que no contradiga el final esperado
const lineasEq = (Ks, ids) => ids.map((t) => (Ks || []).filter((r) => r[0] === t).map((r) => ({ x: r[1], p: r[2] })));
const parejaEq = (L, ya, fin, q) => (L || []).filter((r) => r.x > ya && r.x % 1 && Math.abs(r.p - 0.5) < 0.35 && q(r.x) >= 0.5 === fin > r.x).reduce((m, r) => (!m || Math.abs(r.p - 0.5) < Math.abs(m.p - 0.5) ? r : m), null);
// km: el % que sale del hándicap y total de Kalshi; con él se da una cuota aproximada cuando nadie abrió puntos por equipo
const MT_PAR = Date.UTC(2026, 11, 31, 12);      // los descansos de antes se quedan como salieron
// par: si la línea cae en un número entero (79) se usa la más pareja de las dos vecinas (78.5 o 79.5); antes siempre subía a 79.5 y casi todo salía "Menos"
function totEquipo({ a, h, ya, fin, b, K, Ks, mas, km, res, par }) {
  return [a, h].map((t, i) => {
    const q = (z) => Math.min(0.99, Math.max(0.01, mas(i === 1, z))), k = K && K[i] && K[i].x > ya[i] ? K[i] : Ks ? parejaEq(Ks[i], ya[i], fin[i], q) : null; let x = k ? k.x : Math.max(ya[i], Math.floor(b[i])) + 0.5;
    if (par && !k && b[i] % 1 === 0 && x - 1 > ya[i]) { const va = (z) => q(z) >= 0.5 === fin[i] > z, d = (z) => Math.abs(q(z) - 0.5); if (va(x - 1) && (!va(x) || d(x - 1) < d(x))) x--; }
    for (let n = 0; !k && n < 12; n++) { const o = q(x) >= 0.5; if (o && fin[i] <= x) { if (x - 1 > ya[i] && q(x + 1) >= 0.5) x--; else x++; } else if (!o && fin[i] >= x) x++; else break; }
    const o = q(x) >= 0.5, p = o ? q(x) : 1 - q(x), R = res ? res[i] : null;
    return { tm: `${t.ic}${t.nm}`, v: `${o ? "Más" : "Menos"} de ${r1(x)}`, p, kp: k && k.p != null ? (o ? k.p : 1 - k.p) : null, ka: (k && k.p != null) || !km ? null : ((z) => Math.min(0.99, Math.max(0.01, o ? z : 1 - z)))(km(i === 1, x)), x, o, r: R == null ? null : R === x ? "push" : R > x === o ? "ok" : "ko" };
  });
}
const sumaE = (E) => E.filter((x) => x.r === "ok" || x.r === "ko").map((x) => x.r === "ok");
// ---- Análisis IA al medio tiempo: la misma tarjeta para NBA, NFL, NHL, Colegial y Fútbol. Desde la v254 lo principal es cuánto termina el partido
// (total final esperado) contra la línea principal del casino en el descanso, junto a la de antes del partido.
// o = { a, h: {ic, nm}, as, hs (al descanso), fin: [visita, local] | null, fijo, C: [[título, [real, IA] visita, [real, IA] local]] (la última es «Final»), win: "a"|"h",
//   P: [{k, v, p, kp, r, fu, an}] (kp: precio de Kalshi al descanso; sin él se muestra la cuota mínima según nuestro % · od: cuota real de la casa · an: línea de antes del hándicap)
//   E: [visita, local] total por equipo (se califican P y E: "x de 5"), lin: [total de antes, línea del descanso | null], casa: la línea la escribió el usuario, tit, uni, tab, nota, mio, val, te, info }
function mtCard(o) {
  const cal = [...o.P, ...(o.E || [])].filter((x) => x.r === "ok" || x.r === "ko"), n = cal.filter((x) => x.r === "ok").length, bien = n * 2 >= cal.length, P100 = (p) => Math.max(1, Math.min(99, Math.round(p * 100)));
  const res = (r) => (r ? `<em class="hres ${r}">${r === "ok" ? "✓ Se dio" : r === "ko" ? "✕ No se dio" : "= Se devuelve"}</em>` : "");
  const tag = o.fin && cal.length ? `<span class="mtb ${bien ? "ok" : "ko"}" data-ac="${n}/${cal.length}">${n} de ${cal.length}${bien ? " ✓" : ""}</span>` : o.fin ? '<span class="mtb">Terminó</span>' : `<span class="mtb ${o.fijo ? "ko" : "ok"}">Descanso</span>`      /* verde: todavía puede cambiar · rojo: ya quedó fijo */;
  const cuota = (x) => (x.od > 1 ? ["cuota", (+x.od).toFixed(2)] : x.kp > 0 && x.kp < 1 ? ["cuota", Math.max(1.01, 1 / x.kp).toFixed(2)] : x.ka ? ["cuota", "≈ " + Math.max(1.01, 1 / x.ka).toFixed(2)] : ["mínimo", Math.max(1.01, 1 / x.p).toFixed(2)]);
  const goles = !!o.uni, F = o.C[o.C.length - 1], IA = [F[1][1], F[2][1]], ya = [o.as, o.hs], top = Math.max(IA[0], IA[1], 1), W = (v) => (100 * v / top).toFixed(1);
  o.C = o.C.map((c) => [c[0], c[1].slice(), c[2].slice()]);      // lo que falta por parcial suma justo hasta el final esperado (el redondeo a veces lo dejaba 1 arriba o abajo)
  [1, 2].forEach((t, i) => { const Q = o.C.slice(0, -1).map((c) => c[t]).filter((x) => x.length > 1 && x[1] != null); let d = IA[i] - ya[i] - Q.reduce((z, x) => z + x[1], 0); for (let k = Q.length - 1; k >= 0 && d; k--) { const v = Math.max(0, Q[k][1] + d); d -= v - Q[k][1]; Q[k][1] = v; } });
  const barra = (t, i) => { const f = Math.max(0, IA[i] - ya[i]); return `<div class="mtx"><b>${t.nm}</b><span>${ya[i] ? `<i style="width:${W(ya[i])}%">${ya[i]}</i>` : ""}${f ? `<i class="f" style="width:${W(f)}%">+${f}</i>` : ""}</span><b class="n">${IA[i]}</b></div>`; };
  const T = o.P.find((x) => x.k === "TOTAL"), [t0, t1] = o.lin || [], celda = (l, v, c = "") => `<div class="${c}"><small>${l}</small><b>${v}</b></div>`, ahora = o.casa ? "Tu casa" : o.fin || o.fijo ? "Al descanso" : "Casino ahora";
  const cT = T && cuota(T), total = T ? `<div class="mtt"><div class="l">${t0 != null ? celda("Antes del partido", r1(t0), "a") : ""}${t1 != null ? celda(ahora, r1(t1)) : ""}${celda("IA", o.te, "ia")}</div>
      <div class="p"><div><b>${T.v}</b><span>${cT[0]} <b>${cT[1]}</b>${res(T.r)}</span></div><b class="x">${P100(T.p)}%</b></div></div>` : "";
  const fila = (k, x) => { const c = cuota(x); return `<div class="mtf ${x.r || ""}"><div><small>${k}${x.an ? ` · antes ${x.an}` : ""}</small><span><b>${x.v}</b>${res(x.r) || (x.fu ? '<em class="hres ok">Fuerte</em>' : "")}</span></div><span class="c">${c[0] === "mínimo" ? "<small>mín.</small> " : ""}${c[1]}</span><b class="x">${P100(x.p)}%</b></div>`; };
  const nom = { GANADOR: "Ganador", "HÁNDICAP": "Hándicap", "GANA O EMPATA": "Gana o empata" }, otras = ["GANADOR", "GANA O EMPATA", "HÁNDICAP"].map((k) => o.P.find((x) => x.k === k)).filter(Boolean).map((x) => fila(nom[x.k], x)).join("") + (o.E || []).map((x, i) => fila(`Total ${(i ? o.h : o.a).nm}`, x)).join("");
  const cel = ([r, ia]) => (r == null ? `<span class="p">${ia}</span>` : `<span>${r}</span>`), tabla = `<div class="mtq" style="grid-template-columns:minmax(64px,auto) repeat(${o.C.length},minmax(0,1fr))"><small>${o.tab || ""}</small>${o.C.map((c) => `<small class="${c[1][0] == null ? "p" : ""}">${c[0]}</small>`).join("")}${[[o.a, 1], [o.h, 2]].map(([t, i]) => `<b>${t.nm}</b>${o.C.map((c) => cel(c[i])).join("")}`).join("")}</div>`;
  const v = o.val, val = !v || v === "no" ? "" : `<div class="mtv ${v.r || ""}"><div><span>★ VALOR · CUOTA ${v.lim}</span><span>+${Math.round((v.p - v.kp) * 100)} pts</span></div><p>${v.ic}<span><b>${v.v}</b><small>Paga <b>${(+v.odds).toFixed(2)}</b> · ${v.bk || "Kalshi"} ${P100(v.kp)}%</small></span><span class="x"><b>${P100(v.p)}%</b>${res(v.r)}</span></p></div>`;
  const nota = [o.nota, (o.E || []).some((x) => x.ka && !x.kp && !x.od) ? "≈ calculada con el hándicap y total de Kalshi" : ""].filter(Boolean).join("<br>");
  return `<section class="mt"><header><div><b>${o.tit || "Análisis IA al medio tiempo"}</b>${tag}</div><div class="s">${o.a.ic}<div><b>${o.as} – ${o.hs}</b>${o.fin ? `<small>Final ${o.fin[0]} – ${o.fin[1]}</small>` : ""}</div>${o.h.ic}</div></header>
    <div class="mtc"><div class="mth"><small>${goles ? "Goles finales esperados" : "Total final esperado"}</small><b>${o.te}</b>${o.fin ? `<em class="${T && T.r === "ko" ? "ko" : "ok"}">Terminó en ${o.fin[0] + o.fin[1]}</em>` : ""}${barra(o.a, 0)}${barra(o.h, 1)}<p><i></i>${goles ? "Ya metió" : "Ya anotó"}<i class="f"></i>Le falta</p></div>
    ${total}<div class="mto"><div class="h"><span>Otras líneas</span><span>Cuota</span><span>%</span></div>${otras}</div>${nota ? `<div class="mtn">${nota}</div>` : ""}
    ${val}${tabla}${o.mio || ""}${o.info || ""}</div></section>`;
}
// Cuotas de un partido pasado: lo que dijo la IA contra las líneas finales de DraftKings y Kalshi. nm(equipo), escudo(equipo)
function cuotasPasado(g, nm, escudo) {
  const L = g.lines || {}, m = g.model, K = g.kalshi || {}, RM = g.sh - g.sa, RT = g.sh + g.sa, O = L.open || {}, F = [];
  const justo = (a, b) => (a && b ? (1 / a) / (1 / a + 1 / b) : null), lado = (p, si) => (p == null ? null : si ? p : 1 - p), sg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + r1(Math.abs(v));
  const fila = (kind, tm, pick, p, cs, kz, o, d, mv) => F.push({ kind, tm, pick, p, cs, kz, o, r: d === 0 ? "push" : d > 0 ? "ok" : "ko", mv });
  if (m.pOver != null && m.total != null) { const t = m.total, ov = m.pOver >= 0.5, k = (K.total || []).find((x) => x[0] === t), dk = L.total === t; fila(`Total ${r1(t)}`, null, `${ov ? "Más" : "Menos"} de ${r1(t)}`, lado(m.pOver, ov), dk ? lado(justo(L.over, L.under), ov) : null, k ? lado(k[1], ov) : null, dk ? (ov ? L.over : L.under) : null, ov ? RT - t : t - RT, O.total != null && O.total !== t ? `Línea ${r1(O.total)} → ${r1(t)}` : ""); }
  if (m.pCoverHome != null && m.spreadHome != null) { const S = m.spreadHome, h = m.pCoverHome >= 0.5, dk = L.spreadHome === S, k = (K.spread || []).map((x) => (x[0] === g.home ? [x[1], x[2]] : [-x[1], 1 - x[2]])).find((x) => x[0] === -S); fila("Hándicap", h ? g.home : g.away, `${nm(h ? g.home : g.away)} ${sg(h ? S : -S)}`, lado(m.pCoverHome, h), dk ? lado(justo(L.spreadHomeOdds, L.spreadAwayOdds), h) : null, k ? lado(k[1], h) : null, dk ? (h ? L.spreadHomeOdds : L.spreadAwayOdds) : null, h ? RM + S : -RM - S, O.spreadHome != null && O.spreadHome !== S ? `Línea ${sg(h ? O.spreadHome : -O.spreadHome)} → ${sg(h ? S : -S)}` : ""); }
  const w = m.pWinHome >= 0.5, W = K.win || {}; fila("Ganador", w ? g.home : g.away, nm(w ? g.home : g.away), lado(m.pWinHome, w), lado(justo(L.mlHome, L.mlAway), w), W[g.home] != null ? lado(W[g.home], w) : null, w ? L.mlHome : L.mlAway, w ? RM : -RM, "");
  const q = F.filter((x) => x.r !== "push"), n = [q.filter((x) => x.r === "ok").length, q.length], pct = (x, c = "") => `<span class="${c}">${x == null ? "—" : Math.max(1, Math.min(99, Math.round(x * 100))) + "%"}</span>`;
  if (!g.lines) return { n: null, html: '<section class="card"><h2>Cuotas</h2><p class="note">De este partido no quedaron guardadas las líneas.</p></section>' };
  return { n, html: `<section class="card ccard2 cu3"><div class="ch"><h2>Cuotas</h2><small>DraftKings${W[g.home] != null || K.total || K.spread ? " + Kalshi" : ""} · líneas finales</small></div>
    <div class="cuh"><span>DK</span><span class="kz">Kalshi</span><span>Cuota</span></div>
    ${F.map((c) => { const p = Math.max(1, Math.min(99, Math.round(c.p * 100))); return `<div class="cuit r-${c.r}"><div class="cubody"><div class="cutop"><div><small>${c.kind}</small><b>${c.tm ? escudo(c.tm) : ""}${esc(c.pick)}</b></div><div class="cup ${p >= 55 ? "hi" : p >= 52 ? "md" : "lo"}"><b>${p}%</b><small>Predicción IA</small><em class="hres ${c.r}">${c.r === "ok" ? "✓ Se dio" : c.r === "ko" ? "✕ No se dio" : "= Se devuelve"}</em></div></div>
      <div class="custrip">${pct(c.cs)}${pct(c.kz, "kz")}<span class="o">${c.o ? (+c.o).toFixed(2) : "—"}</span></div>${c.mv ? `<div class="pills"><span class="pill">${c.mv}</span></div>` : ""}</div></div>`; }).join("")}</section>` };
}
// c = { games, s (estado: {rdKey, rdDay, rdMes}), tipos: [[k, nombre]], unidad: {k: texto}, nombre(pid), foto(pid, nombre), desde }
function rendimientoHTML(c) {
  const key = c.s.rdKey === "v" ? "v" : "p", vivo = key === "v";
  const rows = Object.values(c.games || {}).filter((g) => g.done).flatMap((g) => (g[key] || []).filter((r) => r[7] === 0 || r[7] === 1).map((r) => ({ pid: r[0], k: r[1], line: r[2], side: r[3], p: r[4], v: r[6], ok: r[7] === 1, cur: r[8], g, day: +g.date })));
  const seg = `<div class="nf-seg two" role="group" aria-label="Qué props"><button data-rdk="p" aria-pressed="${!vivo}">Antes del partido</button><button data-rdk="v" aria-pressed="${vivo}">En vivo</button></div>`;
  if (!rows.length) return `${seg}<div class="nf-empty"><b>Todavía no hay props ${vivo ? "en vivo " : ""}calificadas.</b><br>${vivo ? "Se guardan en el medio tiempo de cada partido" : "Se guardan al empezar cada partido"} y se califican solas al terminar.</div>`;
  const days = [...new Set(rows.map((x) => x.day))].sort((a, b) => b - a), cl = (p) => (p >= 55 ? "hi" : p >= 50 ? "md" : "lo"), col = (p) => (p == null ? "" : cl(p));
  const day = days.includes(c.s.rdDay) ? c.s.rdDay : days[0], n = rows.length, w = rows.filter((x) => x.ok).length, pc = Math.round(w / n * 100);
  const R = 31, CC = 2 * Math.PI * R, ring = `<svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label="${pc}% acertadas"><circle cx="38" cy="38" r="${R}" fill="none" stroke="#E9ECF0" stroke-width="7"/><circle cx="38" cy="38" r="${R}" fill="none" stroke="${pc >= 55 ? "#16A34A" : pc >= 50 ? "#D97706" : "#DC2626"}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(pc / 100 * CC).toFixed(1)} ${CC.toFixed(1)}" transform="rotate(-90 38 38)"/><text x="38" y="44" text-anchor="middle" font-size="18" font-weight="700" fill="#0E1116" font-family="Space Grotesk, sans-serif">${pc}%</text></svg>`;
  const nG = new Set(rows.map((x) => x.g.utc + x.g.home)).size;
  const cal = rdCal(rows, days, day, c.s);
  const xs = rows.filter((x) => x.day === day), dt = rdFmt(day, "long");
  const chips = c.tipos.map(([k, l]) => { const ys = xs.filter((x) => x.k === k), p = rdPct(ys); return ys.length ? `<div class="acchip ${col(p)}"><small>${l}</small><b>${p}%</b><span>${ys.length} props</span></div>` : ""; }).join("");
  const BK = vivo ? [["50–60%", 0, 0.6], ["60–70%", 0.6, 0.7], ["70–80%", 0.7, 0.8], ["80%+", 0.8, 2]] : [["50–55%", 0, 0.55], ["55–60%", 0.55, 0.6], ["60%+", 0.6, 2]];
  const bars = BK.map(([l, a, b]) => { const ys = rows.filter((x) => x.p >= a && x.p < b), p = rdPct(ys); return `<div class="acbar ${col(p)}"><span>${l}</span><i><em style="width:${p || 0}%"></em></i><b>${p == null ? "—" : p + "%"}</b><small>${ys.length}</small></div>`; }).join("");
  // Una prop por jugador (la de mayor %), del partido más reciente hacia atrás
  const seen = new Set(), last = [];
  xs.slice().sort((a, b) => (Date.parse(b.g.utc) - Date.parse(a.g.utc)) || (b.p - a.p)).forEach((x) => { if (last.length < 8 && !seen.has(x.pid)) { seen.add(x.pid); last.push(x); } });
  const ej = last.map((x) => { const nm = c.nombre(x.pid); return `<div class="aclast">${c.foto(x.pid, nm)}<div><b>${esc(nm)}</b><small>${x.side === "o" ? "Más" : "Menos"} de ${r1(x.line)} ${c.unidad[x.k] || ""} · ${Math.round(x.p * 100)}%${vivo && x.cur != null ? ` · llevaba ${r1(x.cur)}` : ""}</small></div><span class="${x.ok ? "ok" : "no"}">${x.ok ? "✓" : "✕"} ${r1(x.v)}</span></div>`; }).join("");
  return `${seg}<section class="card acard"><div class="vpm">${ring}<div class="vps"><div><span>Acertadas</span><b>${w} de ${n}</b></div><div><span>Partidos</span><b>${nG}</b></div><div><span>Se mide</span><b>${vivo ? "al medio tiempo" : "al empezar"}</b></div></div></div>
      ${vivo ? `<p class="acnote">Medido contra la línea de antes del partido. En el medio tiempo tu casa ya la movió: contra su línea nueva se acierta menos.</p>` : ""}</section>
    <section class="card acard">${cal}<p class="acnote">Toca un día para ver sus aciertos.</p></section>
    <section class="card acard"><div class="rdh"><b class="acti">${esc(dt.charAt(0).toUpperCase() + dt.slice(1))}</b><span>${xs.filter((x) => x.ok).length} de ${xs.length}</span></div><div class="acchips">${chips}</div><div>${ej}</div></section>
    <section class="card acard"><b class="acti">Según nuestro %</b><div class="acbars">${bars}</div><p class="acnote">Todos los días juntos. Si la app dice más %, debe acertar más.</p>
    ${info(vivo ? "En el medio tiempo se guarda el lado que marca la app en vivo para cada prop que sigue sin decidirse, y al terminar se compara con lo que hizo el jugador. Se usa la línea de DraftKings de antes del partido." : "Al empezar cada partido se guarda, para cada jugador con línea de DraftKings, el lado que marca la app (Más o Menos) y su %. Al terminar se compara con lo que hizo. Si no jugó, no cuenta.", "¿Cómo se cuenta?")}</section>`;
}
function rendimientoBind(box, s, re) {
  box.querySelectorAll("[data-rdk]").forEach((b) => b.addEventListener("click", () => { s.rdKey = b.dataset.rdk; re(); }));
  box.querySelectorAll("[data-rdd]").forEach((b) => b.addEventListener("click", () => { s.rdDay = +b.dataset.rdd; re(); }));
  box.querySelectorAll("[data-rdm]").forEach((b) => b.addEventListener("click", () => { let y = Math.floor(s.rdYm / 100), m = s.rdYm % 100 + +b.dataset.rdm; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } s.rdMes = y * 100 + m; re(); }));
}
function renderRendimiento() {
  const box = $("#gview"); if (!box) return;
  box.innerHTML = rendimientoHTML({ games: D.aciertos && D.aciertos.games, s: st, tipos: [["PTS", "Puntos"], ["REB", "Rebotes"], ["AST", "Asist."], ["FG3M", "Triples"], ["PR", "P+R"], ["PRA", "P+R+A"]],
    unidad: { PTS: "pts", REB: "reb", AST: "ast", FG3M: "triples", PR: "pts+reb", PRA: "pts+reb+ast" }, nombre: (id) => (byId.get(id) || {}).n || "Jugador", foto: (id, n) => photo(id, n, "ph") });
  rendimientoBind(box, st, () => keepScroll(renderRendimiento));
}

// ---- NBA · En vivo · Rendimiento: lo que decía la pestaña al terminar el 1er cuarto, en el medio tiempo y al terminar el 3º, y el ganador de cada cuarto ----
const RV_MOM = [["2", "Al medio tiempo"], ["1", "Al terminar el 1er cuarto"], ["3", "Al terminar el 3er cuarto"], ["q", "Ganador de cada cuarto"]], RV_TIPO = [["G", "Ganador"], ["H", "Hándicap"], ["T", "Total"], ["E", "Por equipo"]];
function rvRows(k) {
  return Object.values((D.aciertos && D.aciertos.games) || {}).filter((g) => g.fin).flatMap((g) => {
    if (k !== "q") return ((g.e || {})[k] || []).filter((r) => r[5] === 0 || r[5] === 1).map((r) => ({ g, day: +g.date, k: r[0], side: r[1], line: r[2], p: r[3], ok: r[5] === 1 }));
    // Ganador de cada cuarto, como se veía al empezar ese cuarto
    const Q = g.q || [], L = g.l; if (!L || !Q[0] || Q[0].length < 4 || !Q[1] || Q[1].length < 4) return [];
    let m = 0; const out = [];
    for (let i = 0; i < 4; i++) { const x = NL.cuarto(i + 1, 720, 0, 0, m, L[0], -L[1]), h = x.h >= x.a, d = Q[1][i] - Q[0][i]; m += d; out.push({ g, day: +g.date, k: "Q" + (i + 1), side: h ? g.home : g.away, p: h ? x.h : x.a, ok: d !== 0 && (d > 0) === h, emp: d === 0, real: `${Q[0][i]}–${Q[1][i]}` }); }
    return out.filter((x) => !x.emp);
  });
}
function rvHTML(s, volver) {
  const k = RV_MOM.some((x) => x[0] === s.rvMom) ? s.rvMom : "2", rows = rvRows(k), cl = (p) => (p >= 55 ? "hi" : p >= 50 ? "md" : "lo");
  const seg = `<div class="vvtop">${volver}<label class="sr" for="rvM">Qué aciertos ver</label><div class="nf-gsel"><select id="rvM">${RV_MOM.map(([x, l]) => `<option value="${x}"${x === k ? " selected" : ""}>${l}</option>`).join("")}</select></div></div>`;
  if (!rows.length) return `${seg}<div class="nf-empty"><b>Todavía no hay partidos calificados aquí.</b><br>Se guardan solos en cada descanso y se califican al terminar.</div>`;
  const days = [...new Set(rows.map((x) => x.day))].sort((a, b) => b - a), day = days.includes(s.rdDay) ? s.rdDay : days[0], tipos = k === "q" ? [["Q1", "1er cuarto"], ["Q2", "2º cuarto"], ["Q3", "3er cuarto"], ["Q4", "4º cuarto"]] : RV_TIPO;
  const chips = (a) => tipos.map(([t, l]) => { const ys = a.filter((x) => x.k === t), p = rdPct(ys); return ys.length ? `<div class="acchip ${cl(p)}"><small>${l}</small><b>${p}%</b><span>${ys.filter((x) => x.ok).length} de ${ys.length}</span></div>` : ""; }).join("");
  const xs = rows.filter((x) => x.day === day), dt = rdFmt(day, "long"), gs = [...new Set(xs.map((x) => x.g))].sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), ng = new Set(rows.map((x) => x.g)).size;
  const txt = (x) => (x.k[0] === "Q" ? esc(teamName(x.side)) : x.k === "G" ? `${esc(teamName(x.side))} gana` : x.k === "H" ? `${esc(teamName(x.side))} ${vvSg(x.line)}` : x.k === "T" ? `${x.side === "o" ? "Más" : "Menos"} de ${r1(x.line)}` : `${esc(teamName(x.side.slice(0, -1)))} ${x.side.slice(-1) === "+" ? "más" : "menos"} de ${r1(x.line)}`);
  const ju = gs.map((g) => `<div class="rvg"><div class="rvh">${vvCrest(g.away)}<b>${esc(g.away)} ${g.fin[0]}–${g.fin[1]} ${esc(g.home)}</b>${vvCrest(g.home)}<span>${xs.filter((x) => x.g === g && x.ok).length} de ${xs.filter((x) => x.g === g).length}</span></div>${xs.filter((x) => x.g === g).map((x) => `<div class="rvr"><small>${(tipos.find((t) => t[0] === x.k) || [])[1]}</small><span>${txt(x)}<em>${Math.round(x.p * 100)}%${x.real ? ` · ${x.real}` : ""}</em></span><b class="${x.ok ? "ok" : "no"}" aria-label="${x.ok ? "Acertó" : "Falló"}">${x.ok ? "✓" : "✕"}</b></div>`).join("")}</div>`).join("");
  return `${seg}<section class="card acard"><div class="rdh"><b class="acti">Todos los días</b><span>${ng} partido${ng > 1 ? "s" : ""}</span></div><div class="acchips rvc">${chips(rows)}</div>${ng < 30 ? '<p class="acnote">Son pocos partidos todavía: el % puede cambiar mucho.</p>' : ""}</section>
    <section class="card acard">${rdCal(rows, days, day, s)}</section>
    <section class="card acard"><div class="rdh"><b class="acti">${esc(dt.charAt(0).toUpperCase() + dt.slice(1))}</b><span>${xs.filter((x) => x.ok).length} de ${xs.length}</span></div>${ju}
    ${info(k === "q" ? "El ganador que marca la app al empezar cada cuarto. Los cuartos empatados no cuentan." : "Se guarda lo que marca la app en ese descanso, contra la línea de Kalshi en vivo (si no hay, la de antes del partido), y se califica con el marcador final. Los empates con la línea no cuentan. Los partidos anteriores al 26 de diciembre se calcularon después con los datos que ya estaban guardados.")}</section>`;
}
