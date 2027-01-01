const APP_VER = "propsnba-v268";
// La cuota la puso la reserva (SX Bet) porque DraftKings no la traía
const sxq = (L, k) => (((L && L.sx) || []).includes(k) ? "SX Bet" : "");
// Última actualización de cada fuente: [[nombre, hora, minutos para ponerse naranja]]. false en vez de minutos: sin color (ya no hay nada que actualizar)
// Sin precio real de ninguna casa: la cuota que hay que pedir según nuestro % (pct de 1 a 99, redondeada hacia arriba)
const minCuota = (pct) => Math.max(1.01, Math.ceil(1e4 / pct - 1e-9) / 100).toFixed(2), pideCuota = (pct) => `<span class="pide">pide <b>${minCuota(pct)}</b> o más</span>`;
const franja = (F) => `<div class="srow">${F.map(([n, t, lim = 30]) => {
  const x = typeof t === "string" ? Date.parse(t) : t, m = x ? (Date.now() - x) / 6e4 : null, d = new Date(x || 0);
  const h = m == null ? "—" : m > 1200 ? d.toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }).replace(/\s*[ap]\.?\s*m\.?$/i, "");
  return `<div class="src"><b>${h}</b><span>${n}</span><i class="${m == null || lim === false ? "na" : m > 60 ? "lo" : m > lim ? "md" : "ok"}"></i></div>`;
}).join("")}</div><div class="slg"><span><i class="ok"></i>Al día</span><span><i class="md"></i>Más de 30 min</span><span><i class="lo"></i>Más de 1 hora</span></div>`;
/* Props NBA — lógica de la app (PC y celular)
 * Lee data/nba.json (lo genera scripts/update_data.py) y calcula todo en el navegador.
 * Partido guardado: [fecha, rival, local(1/0), minutos, PTS, REB, AST, TRIPLES, ROBOS, TAPONES]
 */

/* Props NBA · Base: estado, utilidades, núcleo (core.js), lesiones y partido/jugador actual. */
"use strict";


// ---------- Tipos de apuesta ----------
const STATS = PNCore.STATS;
const POS_NAME = { G: "bases", F: "aleros", C: "pivots" };
const N_OPTIONS = [5, 10, 15, 20];

// ---------- Estado ----------
let D = null;            // datos
let byId = new Map();    // jugadores por id
let byTeam = new Map();  // jugadores por equipo
const st = {
  game: null,        // {home, away, utc}
  manual: false,     // partido elegido a mano
  team: null,        // equipo del jugador
  pid: null,
  stat: "PTS",
  line: "",
  lineAuto: true,
  oOver: "",
  oUnder: "",
  oddsOpen: false,
  oddsAuto: true,
  tab: "player",
  hTab: "G", hSel: null, aiN: 10,
  tLine: "",
  showAll: false,
  n: 10,
  filter: "all",     // all | h2h | others
};

const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");
const searchEl = $("#searchBox");

// ---------- Utilidades ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const avg = (a) => (a.length ? sum(a) / a.length : 0);
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const statDef = () => STATS.find((s) => s.k === st.stat);
// Explicación escondida: solo se ve si la abres
const info = (html, label = "¿Cómo se calcula?") => `<details class="info"><summary><i aria-hidden="true">i</i>${label}</summary><div>${html}</div></details>`;
const chip = (k, v, cls = "") => `<span class="pill ${cls}">${k} <b>${v}</b></span>`;
const val = (g, sd = statDef()) => sd.idx.reduce((t, i) => t + (g[4 + i] || 0), 0);
const teamName = (a) => (D.teams[a] && D.teams[a].short) || a;
const initials = (n) => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const gDate = (d) => { const s = String(d); return `${+s.slice(6, 8)}/${+s.slice(4, 6)}`; };


// ---------- Núcleo de cálculo (core.js): los mismos modelos que usa GitHub ----------
const C = PNCore.create({ D: () => D, byTeam: () => byTeam, injOf: (pid) => injOf(pid) });
const { erf, Phi, invPhi, fair, interp, median, kMarginPts, pRange, cal, calSym, CAL, injInfo, ymdET, W_CASINO, PROP_W_MKT, PROP_NOMKT, MIN_LINE } = C;
const { model, teamDates, pValue, missing, gamePredict, kalshiOf, casinoCenter, casinoCenterDK, perMin, oddsRead } = C;

function parseOdds(s) {
  if (s == null) return null;
  const x = parseFloat(String(s).trim().replace(",", "."));
  if (!isFinite(x)) return null;
  if (Math.abs(x) >= 100) return x > 0 ? 1 + x / 100 : 1 + 100 / Math.abs(x);
  if (x > 1 && x < 50) return x;
  return null;
}
const toAmerican = (dec) => (dec >= 2 ? "+" + Math.round((dec - 1) * 100) : "-" + Math.round(100 / (dec - 1)));
const fmtDec = (d) => d.toFixed(2);


// ---------- Lesiones ----------
const PART_ES = { knee: "rodilla", ankle: "tobillo", hamstring: "isquiotibial", back: "espalda", foot: "pie", hip: "cadera",
  calf: "pantorrilla", achilles: "Aquiles", shoulder: "hombro", wrist: "muñeca", groin: "ingle", illness: "enfermedad",
  rest: "descanso", concussion: "conmoción", hand: "mano", finger: "dedo", thumb: "pulgar", toe: "dedo del pie",
  elbow: "codo", quad: "cuádriceps", quadriceps: "cuádriceps", neck: "cuello", personal: "motivo personal", suspension: "suspensión",
  oblique: "oblicuo", abdomen: "abdomen", chest: "pecho", leg: "pierna", shin: "espinilla", heel: "talón", face: "cara",
  nose: "nariz", eye: "ojo", head: "cabeza", rib: "costilla", ribs: "costillas", pelvis: "pelvis", lower: "baja", "lower leg": "pierna",
  "not injury related": "sin lesión", "g league": "Liga G", "g league two-way": "Liga G", "two-way": "Liga G", conditioning: "acondicionamiento" };
Object.assign(PART_ES, { adductor: "aductor", reconditioning: "reacondicionamiento", trade: "traspaso", "trade pending": "traspaso pendiente" });
const partEs = (p) => {
  if (!p) return "";
  const k = p.toLowerCase();
  if (PART_ES[k]) return PART_ES[k];
  const hit = Object.keys(PART_ES).find((w) => w.length > 3 && k.includes(w));
  return hit ? PART_ES[hit] : p;
};
const injOf = (pid) => (D.injById && D.injById.get(pid)) || null;
const isOut = (p) => { const i = injOf(p.id); return !!i && injInfo(i).lvl === "out"; };
function photo(id, name, cls) {
  const img = id ? `<img src="https://a.espncdn.com/i/headshots/nba/players/full/${id}.png" alt="" loading="lazy" onload="this.style.background='#E9ECF0'" onerror="this.remove()">` : "";
  return `<span class="${cls}" aria-hidden="true">${esc(initials(name))}${img}</span>`;
}
function agoTxt(iso) {
  const t = new Date(iso); if (isNaN(t)) return "";
  const h = (Date.now() - t) / 36e5;
  return h < 1 ? "hace menos de 1 h" : h < 24 ? `hace ${Math.round(h)} h` : t.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}


// ---------- Partido / jugador actual ----------
const opp = () => (st.team === st.game.home ? st.game.away : st.game.home);
const isHome = () => st.team === st.game.home;
const player = () => byId.get(st.pid);

// Jugadores sin jugar en los últimos 10 días (lesionados, etc.) van al final de la lista
const lastDate = (p) => (p.g.length ? p.g[p.g.length - 1][0] : 0);
const daysBetween = (a, b) => (Date.UTC(+String(b).slice(0, 4), +String(b).slice(4, 6) - 1, +String(b).slice(6, 8)) - Date.UTC(+String(a).slice(0, 4), +String(a).slice(4, 6) - 1, +String(a).slice(6, 8))) / 864e5;
// Titulares confirmados: "yes" | "no" | null (todavía no salen)
const gameOf = (t) => (D.today || []).find((g) => g.home === t || g.away === t);
function starterOf(p) {
  const g = gameOf(p.t), s = g && D.starters[g.id];
  if (!s || !s[p.t]) return null;
  return s[p.t].includes(p.id) ? "yes" : "no";
}
const usualStarter = (p) => avg(p.g.slice(-10).map((g) => g[3])) >= 24;
function starterTag(p) {
  const s = starterOf(p);
  if (s === "yes") return `<i class="inj ok">Titular ✅</i> `;
  if (s === "no" && usualStarter(p)) return `<i class="inj dtd">Titular ❌</i> `;
  return "";
}
const inactive = (p) => daysBetween(lastDate(p), D.latest) > 10;
function teamPlayers(team) {
  const mins = (p) => avg(p.g.slice(-10).map((g) => g[3]));
  return (byTeam.get(team) || []).slice().sort((a, b) => ((inactive(a) || isOut(a)) - (inactive(b) || isOut(b))) || (mins(b) - mins(a)));
}

// Momios de la casa (DraftKings, publicados por ESPN): main = [línea, MÁS, MENOS], alt = [[línea, MÁS], ...]
const bookOf = (pid, k) => (D.odds && D.odds[String(pid)] && D.odds[String(pid)][k]) || null;
function bookAt(pid, k, line) {
  const b = bookOf(pid, k);
  if (!b) return null;
  if (b.main && Math.abs(b.main[0] - line) < 0.01) return { over: b.main[1], under: b.main[2] };
  const al = (b.alt || []).find((x) => Math.abs(x[0] - line) < 0.01);
  return al ? { over: al[1], under: null } : null;
}
function syncOdds() {
  if (!st.oddsAuto) return;
  const v = parseFloat(String(st.line).replace(",", "."));
  const o = isFinite(v) ? bookAt(st.pid, st.stat, v) : null;
  st.oOver = o && o.over ? o.over.toFixed(2) : "";
  st.oUnder = o && o.under ? o.under.toFixed(2) : "";
  const a1 = $("#oOver"), a2 = $("#oUnder");
  if (a1) a1.value = st.oOver;
  if (a2) a2.value = st.oUnder;
}
function autoLine() {
  const b = bookOf(st.pid, st.stat);
  st.lineAuto = true;
  st.oddsAuto = true;
  st.line = b && b.main ? b.main[0].toFixed(1) : suggestLine();
  syncOdds();
}

function suggestLine() {
  const p = player();
  if (!p) return "";
  const v = p.g.slice(-st.n).map((g) => val(g));
  if (!v.length) return "0.5";
  return (Math.floor(avg(v)) + 0.5).toFixed(1);
}

function setN(n) {
  st.n = n;
  if (st.lineAuto) autoLine();
  const y = window.scrollY;
  renderAll();
  window.scrollTo(0, y);
}

function setTeam(team) {
  st.team = team; st.showAll = false;
  const ps = teamPlayers(team);
  st.pid = ps.length ? ps[0].id : null;
  autoLine();
}

function setGame(g, manual) {
  if (!st.game || st.game.home !== g.home || st.game.away !== g.away) st.tLine = "";
  st.game = g; st.manual = !!manual;
  if (st.team !== g.home && st.team !== g.away) setTeam(g.away);
}

function selectPlayer(pid) {
  const p = byId.get(pid);
  if (!p) return;
  const t = p.t;
  if (!(st.game && (st.game.home === t || st.game.away === t))) {
    const g = (D.today || []).find((x) => x.home === t || x.away === t);
    if (g) setGame(g, false);
    else {
      const other = Object.keys(D.teams).find((a) => a !== t);
      setGame({ home: t, away: other }, true);
    }
  }
  st.team = t; st.pid = pid; autoLine();
  renderAll();
}

// ---------- Partidos en juego ----------
const liveBox = {};   // por partido: {state, done, clk: {p, c, h, a}, lq: {h, a}, ps, oc}
const started = (gm) => !!(gm && gm.utc && Date.parse(gm.utc) <= Date.now());
const ymdNear = (a, b) => Math.abs(Date.UTC(a / 1e4 | 0, (a / 100 | 0) % 100 - 1, a % 100) - Date.UTC(b / 1e4 | 0, (b / 100 | 0) % 100 - 1, b % 100)) <= 864e5;
// Ícono de Rendimiento (aro de avance), el mismo en toda la app
const RD_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" class="rdt" stroke-width="4"/><circle cx="12" cy="12" r="9" fill="none" stroke="#16A34A" stroke-width="4" stroke-linecap="round" stroke-dasharray="41 57" transform="rotate(-90 12 12)"/></svg>';
// ---- Menús desplegables: en vez de la ventana del teléfono se abre una lista de la app (el <select> sigue ahí y recibe su "change" de siempre) ----
let lista = null;                                   // { sel, box, t } de la lista abierta
function cerrarLista() { if (!lista) return; const l = lista; lista = null; l.box.remove(); l.sel.removeAttribute("aria-expanded"); const w = l.sel.closest(".nf-gsel"); if (w) w.classList.remove("ab"); }
function abrirLista(sel, teclado) {
  cerrarLista();
  const box = document.createElement("div"), fila = sel.closest(".nf-gsel"); box.className = "lst" + (fila ? "" : " flot"); box.setAttribute("role", "listbox");
  const una = (o) => {
    const b = document.createElement("button"), i = o.text.lastIndexOf(" · "), der = o.dataset.t || (i > 0 ? o.text.slice(i + 3) : ""), n = document.createElement("span");
    b.type = "button"; b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(o.selected)); b.disabled = o.disabled;
    n.textContent = i > 0 ? o.text.slice(0, i) : o.text; b.append(n);
    if (o.dataset.s) { const x = document.createElement("em"); x.textContent = o.dataset.s; n.append(x); }
    if (sel._foto) b.insertAdjacentHTML("afterbegin", sel._foto(o.value));                          // jugadores: su foto a la izquierda
    if (der) { const d = document.createElement("small"); d.textContent = der; if (/^(vivo|en vivo|desc|medio)/i.test(der)) d.className = "vv"; b.append(d); }
    b.addEventListener("click", (e) => { e.stopPropagation(); const cambia = sel.value !== o.value; cerrarLista(); if (cambia) { sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true })); } });
    return b;
  };
  [...sel.children].forEach((c) => { if (c.tagName === "OPTGROUP") { if (!c.children.length) return; const h = document.createElement("div"); h.className = "lsth"; h.textContent = c.label; box.append(h, ...[...c.children].map(una)); } else box.append(una(c)); });
  if (fila) { (fila.closest(".vvtop, .ftsel, .fthero") || fila).after(box); fila.classList.add("ab"); }                 // lista de partidos: a todo lo ancho, debajo
  else {                                                                                            // menús chicos: flotando junto al botón
    const r = sel.getBoundingClientRect(), an = document.documentElement.clientWidth; document.body.append(box);
    box.style.minWidth = Math.min(Math.max(r.width, 170), an - 24) + "px";
    box.style.left = Math.max(12, Math.min(r.left, an - 12 - box.offsetWidth)) + window.scrollX + "px";
    const abajo = window.innerHeight - r.bottom, sube = abajo < Math.min(box.offsetHeight, 260) && r.top > abajo;
    box.style.maxHeight = Math.max(160, (sube ? r.top : abajo) - 20) + "px"; box.style.top = (sube ? r.top - 6 - box.offsetHeight : r.bottom + 6) + window.scrollY + "px";
  }
  sel.setAttribute("aria-expanded", "true"); lista = { sel, box, t: Date.now() };
  const act = box.querySelector('[aria-selected="true"]') || box.querySelector("button"); if (act && !fila) box.scrollTop = act.offsetTop - 60; if (act && teclado) act.focus();
}
document.documentElement.classList.add("lstok");    // con esto el <select> no recibe el toque: lo recibe lo que lo rodea
document.addEventListener("click", (e) => {
  if (lista && lista.box.contains(e.target)) return;
  const abierta = lista && lista.sel, lb = e.target.closest && e.target.closest("label");
  const s = [...document.querySelectorAll("select")].find((x) => { if (x === e.target) return true; if (!e.target.contains(x)) return false; if (lb && lb.contains(x)) return true; const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; })
    || (lb && lb.querySelector("select"));
  cerrarLista(); if (!s || s.disabled) return;
  e.preventDefault(); e.stopPropagation(); if (s !== abierta) abrirLista(s);
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && lista) { const s = lista.sel; cerrarLista(); s.focus(); return; }
  if (e.target.tagName === "SELECT" && (e.key === "Enter" || e.key === " " || (e.altKey && e.key === "ArrowDown"))) { e.preventDefault(); abrirLista(e.target, true); }
  else if (lista && lista.box.contains(e.target) && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const b = [...lista.box.querySelectorAll("button")], i = b.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1); if (b[i]) b[i].focus(); }
}, true);
// ---- Marcador rápido (NBA, NFL y Colegial): el partido que estás viendo, directo de ESPN cada 2 s (unos 3 KB)
const ligaVista = () => { try { return localStorage.getItem("pr_lg") || "nba"; } catch (e) { return "nba"; } };
let espnOtra = false;      // si una dirección de ESPN no contesta, se queda con la otra
async function espnEvento(ruta, id) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(`https://site.${espnOtra ? "web." : ""}api.espn.com/apis/site/v2/sports/${ruta}/scoreboard/${id}?_=${Date.now()}`, { cache: "no-store", signal: ctl.signal }); if (!r.ok) throw 0;
    const x = await r.json(), ev = x.events ? x.events[0] : x, c = ((ev || {}).competitions || [])[0]; if (!c) return null;
    const s = c.status || ev.status || {}, ty = s.type || {}, S = {}; (c.competitors || []).forEach((k) => { S[k.homeAway] = k; }); if (!S.home || !S.away || !ty.state || ty.state === "pre") return null;
    const lq = (k) => (k.linescores || []).map((q) => +(q.value != null ? q.value : q.displayValue) || 0), lp = (c.situation || {}).lastPlay || {};
    return { ev, state: ty.state, done: !!ty.completed, sh: +S.home.score || 0, sa: +S.away.score || 0, period: +s.period || 0, clock: String(s.displayClock || ""), tname: ty.name || "", detail: ty.shortDetail || "", lq: { h: lq(S.home), a: lq(S.away) }, lp: String((lp.type || {}).text || lp.text || "") + (/ makes /.test(lp.text || "") ? " makes" : "") };
  } catch (e) { espnOtra = !espnOtra; return null; } finally { clearTimeout(tm); }
}
// o = { juego() → partido a pedir o null, pide(g) → true si llegó }. Si falla 4 veces seguidas insiste cada 6 s y mientras siguen los datos de la VPS
function rapido(o) {
  let ocupado = false, pausa = 0, fallos = 0;
  const R = { txt: () => (fallos < 4 ? "act. cada 2 s" : "reconectando…"), mal: () => fallos >= 4, ya() { fallos = pausa = 0; R.pulso(); },
    async pulso() {
      const g = !document.hidden && !ocupado && Date.now() > pausa ? o.juego() : null; if (!g) return;
      ocupado = true; try { if (await o.pide(g)) fallos = 0; else if (++fallos >= 4) pausa = Date.now() + 6e3; } finally { ocupado = false; }
    } };
  return R;
}
// Reloj corrido en básquet: ESPN solo manda la hora en cada jugada (salta 10 s en promedio, a veces 25). Entre jugadas corre solo, segundo a segundo,
// y se detiene en faltas, tiempos fuera, balones perdidos y tiros libres. Es solo para la vista: el análisis usa el reloj de ESPN
// r = { lp: última jugada, dT: último dato, ckT: cuándo cambió la hora }, p: periodo, b: segundos según ESPN, fin: último tramo, donde la canasta también lo detiene
const PARA_RELOJ = /foul|time ?out|turnover|free ?throw|dead ball|end |violation|jump ?ball|not available|review|challenge|subst|bounds|delay|eject/i;
function relojCorre(r, p, b, fin) {
  const corre = !!r.lp && b > 0 && Date.now() - (r.dT || 0) < 15e3 && !PARA_RELOJ.test(r.lp) && !(fin && /makes/.test(r.lp));
  if (corre && (!r.corria || !r.ckT)) r.ckT = Date.now(); r.corria = corre;      // se reanudó: cuenta desde ahora
  const x = corre ? Math.max(1, b - Math.min(25, Math.floor((Date.now() - r.ckT) / 1000))) : b, m = r.ckM;
  if (corre && m && m.p === p && x > m.v && x - m.v <= 8 && Date.now() - m.t < 12e3) return m.v;      // nos adelantamos un poco: espera, no retrocede
  if (!m || m.p !== p || m.v !== x) r.ckM = { p, v: x, t: Date.now() }; return x;
}
const minSeg = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
const ponTxt = (id, t) => { const s = document.getElementById(id); if (s && s.textContent !== t) s.textContent = t; };
// ¿Está escribiendo o eligiendo en una lista? Mientras tanto no se redibuja la pantalla (con la lista abierta, 30 s como máximo: el marcador en vivo no puede quedarse detenido)
const escribiendo = () => {
  if (lista) { if (lista.sel.isConnected && Date.now() - lista.t < 30000) return true; cerrarLista(); }
  const a = document.activeElement; return !!a && /INPUT|TEXTAREA/.test(a.tagName);
};
// Siempre en vertical en el celular (app instalada). La computadora no se toca; donde el teléfono no lo permite, no pasa nada
// Datos de una liga al día: al volver a ella (desde otra liga o desde otra app) y cada 4 min mientras la ves. Si falla, lo intenta otra vez a los 30 s
// o = { on() → ¿se está viendo?, t() → cuándo se cargó, carga(), pinta() }
const recargador = (o) => { let ocupado = false; const f = async (ms = 12e4) => {
  if (ocupado || document.hidden || !o.on() || Date.now() - o.t() < ms || escribiendo()) return;
  ocupado = true; try { await o.carga(); if (o.on()) o.pinta(); } catch (e) { /* se intenta otra vez */ } finally { ocupado = false; }
}; setInterval(() => f(24e4), 3e4); return f; };
const enVertical = () => { try { if (matchMedia("(display-mode: standalone)").matches && matchMedia("(pointer: coarse)").matches && screen.orientation && screen.orientation.lock) screen.orientation.lock("portrait").catch(() => {}); } catch (e) { /* no se puede en este teléfono */ } };
enVertical(); document.addEventListener("visibilitychange", () => { if (!document.hidden) enVertical(); });
