/* Pick&Roll · Rendimiento de las props por día, antes del partido y en vivo (NBA: data/aciertos.json · NFL: data/registro/aciertos_nfl.json).
 * Todo lo guarda y califica GitHub. Fila: [pid, k, línea, "o"/"u", prob, cuota o Kalshi, hizo, r, llevaba]  r: 1 acertó · 0 falló · -1 no jugó */
"use strict";
const rdFmt = (k, wd = "short") => { const d = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100); return d.toLocaleDateString("es-MX", { weekday: wd, day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "").replace(/ de /g, " "); };
const rdPct = (xs) => (xs.length ? Math.round(xs.filter((x) => x.ok).length / xs.length * 100) : null);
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
  // Calendario del mes: cada día con partidos muestra su %
  const ym = c.s.rdMes || Math.floor(day / 100), y = Math.floor(ym / 100), mo = ym % 100, m1 = new Date(y, mo - 1, 1), nd = new Date(y, mo, 0).getDate(), h = new Date(), hoy = h.getFullYear() * 10000 + (h.getMonth() + 1) * 100 + h.getDate();
  let mes = m1.toLocaleDateString("es-MX", { month: "long", year: "numeric" }).replace(" de ", " "); mes = mes.charAt(0).toUpperCase() + mes.slice(1);
  const cel = Array.from({ length: (m1.getDay() + 6) % 7 }, () => "<span></span>");
  for (let d = 1; d <= nd; d++) { const k = ym * 100 + d, p = days.includes(k) ? rdPct(rows.filter((x) => x.day === k)) : null, q = `${k === day ? "on" : ""}${k === hoy ? " today" : ""}${k > hoy ? " fut" : ""}`;
    cel.push(p != null ? `<button class="${q}" data-rdd="${k}" aria-pressed="${k === day}" aria-label="${esc(rdFmt(k, "long"))}: ${p}% acertadas">${d}<em class="${cl(p)}">${p}%</em></button>` : `<span class="${q}">${d}</span>`); }
  const M0 = Math.floor(days[days.length - 1] / 100), M1 = Math.floor(days[0] / 100);
  const cal = `<div class="cal accal"><div class="calh"><button data-rdm="-1" aria-label="Mes anterior"${ym <= M0 ? " disabled" : ""}>‹</button><b>${esc(mes)}</b><button data-rdm="1" aria-label="Mes siguiente"${ym >= M1 ? " disabled" : ""}>›</button></div><div class="calg">${["L", "M", "M", "J", "V", "S", "D"].map((x) => `<small>${x}</small>`).join("")}${cel.join("")}</div></div>`;
  c.s.rdYm = ym;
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
