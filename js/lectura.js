// Lectura del movimiento de líneas (NBA, NFL y Colegial): qué cambió, a qué lado entró el dinero, qué tan fuerte es y qué significa.
// filas: [hora o "open", total, hándicap local, ganador local, ganador visita, cuota Más, cuota Menos, cuota hándicap local, cuota hándicap visita]
"use strict";
const LECT = (() => {
  // Cuánto cambia la probabilidad por cada punto que se mueve la línea (medido con 2,991 partidos de NFL y 4,425 de NBA; Colegial por su dispersión)
  const PT = { nfl: { t: 0.033, h: 0.028 }, nba: { t: 0.024, h: 0.04 }, cbb: { t: 0.023, h: 0.036 }, nhl: { t: 0.17, h: 0.13 } };
  const CLAVE = { 3: 0.085, 7: 0.055, 6: 0.042, 10: 0.034, 14: 0.034 };      // NFL: qué tan seguido se gana exactamente por eso
  const r1 = (x) => (Math.round(x * 10) / 10).toString(), sg = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + r1(Math.abs(x)), pct = (x) => Math.round(x * 100);
  const E = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const libre = (a, b) => (a && b ? 1 / a / (1 / a + 1 / b) : null);         // probabilidad sin la ganancia de la casa
  function pesoH(lg, a, b) {       // de a a b en hándicap: suma lo que vale cada punto que cruzó (en NFL el 3 y el 7 valen mucho más)
    if (lg !== "nfl") return Math.abs(b - a) * PT[lg].h;
    const lo = Math.min(a, b), hi = Math.max(a, b); let s = 0;
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) s += (CLAVE[Math.abs(m)] || (m === 0 ? 0.004 : PT.nfl.h)) * (m === lo || m === hi ? 0.5 : 1);
    return s;
  }
  const FZ = [[0.12, "Muy fuerte", 3], [0.06, "Fuerte", 2], [0.015, "Leve", 1], [0, "Casi nada", 0]], fuerza = (p) => FZ.find((x) => p >= x[0]);
  function leer(o) {
    const F = (o.filas || []).filter(Boolean); if (!F.length) return null;
    const pr = (i) => { const r = F.find((x) => x[i] != null); return r ? r[i] : null; }, ul = (i) => { for (let j = F.length - 1; j >= 0; j--) if (F[j][i] != null) return F[j][i]; return null; };
    const par = (i, j) => { const v = F.filter((x) => x[i] && x[j]).map((x) => libre(x[i], x[j])); return v.length ? [v[0], v[v.length - 1]] : null; };
    const R = { lg: o.lg };
    const hoc = o.lg === "nhl", T0 = pr(1), T1 = ul(1), H0 = pr(2), H1 = ul(2), cT = par(5, 6), cH = par(7, 8), g = par(3, 4);
    if (T0 != null) { const d = T1 - T0; R.tot = { a: T0, b: T1, d, p: Math.abs(d) * PT[o.lg].t, lado: d > 0 ? "o" : d < 0 ? "u" : null, cuota: cT ? cT[1] - cT[0] : 0 }; }
    if (H0 != null && !(hoc && H0 === H1)) { const d = H1 - H0; R.hcp = { a: H0, b: H1, d, p: pesoH(o.lg, -H0, -H1), lado: d < 0 ? "h" : d > 0 ? "a" : null, cuota: cH ? cH[1] - cH[0] : 0, cruza: o.lg === "nfl" ? [3, 7].filter((k) => { const lo = Math.min(Math.abs(H0), Math.abs(H1)), hi = Math.max(Math.abs(H0), Math.abs(H1)); return H0 * H1 > 0 && lo < k && hi > k; }) : [], llega: o.lg === "nfl" && d && [3, 7].includes(Math.abs(H1)) ? Math.abs(H1) : null }; }
    if (g) { const d = g[1] - g[0]; R.gan = { a: g[0], b: g[1], d, p: Math.abs(d), lado: Math.abs(d) < 0.01 ? null : d > 0 ? "h" : "a" }; }
    if (T0 != null && H0 != null && !hoc) R.eq = { h: [(T0 - H0) / 2, (T1 - H1) / 2], a: [(T0 + H0) / 2, (T1 + H1) / 2] };     // puntos que la casa espera de cada equipo
    // ¿Fue y regresó? (la línea estuvo más lejos de lo que está ahora)
    [["tot", 1], ["hcp", 2]].forEach(([k, i]) => { const x = R[k]; if (!x) return; const v = F.map((f) => f[i]).filter((y) => y != null), lej = v.reduce((m, y) => (Math.abs(y - x.a) > Math.abs(m - x.a) ? y : m), x.a); if (Math.abs(lej - x.a) - Math.abs(x.d) >= 1) x.regreso = lej; });
    const cam = F.map((f, i) => (i && f[0] !== "open" && ((f[1] != null && F[i - 1][1] != null && f[1] !== F[i - 1][1]) || (f[2] != null && F[i - 1][2] != null && f[2] !== F[i - 1][2])) ? Date.parse(f[0]) : 0)); R.ultimo = Math.max(0, ...cam) || null;
    R.f = fuerza(Math.max(R.tot ? R.tot.p : 0, R.hcp ? R.hcp.p : 0, R.gan ? R.gan.p : 0, hoc && R.tot ? Math.abs(R.tot.cuota) : 0)); return R;
  }
  // o: { lg, filas, home, away (nombres), crest(h|a), fueraH, fueraA: [nombres], viento, techo, pT (prob. de Más), pH (prob. de que el local cubra), pre, casa }
  function html(o) {
    const R = leer(o); if (!R) return "";
    const n = { h: E(o.home), a: E(o.away) }, B = (t) => `<b>${t}</b>`, fila = (k, a, b, z, x) => `<div class="lcf"><small>${k}</small><div><span>${a}</span><i>→</i><b>${b}</b></div><em class="${x[2] > 1 ? "f2" : x[2] ? "f1" : ""}">${z}</em></div>`;
    const quien = (k) => (k ? `▸ ${k}` : "Igual"); let f = "";
    if (R.tot) f += fila("Total", r1(R.tot.a), r1(R.tot.b), quien(R.tot.lado && (R.tot.lado === "o" ? "Más" : "Menos")), fuerza(R.tot.p));
    if (R.hcp) { const s = R.hcp.b <= 0 ? "h" : "a", y = (v) => sg(s === "h" ? v : -v); f += fila(`Hándicap ${n[s]}`, y(R.hcp.a) || "0", y(R.hcp.b) || "0", quien(R.hcp.lado && n[R.hcp.lado]), fuerza(R.hcp.p)); }
    if (R.gan) { const s = R.gan.b >= 0.5 ? "h" : "a", y = (v) => `${pct(s === "h" ? v : 1 - v)}%`; f += fila(`Gana ${n[s]}`, y(R.gan.a), y(R.gan.b), quien(R.gan.lado && n[R.gan.lado]), fuerza(R.gan.p)); }
    const P = [], T = R.tot, H = R.hcp, eq = R.eq, dh = eq ? eq.h[1] - eq.h[0] : 0, da = eq ? eq.a[1] - eq.a[0] : 0;
    // 1) qué significa, según a qué equipo le cambiaron los puntos
    if (!R.f[2]) {
      P.push("Casi no se ha movido: la casa no ha cambiado de opinión.");
      const c = T && Math.abs(T.cuota) >= 0.015 ? `el ${B(T.cuota > 0 ? "Más" : "Menos")}` : H && Math.abs(H.cuota) >= 0.015 ? B(H.cuota > 0 ? n.h : n.a) : "";
      if (c && o.pre) P.push(`Pero ahora paga menos ${c}: está entrando algo de dinero ahí, y la línea podría moverse hacia ese lado.`);
    } else if (o.lg === "nhl") {      // hockey: el hándicap casi siempre es ±1.5, así que habla la cuota
      const g = R.gan, ct = T ? (T.d || (Math.abs(T.cuota) >= 0.015 ? T.cuota : 0)) : 0;
      if (g && g.lado) P.push(`La casa ahora ve ${R.f[2] < 2 ? "un poco " : ""}mejor a ${B(n[g.lado])}${(g.a - 0.5) * (g.b - 0.5) < 0 ? `, que pasó a ser el favorito` : ""}.`);
      if (ct) P.push(`Y espera ${B(ct > 0 ? "más goles" : "menos goles")}${T.d ? "" : ": la línea sigue igual, pero cambió lo que paga"}.`.replace(/^Y e/, g && g.lado ? "También e" : "La casa ahora e"));
    } else if (eq) {
      const may = Math.abs(dh) >= Math.abs(da) ? "h" : "a", dm = may === "h" ? dh : da, ot = may === "h" ? da : dh, no = may === "h" ? "a" : "h", q = (d) => `${r1(Math.abs(d))} punto${r1(Math.abs(d)) === "1" ? "" : "s"}`;
      if (Math.abs(dm) < 0.4) P.push("Solo cambió el precio: la casa espera los mismos puntos de los dos equipos.");
      else if (Math.abs(ot) < 0.4 || Math.abs(dm) >= 1.6 * Math.abs(ot)) P.push(`El cambio es sobre todo por ${B(n[may])}: la casa ahora espera ${B(`${q(dm)} ${dm < 0 ? "menos" : "más"}`)} de ese equipo.`);
      else if (dm * ot > 0) P.push(`La casa ahora espera ${B(dm < 0 ? "menos puntos de los dos equipos" : "más puntos de los dos equipos")}: un partido ${dm < 0 ? "más lento o más defensivo" : "más rápido o más ofensivo"}.`);
      else P.push(`La casa ahora ve ${R.f[2] < 2 ? "un poco " : ""}mejor a ${B(n[dm > 0 ? may : no])} y peor a ${B(n[dm > 0 ? no : may])}, con casi el mismo total.`);
      // 2) posibles motivos: solo si cuadran con lo que se movió
      const mot = [], baja = (d, l, k) => { if (d <= -0.75 && l && l.length) mot.push(`${n[k]} sin ${E(l.slice(0, 2).join(" ni "))}`); }; baja(dh, o.fueraH, "h"); baja(da, o.fueraA, "a");
      if (T && T.d <= -1 && !o.techo && o.viento >= 15) mot.push(`viento de ${Math.round(o.viento * 1.609)} km/h`);
      if (mot.length) P.push(`Puede ser por: ${mot.join("; ")}.`);
      if (H && H.a * H.b < 0) P.push(`${B("Cambió el favorito")}: al abrir era ${n[H.a < 0 ? "h" : "a"]} y ahora es ${n[H.b < 0 ? "h" : "a"]}.`);
      if (H && H.cruza.length) P.push(`El hándicap ${B(`cruzó el ${H.cruza[0]}`)}, ${H.cruza[0] === 3 ? "la diferencia más común en la NFL" : "la segunda diferencia más común en la NFL"}: pesa más que un punto normal.`);
      else if (H && H.llega) P.push(`El hándicap llegó al ${B(H.llega)}, ${H.llega === 3 ? "la diferencia más común en la NFL" : "la segunda más común en la NFL"}; ahí ese lado puede quedar en empate.`);
      if (T && T.regreso != null) P.push(`El total llegó a ${r1(T.regreso)} y regresó: hubo dinero en los dos lados.`); else if (H && H.regreso != null) P.push("El hándicap se movió más y regresó: hubo dinero en los dos lados.");
    }
    // 3) nuestro análisis con la línea de ahora: el mismo lado y % que salen en Análisis IA, y si va con el dinero o contra él
    if (o.pre && (o.pT != null || o.pH != null || o.pG != null)) {
      const L = [], dice = (nom, p, lado, mio) => { const q = Math.max(p, 1 - p); L.push(`${B(nom)} (${pct(q)}%${pct(q) < 53 || !lado || !R.f[2] ? "" : lado === mio ? ", con el dinero" : ", contra el dinero"})`); };
      if (T && o.pT != null) dice(`${o.pT >= 0.5 ? "Más" : "Menos"} de ${r1(T.b)}`, o.pT, T.lado, o.pT >= 0.5 ? "o" : "u");
      if (H && o.pH != null) dice(`${n[o.pH >= 0.5 ? "h" : "a"]} ${sg(o.pH >= 0.5 ? H.b : -H.b)}`, o.pH, H.lado, o.pH >= 0.5 ? "h" : "a");
      if (o.pG != null) dice(`${n[o.pG >= 0.5 ? "h" : "a"]} gana`, o.pG, R.gan && R.gan.lado, o.pG >= 0.5 ? "h" : "a");
      const q = `Nuestro análisis con la línea de ahora: ${L.join(" y ")}.`;
      P.push(q);
    }
    const hace = R.ultimo && o.pre ? (Date.now() - R.ultimo) / 36e5 : null, cu = hace == null ? "" : hace < 1 ? "último cambio hace menos de 1 h" : hace < 24 ? `último cambio hace ${Math.round(hace)} h` : `último cambio hace ${Math.round(hace / 24)} día${Math.round(hace / 24) > 1 ? "s" : ""}`;
    const pts = eq && R.f[2] && (Math.abs(dh) >= 0.4 || Math.abs(da) >= 0.4) ? `<div class="lcp"><small>Puntos que la casa espera</small><div>${["a", "h"].map((k) => { const v = eq[k], d = v[1] - v[0]; return `<span>${o.crest ? o.crest(k) : ""}${r1(v[0])} <i>→</i> <b class="${d <= -0.4 ? "dn" : d >= 0.4 ? "up" : ""}">${r1(v[1])}</b></span>`; }).join("")}</div></div>` : "";
    return `<section class="card nf-card lect"><div class="lch"><b>Lectura de líneas</b><span class="lcz z${R.f[2]}">${R.f[1]}</span></div><small class="lcc">${E(o.casa || "DraftKings")}: abrió → ${o.pre ? "ahora" : "cierre"}${cu ? ` · ${cu}` : ""}</small>${f}${pts}<div class="lct">${P.map((x) => `<p>${x}</p>`).join("")}</div>
      <details class="lcd"><summary>¿Cómo se lee?</summary><p><b>▸</b> es el lado al que entró el dinero. Si el total sube, entró al Más; si baja, al Menos. Si un favorito pasa de −3 a −4.5, entró a ese favorito.</p><p>La fuerza sale de cuánto cambia la probabilidad con ese movimiento. No sabemos quién apostó ni el motivo exacto.</p><p>El movimiento explica el precio; el lado que marcamos sale de las estadísticas.</p><p><b>Ojo:</b> seguir el movimiento ya tarde no da ventaja. En 12,531 props de NFL que se movieron, el lado del dinero acertó 58% contra la línea de apertura, pero solo 49% contra la línea final.</p></details></section>`;
  }
  // ---- Props de jugador: un solo sentido (línea y cuota juntas), sus estadísticas y nuestro resultado. sec: [[hora, línea, cuota Más, cuota Menos], ...]
  const inv = (p) => { let a = -4, b = 4; const F = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - d : d; }; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (F(m) < p) a = m; else b = m; } return (a + b) / 2; };
  const real = (x) => { const p = libre(x[2], x[3]); return p == null ? x[1] : x[1] + inv(p) * (2.2 + 0.24 * x[1]); };      // la línea que la casa ve de verdad: si el Más paga menos, está un poco arriba
  function sentido(sec) {      // { dL: cambio de la línea, d: cambio real, lado: "o" | "u" | null }
    const S = (sec || []).filter((x) => x && x[1] != null); if (!S.length) return { dL: 0, d: 0, lado: null };
    const a = S.find((x) => x[2] && x[3]) && !(S[0][2] && S[0][3]) ? [S[0][0], S[0][1]] : S[0], b = a[2] ? S[S.length - 1] : [0, S[S.length - 1][1]], d = real(b) - real(a), min = Math.max(0.3, 0.015 * a[1]);
    return { a: a[1], b: S[S.length - 1][1], dL: S[S.length - 1][1] - a[1], d, lado: Math.abs(d) < min ? null : d > 0 ? "o" : "u" };
  }
  // o: { sec, vals (sus partidos, del más viejo al más nuevo), uni ("puntos"), pOver, esp, fin }
  function jugador(o) {
    const M = sentido(o.sec), nom = (k) => (k === "o" ? "Más" : "Menos"), sub = M.dL > 0 ? "subió" : "bajó", B = (t) => `<b>${t}</b>`, F = []; let m;
    if (!M.dL) m = M.lado ? `La línea sigue en ${r1(M.b)}, pero el ${nom(M.lado)} ahora paga menos: el dinero va al ${B(nom(M.lado))}.` : "Sin movimiento importante.";
    else if (!M.lado) m = `La línea ${sub} de ${r1(M.a)} a ${r1(M.b)}, pero la cuota lo compensó: en realidad casi no cambió.`;
    else if ((M.dL > 0) === (M.lado === "o")) m = `La línea ${sub} de ${r1(M.a)} a ${r1(M.b)}: el dinero va al ${B(nom(M.lado))}.`;
    else m = `La línea ${sub} a ${r1(M.b)}, pero el ${nom(M.lado)} paga bastante menos: juntando las dos, el dinero va al ${B(nom(M.lado))}.`;
    if (o.fin) m = m.replace("ahora paga", "terminó pagando").replace("sigue en", "se quedó en").replace(/ va al/, " fue al");
    F.push(["Movimiento", m]);
    const v = (o.vals || []).slice(-10);
    if (v.length >= 3) { const mas = v.filter((x) => x > M.b).length, men = v.filter((x) => x < M.b).length, pr = v.reduce((x, y) => x + y, 0) / v.length; F.push(["Estadísticas", mas >= men ? `Pasó de ${r1(M.b)} en ${B(`${mas} de ${v.length}`)} partidos; promedia ${r1(pr)}.` : `Se quedó abajo de ${r1(M.b)} en ${B(`${men} de ${v.length}`)} partidos; promedia ${r1(pr)}.`]); }
    if (o.pOver != null && !o.fin) {
      const s = o.pOver >= 0.5 ? "o" : "u", p = pct(Math.max(o.pOver, 1 - o.pOver));
      const x = p < 53 || !M.lado ? "" : M.lado === s ? "El dinero va al mismo lado." : `El dinero fue al ${nom(M.lado)} y eso dejó el ${nom(s)} con mejor precio.`;
      F.push(["Resultado", `${B(`${nom(s)} de ${r1(M.b)}`)} · <b class="${p >= 55 ? "up" : ""}">${p}%</b>. ${x}`]);
    }
    return { lado: M.lado, html: `<div class="ljg">${F.map(([k, t]) => `<div><small>${k}</small><p>${t}</p></div>`).join("")}</div>` };
  }
  return { leer, html, sentido, jugador };
})();
if (typeof module !== "undefined") module.exports = LECT;
