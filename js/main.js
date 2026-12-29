/* Props NBA · Inicio: buscador, carga de datos, actualización en vivo y arranque. */
"use strict";

// ---------- Buscador ----------
function setupSearch() {
  const q = $("#q"), box = $("#results");
  const close = () => { box.hidden = true; box.innerHTML = ""; };
  q.addEventListener("input", () => {
    const s = norm(q.value.trim());
    if (s.length < 2) return close();
    const found = D.players.filter((p) => norm(p.n).includes(s)).slice(0, 8);
    if (!found.length) { box.innerHTML = `<button disabled>Sin resultados</button>`; box.hidden = false; return; }
    box.innerHTML = found.map((p) => `<button data-pid="${p.id}"><span>${esc(p.n)}</span><small>${esc(teamName(p.t))}</small></button>`).join("");
    box.hidden = false;
    box.querySelectorAll("[data-pid]").forEach((b) => b.addEventListener("click", () => { q.value = ""; close(); selectPlayer(+b.dataset.pid); }));
  });
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { q.value = ""; close(); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".search")) close(); });
}

// ---------- Inicio ----------
// Fecha de los partidos que muestra la app (en la noche ya son los de mañana), no la del teléfono
function slateDate() {
  const t = (D && D.today || []).map((g) => Date.parse(g.utc)).filter((x) => isFinite(x));
  return t.length ? new Date(Math.min(...t)) : new Date();
}
function showUpdated() {
  const el = $("#updated");
  const times = [D.updated, D.liveUpdated, D.oddsUpdated].map((x) => Date.parse(x)).filter((x) => isFinite(x));
  const last = times.length ? new Date(Math.max(...times)) : null;
  const now = slateDate();
  let day = now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "short" }).replace(".", "").replace(",", "").replace(/ de /g, " ");
  day = day.charAt(0).toUpperCase() + day.slice(1);
  const n = (D.today || []).length;
  const hr = last ? last.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "";
  const real = new Date(), sameDay = last && real - last < 20 * 36e5;
  const upd = last ? `Actualizado ${sameDay ? hr : last.toLocaleDateString("es-MX", { day: "numeric", month: "short" }) + " " + hr}` : "";
  const hm = (x) => { const d = new Date(x); return isNaN(d) ? "" : (real - d < 20 * 36e5 ? "" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short" }) + " ") + d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }); };
  const bookN = String(D.oddsBook || "DraftKings").replace(/^Draft Kings$/i, "DraftKings");
  const oc = D.oddsUpdated ? `Cuotas ${esc(bookN)} ${esc(hm(D.oddsUpdated))}${D.oddsChanged && hm(D.oddsChanged) !== hm(D.oddsUpdated) ? ` · cambiaron ${esc(hm(D.oddsChanged))}` : ""}` : "";
  el.innerHTML = `${esc(day)} · ${n ? `${n} partido${n === 1 ? "" : "s"}` : "sin partidos"}${D.demo ? `<span class="demo-tag">DATOS DE PRUEBA</span>` : ""}`;
  // Última actualización de cada fuente, con un punto de color según qué tan reciente es
  const sb = $("#srcs");
  if (sb) {
    const upcoming = (D.today || []).some((g) => !started(g));
    const box = (name, iso, cls, live) => {
      const t = Date.parse(iso), age = isFinite(t) ? (Date.now() - t) / 60000 : null;
      const dot = age == null ? "na" : !live ? "na" : age > 60 ? "lo" : age > 15 ? "md" : "ok";
      return `<div class="src ${cls}"><span><i class="${dot}"></i>${name}</span><b>${age == null ? "—" : esc(hm(iso))}</b></div>`;
    };
    const espn = [D.updated, D.liveUpdated, D.resUpdated].filter(Boolean).sort().pop();
    sb.innerHTML = `<div class="srow">${box("Datos ESPN", espn, "", true)}${box(esc(bookN), D.oddsUpdated, "", upcoming)}${box("Kalshi", D.kalshiUpdated, "kz", upcoming)}</div>
      <div class="slg"><span><i class="ok"></i>al día</span><span><i class="md"></i>más de 15 min</span><span><i class="lo"></i>más de 1 h</span></div>`;
  }
}
async function start(saved) {
  try {
    // Hasta 3 intentos: al cambiar de versión el teléfono puede cortar la descarga ("operation was aborted")
    let err = null;
    D = null;
    for (let i = 0; i < 3 && !D; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 1200 * i));
      try {
        const r = await fetch("data/nba.json?h=" + Math.floor(Date.now() / 600000) + (i ? "&r=" + i : ""), { cache: "no-store" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        D = await r.json();
      } catch (e) { err = e; }
    }
    // Último recurso: la copia guardada en el teléfono
    if (!D && window.caches) {
      try { const c = await caches.match("data/nba.json"); if (c) D = await c.json(); } catch (e) { /* sin copia */ }
    }
    if (!D) throw err || new Error("sin respuesta");
    // Validación ligera: sin equipos o jugadores el archivo no sirve
    if (!D || typeof D.teams !== "object" || !Array.isArray(D.players) || !D.players.length) throw new Error("datos incompletos (ESPN)");
    D.today = Array.isArray(D.today) ? D.today : [];
  } catch (e) {
    view.innerHTML = `<div class="err"><b>No se pudieron cargar los datos.</b><br>
      Revisa tu conexión e inténtalo de nuevo.<br><small>${esc(e.message)}</small><br><button class="addbtn" id="retryLoad" style="margin-top:12px">Reintentar</button></div>`;
    const rb = $("#retryLoad");
    if (rb) rb.onclick = () => location.reload();
    $("#updated").textContent = "Sin datos";
    return;
  }
  // Revisión rápida (cada 15 min en horario de partidos): titulares, lesiones y líneas más recientes
  try {
    const r3 = await fetch("data/historial.json?h=" + Math.floor(Date.now() / 300000), { cache: "no-store" });
    if (r3.ok) D.hist = (await r3.json()).games || {};
  } catch (e) { /* sin historial todavía */ }
  D.hist = D.hist || {};
  await loadResults();
  await loadLive();
  ({ byId, byTeam } = PNCore.prepare(D));
  showUpdated();
  const today = (D.today || []).filter((g) => D.teams[g.home] && D.teams[g.away]);
  D.today = today;
  if (today.length) setGame(today.find((g) => !g.done && !(liveBox[g.id] && liveBox[g.id].done)) || today[0], false);
  else {
    const ab = Object.keys(D.teams).sort();
    setGame({ away: ab[0], home: ab[1] }, true);
  }
  setTeam(st.game.away);
  // Si la página se recarga (por ejemplo al instalar una versión nueva), recupera lo que tenías elegido
  if (saved && saved.game && byId.has(saved.pid)) Object.assign(st, saved);
  if (!["live", "player", "game", "rend", "odds"].includes(st.tab)) st.tab = "player";   // pestañas que ya no existen
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify(st)));
  setupSearch();
  renderAll();
  abrirTab();
  liveStarters();
  liveScoreboard().then((c) => {
    // Con un partido en juego la app abre directo en "En vivo"
    if (!st.tocado && !(saved && saved.game) && vvLiveGames().length) { st.tab = "live"; renderAll(); return; }
    if (c && st.tab !== "player") { const y = window.scrollY; renderAll(); window.scrollTo(0, y); }
  });
  // Cada minuto mientras haya partidos en juego o por empezar; si no, cada 3 minutos
  const typing = escribiendo;
  let pend = false;   // hubo datos nuevos mientras elegía: se dibujan en cuanto termina
  const rerender = () => { if (typing()) { pend = true; return; } pend = false; const y = window.scrollY; renderAll(); window.scrollTo(0, y); };
  const liveWindow = () => (D.today || []).some((g) => { const t = Date.parse(g.utc), lb = liveBox[g.id]; return t && Date.now() > t - 40 * 6e4 && Date.now() < t + 4 * 36e5 && !(g.done || (lb && lb.done)); });
  let busy = false, lastRefresh = Date.now();
  // Versión de la app: si se publicó una nueva, se recarga sola (sin perder lo que tenías elegido)
  // La versión va escrita dentro de app.js: así se nota si el teléfono tomó un app.js viejo de su memoria
  const myVer = APP_VER;
  const verOf = async () => { try { const r = await fetch("sw.js?v=" + Date.now(), { cache: "no-store" }); const m = r.ok && (await r.text()).match(/propsnba-v\d+/); return m ? m[0] : null; } catch (e) { return null; } };
  const newVersion = async () => {
    const v = await verOf();
    if (!v || v === myVer || typing()) return false;
    let tries = 0; try { tries = +(sessionStorage.getItem("propsnba-try-" + v) || 0); sessionStorage.setItem("propsnba-try-" + v, tries + 1); } catch (e) { /* sin almacenamiento */ }
    if (tries >= 3) return false;                       // no recargar sin fin si el servidor aún no la entrega
    try { const c = await caches.keys(); await Promise.all(c.map((k) => caches.delete(k))); } catch (e) { /* sin caché */ }
    try { sessionStorage.setItem("propsnba-st", JSON.stringify({ tab: st.tab, game: st.game, pid: st.pid, stat: st.stat, n: st.n, team: st.team })); } catch (e) { /* sin almacenamiento */ }
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
    if (reg) { try { await reg.update(); } catch (e) { /* sigue */ } }
    location.reload();
    return true;
  };
  // quick: solo ESPN en vivo (marcador y box score), sin pedir los archivos de GitHub
  const refresh = async (force, quick) => {
    if (busy) return;
    busy = true;
    try {
      if (!quick && await newVersion()) return;       // hay versión nueva de la app: se recarga sola
      const sbChanged = await liveScoreboard();
      liveStarters();
      let ch = false, odds = false;
      if (!quick && await loadLive()) { ch = st.tab !== "player"; odds = true; }
      else if (quick && await loadVivo()) { ch = st.tab !== "player"; odds = true; }
      if (!quick && await loadResults()) ch = true;
      lastRefresh = Date.now();
      showUpdated();
      if ((ch || sbChanged || force) && st.tab !== "player") rerender();
      else if (sbChanged && st.tab === "player" && !odds && !typing()) renderResult();   // props en vivo
      else if (odds && st.tab === "player" && !typing()) {
        // Props: si la línea es la de DraftKings (no la escribiste tú), sigue a la línea principal nueva
        const before = st.line;
        const pl0 = player(), g0 = pl0 && gameOf(pl0.t), bk0 = bookOf(st.pid, st.stat);
        const started0 = g0 && g0.utc && Date.parse(g0.utc) <= Date.now();   // ya empezó: se queda la línea de antes del partido
        if (st.lineAuto && st.oddsAuto && bk0 && bk0.main && !started0) autoLine();
        else if (st.oddsAuto) syncOdds();   // tu línea: si DraftKings la tiene, su cuota se actualiza sola
        if (st.line !== before) rerender(); else renderResult();
      }
    } finally { busy = false; }
  };
  // Cada 20 s con partidos en vivo: ESPN y la VPS. Lo demás, cada minuto.
  // En segundo plano: una vez por minuto y solo si hay partido en juego (Android puede pausarla; al volver se actualiza al momento).
  // Si estás viendo NFL o Colegial, la NBA no gasta datos.
  const anyLive = () => (D && D.today || []).some((g) => { const t = Date.parse(g.utc); return isFinite(t) && t <= Date.now() && Date.now() - t < 4 * 36e5 && !g.done && !(liveBox[g.id] && liveBox[g.id].done); });
  const enNBA = () => { try { const l = localStorage.getItem("pr_lg"); return !l || l === "nba"; } catch (e) { return true; } };
  let lastFull = Date.now();
  setInterval(() => {
    const full = Date.now() - lastFull > 55 * 1000;
    if (document.hidden) { if (enNBA() && anyLive() && Date.now() - lastRefresh > 55 * 1000) refresh(false, true); return; }
    if (!enNBA()) { if (full) { lastFull = Date.now(); newVersion(); } return; }
    if (full) { lastFull = Date.now(); refresh(false); }
    else if (anyLive()) refresh(false, true);
  }, 20 * 1000);
  // Marcador rápido: cada 5 s mientras ves En vivo (menos de 1 KB cada vez)
  let rapidoOcupado = false;
  const pulso = async () => {
    if (rapidoOcupado || document.hidden || st.tab !== "live" || !enNBA() || !anyLive()) return;
    rapidoOcupado = true;
    try { if (await marcadorRapido()) pend = true; if (pend && st.tab === "live" && !typing()) { pend = false; const y = window.scrollY; renderVivo(); window.scrollTo(0, y); } } finally { rapidoOcupado = false; }
  };
  setInterval(pulso, 5000); setInterval(() => vvRapido().pulso(), 2000); setInterval(vvPinta, 1000);
  const bNBA = document.querySelector('#lgSw [data-lg="nba"]');
  if (bNBA) bNBA.addEventListener("click", () => { if (Date.now() - lastRefresh > 20 * 1000) refresh(true); });
  // Al volver a la app (desde otra app, al desbloquear el celular o al cambiar de pestaña): actualizar ya
  const onBack = () => { pulso(); if (!document.hidden) vvRapido().ya(); if (!document.hidden && enNBA() && Date.now() - lastRefresh > 20 * 1000) refresh(true); };
  document.addEventListener("visibilitychange", onBack);
  window.addEventListener("pageshow", onBack);
  window.addEventListener("focus", onBack);
  window.addEventListener("online", onBack);
}

// Datos en vivo de la VPS (DraftKings vía ESPN y Kalshi cada ~15 s). Si no responde en 4 s, se usa GitHub.
const VIVO_URL = "https://api.cubehero.us/titulares.json";
let vivoOk = 0, lastLV = 0;   // lastLV: hora del último titulares.json usado (GitHub o VPS)
async function loadVivo() {
  try {
    const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
    const to = ac ? setTimeout(() => ac.abort(), 4000) : null;
    const r = await fetch(VIVO_URL + "?t=" + Date.now(), { cache: "no-store", signal: ac ? ac.signal : undefined });
    if (to) clearTimeout(to);
    if (!r.ok) return false;
    const LV = await r.json();
    if (!LV || !LV.updated || Date.parse(LV.updated) <= lastLV) return false;
    PNCore.mergeLive(D, LV); lastLV = Date.parse(LV.updated);
    vivoOk = Date.now();
    return true;
  } catch (e) { return false; }
}

// Revisión de GitHub (cada minuto los días de partido): titulares, lesiones, líneas, cuotas e historial
async function loadLive() {
  let ok = await loadVivo();
  // Con la VPS al día no hace falta bajar la copia de GitHub (son los mismos datos)
  if (!lastLV || Date.now() - lastLV > 90000) {
    try {
      const r2 = await fetch("data/titulares.json?h=" + Math.floor(Date.now() / 120000), { cache: "no-store" });
      if (r2.ok) { const LV = await r2.json(); if (!(LV.updated && Date.parse(LV.updated) < lastLV)) { PNCore.mergeLive(D, LV); lastLV = Math.max(lastLV, Date.parse(LV.updated) || 0); } ok = true; }
    } catch (e) { /* sin conexión: se queda lo que ya había */ }
  }
  if (await loadExtra()) ok = true;
  return ok;
}
// Archivos grandes: solo cuando se abre la pestaña que los usa (historial de cuotas: Partido y Odds · aciertos: Partido y Rendimiento)
const EXTRA = { oddsHist: { f: "data/odds_hist.json", tabs: ["game", "odds"], t: 0 }, aciertos: { f: "data/aciertos.json", tabs: ["game", "rend", "live"], t: 0 } };
async function loadExtra() {
  let ch = false;
  for (const [k, x] of Object.entries(EXTRA)) {
    if (!x.tabs.includes(st.tab) || Date.now() - x.t < (k === "aciertos" ? 300000 : 55000)) continue;
    const t0 = x.t; x.t = Date.now();
    try { const r = await fetch(x.f + "?h=" + Math.floor(Date.now() / 60000), { cache: "no-store" }); if (!r.ok) throw new Error(r.status); const j = await r.json(); if (j && typeof j.games === "object") { D[k] = j; ch = true; } } catch (e) { x.t = t0; }
  }
  return ch;
}
async function abrirTab() { if (await loadExtra() && !escribiendo()) { const y = window.scrollY; renderAll(); window.scrollTo(0, y); } }

// Estadísticas en vivo que guarda la revisión de GitHub (data/resultados.json)
async function loadResults() {
  try {
    const r = await fetch("data/resultados.json?h=" + Math.floor(Date.now() / 120000), { cache: "no-store" });
    if (!r.ok) return false;
    const j = await r.json();
    let ch = false;
    D.resUpdated = j.updated;
    Object.entries(j.games || {}).forEach(([gid, g]) => {
      const cur = liveBox[gid];
      if (cur && cur.done && !g.done) return;
      const ps = {};
      Object.entries(g.ps || {}).forEach(([pid, v]) => { ps[+pid] = [0, "", 0, ...v]; });
      const pv = liveBox[gid];
      liveBox[gid] = pv && pv.boxDone ? { ...pv, done: true } : { ...(pv || {}), done: !!g.done || !!(pv && pv.done), state: pv && pv.done ? pv.state : g.state, ps };
      if (g.half) { D.half = D.half || {}; D.half[gid] = g.half; }
      ch = true;
    });
    return ch;
  } catch (e) { return false; }
}

// Qué tan avanzado va un partido, para quedarse siempre con la fuente más adelantada (ESPN directo, la VPS o la página del partido)
const avance = (x) => { if (!x) return -1; if (x.done || x.state === "post") return 1e6; const k = x.clk || {}; return x.state === "in" && k.p > 0 ? k.p * 1000 + (k.p > 4 ? 300 : 720) - Math.round(clkMin(k.c) * 60) : 0; };
// Guarda el marcador si no es más viejo que el que ya se tenía. Regresa true si algo cambió
function ponMarcador(id, n) {
  const prev = liveBox[id] || { ps: {} };
  if (avance(n) < avance(prev)) return false;
  const v = (x) => JSON.stringify([x.state, !!x.done, x.clk || null, x.tname || ""]), ch = v(n) !== v(prev), kk = (x) => (x.clk ? x.clk.p + "|" + x.clk.c : "");
  liveBox[id] = { ...prev, ...n, done: !!n.done || !!prev.done, lq: n.lq && (n.lq.h || []).length ? n.lq : prev.lq, t: Date.now(), ckT: kk(n) !== kk(prev) ? Date.now() : prev.ckT };
  return ch;
}
// Marcador de la VPS: el rápido (nba_marcador.json, cada 5 s) o el que viene dentro de titulares.json
let rapidoT = 0;
async function marcadorRapido() {
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), 4000) : null;
  try {
    const r = await fetch("https://api.cubehero.us/nba_marcador.json?t=" + Date.now(), { cache: "no-store", signal: ac ? ac.signal : undefined });
    if (!r.ok) return false;
    const j = await r.json(); if (!j || Date.now() - Date.parse(j.updated) > 90000) return false;
    rapidoT = Date.now(); return marcadorVPS(j.marcador);
  } catch (e) { return false; } finally { if (to) clearTimeout(to); }
}
function marcadorVPS(M) {
  let ch = false; const T = M || (lastLV && Date.now() - lastLV < 5 * 60000);
  if (T) Object.entries(M || D.marcador || {}).forEach(([id, m]) => { if (ponMarcador(id, { state: m.s, done: m.s === "post", clk: { p: m.p, c: m.c, h: m.h, a: m.a }, tname: m.n, lq: { h: m.qh || [], a: m.qa || [] } })) ch = true; });
  return ch;
}
// ESPN con tiempo límite y sin copias viejas guardadas en el camino
async function espn(ruta) {
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), 8000) : null;
  try { return await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/${ruta}&_=${Date.now()}`, { cache: "no-store", signal: ac ? ac.signal : undefined }); } finally { if (to) clearTimeout(to); }
}
// Marcador de toda la jornada: ESPN directo, con la VPS y la página del partido de respaldo
async function liveScoreboard() {
  const [a, b0] = await Promise.all([espnScoreboard(), marcadorRapido()]), b = marcadorVPS() || b0;
  let c = false;
  const g = st.game && (D.today || []).find((x) => x.home === st.game.home && x.away === st.game.away), lb = g && liveBox[g.id];
  // Ya debió empezar y ninguna fuente lo da en juego: se pregunta a la página del partido
  if (g && started(g) && Date.now() - Date.parse(g.utc) < 4 * 36e5 && avance(lb) <= 0) { const x = await fetchBox(g.id); if (x && x.state && x.state !== "pre" && x.clk) { c = ponMarcador(g.id, { state: x.state, done: x.done, clk: x.clk, tname: x.tname, lq: x.lq }); liveBox[g.id] = { ...liveBox[g.id], ps: x.ps, oc: x.oc || liveBox[g.id].oc }; } }
  return a || b || c;
}
async function espnScoreboard() {
  const today = D.today || [];
  if (!today.length) return false;
  try {
    const day = ymdET(today[0].utc);
    const r = await espn(`scoreboard?dates=${day}`);
    if (!r.ok) return false;
    const j = await r.json();
    let ch = false;
    const sel = st.game && today.find((g) => g.home === st.game.home && g.away === st.game.away);
    for (const e of j.events || []) {
      const stt = ((e.status || {}).type) || {};
      const done = !!stt.completed, state = stt.state, prev = liveBox[e.id] || { ps: {} };
      // Reloj y marcador (para las props en vivo)
      const comp = ((e.competitions || [])[0] || {}), cs = comp.competitors || [], est = e.status || {};
      const sc = (ha) => { const c = cs.find((x) => x.homeAway === ha); return c ? +c.score || 0 : null; };
      const lqs = (ha) => ((cs.find((x) => x.homeAway === ha) || {}).linescores || []).map((q) => +(q.value != null ? q.value : q.displayValue) || 0);
      const clk = { p: +est.period || 0, c: String(est.displayClock || ""), h: sc("home"), a: sc("away") };
      if (ponMarcador(e.id, { state, done, clk, tname: stt.name || "", lq: { h: lqs("home"), a: lqs("away") } })) ch = true;
      if (st.tab === "live" && state === "in") ch = true;
      // Al terminar (o en juego) el partido que estás viendo, sus estadísticas también se bajan al momento
      if (sel && sel.id === e.id && (state === "in" || (done && !prev.boxDone))) {
        const b = await fetchBox(e.id);
        if (b) { liveBox[e.id] = { ...liveBox[e.id], ps: b.ps, oc: b.oc || liveBox[e.id].oc, clk: liveBox[e.id].clk && liveBox[e.id].clk.p ? liveBox[e.id].clk : b.clk || liveBox[e.id].clk, boxDone: b.done }; ch = true; }
      }
    }
    return ch;
  } catch (e) { return false; }
}
// Reloj y marcador desde la página del partido (por si el marcador general todavía no llega)
function hdrClk(d) {
  const c = (((d.header || {}).competitions || [])[0]) || {}, s = c.status || {}, cs = c.competitors || [];
  const sc = (ha) => { const x = cs.find((y) => y.homeAway === ha); return x ? +x.score || 0 : null; };
  return s.period ? { p: +s.period || 0, c: String(s.displayClock || ""), h: sc("home"), a: sc("away") } : null;
}
function hdrLq(d) {
  const cs = ((((d.header || {}).competitions || [])[0]) || {}).competitors || [], q = (ha) => ((cs.find((y) => y.homeAway === ha) || {}).linescores || []).map((x) => +(x.value != null ? x.value : x.displayValue) || 0);
  return { h: q("home"), a: q("away") };
}
async function fetchBox(id) {
  try {
    const r = await espn(`summary?event=${id}`);
    if (!r.ok) return null;
    const d = await r.json();
    const stt = ((((d.header || {}).competitions || [])[0] || {}).status || {}).type || {};
    const ps = {};
    ((d.boxscore || {}).players || []).forEach((side) => {
      const b = (side.statistics || [])[0] || {}, lab = b.labels || [];
      const ix = (k) => lab.indexOf(k);
      (b.athletes || []).forEach((at) => {
        const v = at.stats || [];
        if (!v.length || at.didNotPlay) return;
        const n = (k) => { const i = ix(k); return i < 0 ? 0 : parseFloat(String(v[i]).split("-")[0]) || 0; };
        ps[+(at.athlete || {}).id] = [0, "", 0, n("MIN"), n("PTS"), n("REB"), n("AST"), n("3PT"), n("STL"), n("BLK"), n("PF"), String(ix("FG") < 0 ? "" : v[ix("FG")])];
      });
    });
    // En la cancha o en la banca: titulares al inicio + cada cambio de la jugada a jugada ("X enters the game for Y")
    const oc = {}, nameId = {};
    ((d.boxscore || {}).players || []).forEach((side) => (((side.statistics || [])[0] || {}).athletes || []).forEach((at) => {
      const a = at.athlete || {}, id = +a.id; if (!id) return;
      [a.displayName, a.shortName].filter(Boolean).forEach((nm) => { nameId[String(nm).toLowerCase()] = id; });
      if (at.starter) oc[id] = [1, 1, "12:00"];
    }));
    let subs = 0;
    (d.plays || []).forEach((pl) => {
      const tx = String(pl.text || ""), mt = /^(.+?) enters the game for (.+?)\.?$/i.exec(tx.trim());
      if (!mt && !/substitution/i.test(((pl.type || {}).text) || "")) return;
      const pp = (pl.participants || []).map((x) => +((x.athlete || {}).id));
      const inId = (mt && nameId[mt[1].toLowerCase()]) || pp[0], outId = (mt && nameId[mt[2].toLowerCase()]) || pp[1];
      const per = +((pl.period || {}).number) || 0, clk = String(((pl.clock || {}).displayValue) || "");
      if (inId) oc[inId] = [1, per, clk];
      if (outId) oc[outId] = [0, per, clk];
      subs++;
    });
    return { done: !!stt.completed, state: stt.state, ps, oc: subs || Object.keys(oc).length ? oc : null, clk: hdrClk(d), tname: stt.name || "", lq: hdrLq(d) };
  } catch (e) { return null; }
}

// Titulares en vivo desde el celular/PC: se piden directo a ESPN cuando falta poco para cada partido
// (no depende de la revisión de GitHub, que a veces se retrasa)
let liveBusy = false;
async function liveStarters() {
  if (liveBusy || !D || !D.today) return;
  liveBusy = true;
  const https = (u) => String(u || "").replace(/^http:/, "https:");
  const get = async (u) => { const r = await fetch(https(u), { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.json(); };
  let changed = false;
  try {
    for (const g of D.today) {
      const t0 = Date.parse(g.utc), mins = (t0 - Date.now()) / 60000;
      if (!(mins <= 75 && mins >= -20) || !g.id) continue;
      const have = D.starters[g.id] || {};
      if (have[g.home] && have[g.away]) continue;
      const base = `https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${g.id}/competitions/${g.id}/competitors`;
      try {
        const list = await get(base);
        for (const it of list.items || []) {
          const c = it.$ref ? await get(it.$ref) : it;
          const team = c.homeAway === "home" ? g.home : c.homeAway === "away" ? g.away : null;
          if (!team || have[team]) continue;
          const ros = await get((c.roster && c.roster.$ref) || `${base}/${c.id}/roster`);
          const ids = (ros.entries || ros.items || []).filter((e) => e.starter).map((e) => +(e.playerId || String((e.athlete || {}).$ref || "").split("/").pop().split("?")[0])).filter(Boolean);
          if (ids.length >= 5) { have[team] = ids.slice(0, 5); changed = true; }
        }
        if (Object.keys(have).length) D.starters[g.id] = have;
      } catch (e) { /* ESPN no respondió: se queda lo de la revisión de GitHub */ }
    }
  } finally { liveBusy = false; }
  if (changed) {
    D.liveUpdated = new Date().toISOString();
    const y = window.scrollY;
    if (!escribiendo()) { renderAll(); window.scrollTo(0, y); }
  }
}

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready((d) => start(d || {}));
else {
  // Tras recargarse sola por una versión nueva, vuelve a lo que tenías elegido
  let prev = null;
  try { prev = JSON.parse(sessionStorage.getItem("propsnba-st") || "null"); sessionStorage.removeItem("propsnba-st"); } catch (e) { /* sin almacenamiento */ }
  start((hot && hot.data) || prev || {});
}
