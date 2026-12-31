/* Pick&Roll · Sección NFL (independiente de la NBA).
 * Lee data/nfl.json (scripts/nfl/update_nfl.py) y, durante los partidos, el marcador de ESPN.
 * Pestañas: En vivo | Análisis IA (Partido · Props · Rendimiento) | Odds.
 */
"use strict";
(function () {
  const LG_KEY = "pr_lg";
  const ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
  const SH = [0.19, 0.31, 0.20, 0.30];            // reparto normal de puntos por cuarto en la NFL
  const $ = (s, el = document) => el.querySelector(s);
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const pc = (p) => Math.round(p * 100);
  const erf = (x) => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const poisOver = (lam, x) => { if (lam <= 0) return 0; const k = Math.floor(x); let c = 0, t = Math.exp(-lam); for (let i = 0; i <= k; i++) { c += t; t *= lam / (i + 1); } return Math.max(0, 1 - c); };

  const NBA_LOGO = '<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><circle cx="20" cy="20" r="11" fill="none" stroke="#FF6A1A" stroke-width="2.4"/><path d="M9 20h22M20 9v22M12.5 12.5c4 4 4 11 0 15M27.5 12.5c-4 4-4 11 0 15" fill="none" stroke="#FF6A1A" stroke-width="1.8"/></svg>';
  const NFL_LOGO = '<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><g transform="rotate(-35 20 20)"><ellipse cx="20" cy="20" rx="12" ry="8" fill="#8B4513"/><path d="M15 20h10M17 18v4M20 18v4M23 18v4" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"/></g></svg>';

  let D = null, loading = null;
  const st = { oSide: null, topT: null, tab: "ia", gid: null, sec: "partido", injT: null, luT: null, luG: "of", pT: null, more: false, q: "", qres: null, pid: null, stat: null, n: 5, line: null, oKind: "total", lT: null };
  const live = { sb: {}, box: {}, sumT: 0, sbT: 0 };

  // ---------------------------------------------------------------- liga
  const getLg = () => { try { return localStorage.getItem(LG_KEY) || "nba"; } catch (x) { return "nba"; } };
  function setLg(lg) {
    try { localStorage.setItem(LG_KEY, lg); } catch (x) { /* sin almacenamiento */ }
    const nfl = lg === "nfl", cbb = lg === "cbb" && !!window.CBB, nhl = lg === "nhl" && !!window.NHL, fut = lg === "fut" && !!window.FUT, ten = lg === "ten" && !!window.TEN;
    document.querySelectorAll("#lgSw [data-lg]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lg === lg)));
    ["srcs", "searchBox", "view", "footNba", "updated"].forEach((id) => { const el = document.getElementById(id); if (el) el.hidden = nfl || cbb || nhl || fut || ten; });
    if ($("#cbbView")) { $("#cbbView").hidden = !cbb; $("#updatedCbb").hidden = !cbb; }
    if ($("#nhlView")) { $("#nhlView").hidden = !nhl; $("#updatedNhl").hidden = !nhl; }
    if ($("#futView")) { $("#futView").hidden = !fut; $("#updatedFut").hidden = !fut; }
    if ($("#tenView")) { $("#tenView").hidden = !ten; $("#updatedTen").hidden = !ten; }
    $("#nflView").hidden = !nfl; $("#updatedNfl").hidden = !nfl;
    $("#logoBox").innerHTML = nfl ? NFL_LOGO : cbb ? window.CBB.logo : nhl ? window.NHL.logo : fut ? window.FUT.logo : ten ? window.TEN.logo : NBA_LOGO;
    document.title = nfl ? "Pick&Roll · NFL" : cbb ? "Pick&Roll · Colegial" : nhl ? "Pick&Roll · NHL" : fut ? "Pick&Roll · Fútbol" : ten ? "Pick&Roll · Tenis" : "Pick&Roll · NBA, NFL, NHL, Colegial, Fútbol y Tenis";
    if (window.CBB) { if (cbb) window.CBB.start(); else window.CBB.stop(); }
    if (window.NHL) { if (nhl) window.NHL.start(); else window.NHL.stop(); }
    if (window.FUT) { if (fut) window.FUT.start(); else window.FUT.stop(); }
    if (window.TEN) { if (ten) window.TEN.start(); else window.TEN.stop(); }
    if (nfl) start();
  }

  // Punto rojo en las ligas con partidos en vivo (lo cuenta la VPS)
  async function ligasVivo() {
    if (document.hidden) return;
    let L = null;
    try { const r = await fetch("https://api.cubehero.us/nba_marcador.json?l=" + Date.now(), { cache: "no-store" }); if (r.ok) L = (await r.json()).ligas; } catch (x) { return; }
    if (!L || Date.now() - Date.parse(L.t) > 6e5) L = {};
    document.querySelectorAll("#lgSw [data-lg]").forEach((b) => { const n = b.dataset.nm || (b.dataset.nm = b.getAttribute("aria-label")), v = L[b.dataset.lg] > 0; b.toggleAttribute("data-vivo", v); b.setAttribute("aria-label", v ? n + ", con partidos en vivo" : n); });
  }

  // ---------------------------------------------------------------- datos
  async function load() {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch("data/nfl.json?h=" + Math.floor(Date.now() / 120000) + (i ? "&r=" + i : ""), { cache: "no-store" });
        if (r.ok) { D = await r.json(); break; }
      } catch (x) { await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); }
    }
    if (!D && window.caches) { try { const c = await caches.match("data/nfl.json"); if (c) D = await c.json(); } catch (x) { /* sin copia */ } }
    if (!D) return false;
    prep(D);
    return true;
  }
  function prep(datos) {
    D = datos;
    D.byId = new Map((D.players || []).map((p) => [String(p.id), p]));
    D.inj = (D.inj || []).filter((i) => !/^active$/i.test(i.s || ""));
    D.injById = new Map(D.inj.filter((i) => i.id).map((i) => [String(i.id), i]));
    D.games = (D.games || []).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc));
  }
  // Datos al momento desde la VPS (si no responde, sigue todo con GitHub)
  const VPS = "https://api.cubehero.us/nfl_vivo.json";
  let vivoT = 0;
  async function loadVivo() {
    if (!D) return false;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(VPS + "?_=" + Date.now(), { cache: "no-store", signal: ctl.signal }); clearTimeout(tm);
      if (!r.ok) return false;
      const V = await r.json(); if (!V || !V.games) return false;
      vivoT = Date.now();
      for (const g of D.games) {
        const v = V.games[g.id]; if (!v) continue;
        if (v.lines && v.state === "pre") g.lines = v.lines;
        if (v.kalshi && v.state === "pre") g.kalshi = v.kalshi;
        if (v.kalshiLive) g.kalshiLive = v.kalshiLive;
        if (v.state && v.state !== "pre") { for (const k of ["state", "done", "sh", "sa", "period", "clock", "tname", "detail", "poss", "possText", "dd", "red", "last", "homeId", "awayId", "lq"]) if (v[k] != null) g[k] = v[k]; g.vT = Date.parse(v.sbT || V.updated) || Date.now(); }
        g.pvLive = (V.propsLive || {})[g.id] || null;      // líneas de jugadores en vivo (DraftKings)
        g.dkLive = v.linesLive || null;      // DraftKings en vivo (casa "Live Odds" de ESPN)
      }
      const T = (x) => Date.parse(x) || 0;
      if (V.inj && T(V.injUpdated) > T(D.updated)) { D.inj = V.inj.filter((i) => !/^active$/i.test(i.s || "")); D.injById = new Map(D.inj.filter((i) => i.id).map((i) => [String(i.id), i])); D.injUpdated = V.injUpdated; }
      if (V.props && T(V.propsUpdated) > T(D.updated)) D.props = Object.assign(D.props || {}, V.props);
      if (V.hist) {
        D.hist = D.hist || {};
        for (const [k, rows] of Object.entries(V.hist)) {
          const base = D.hist[k] || []; const seen = new Set(base.map((r) => r[0]));
          const add = rows.filter((r) => r[0] !== "open" && !seen.has(r[0]));
          if (add.length) D.hist[k] = base.concat(add).sort((a, b) => (a[0] === "open" ? -1 : b[0] === "open" ? 1 : T(a[0]) - T(b[0])));
        }
      }
      if (T(V.kalshiUpdated) > T(D.kalshiUpdated)) D.kalshiUpdated = V.kalshiUpdated;
      if (V.half) D.half = Object.assign(D.half || {}, V.half);
      D.vivoUpdated = V.updated;
      return true;
    } catch (x) { return false; }
  }
  async function start() {
    if (D) { render(); return; }
    if (loading) return loading;
    $("#nflView").innerHTML = '<div class="loading">Cargando NFL…</div>';
    loading = (async () => {
      const ok = await load();
      if (!ok) { $("#nflView").innerHTML = '<div class="err"><b>Todavía no hay datos de la NFL.</b><br>Se generan solos en unos minutos; vuelve a intentar.<br><button class="addbtn" id="nfRetry" style="margin-top:12px">Reintentar</button></div>'; $("#nfRetry").onclick = () => { loading = null; start(); }; return; }
      await loadVivo();
      const g = D.games.find((x) => x.state === "in") || D.games.find((x) => x.state === "pre") || D.games[0];
      st.gid = g && g.id;
      if (D.games.some((x) => x.state === "in")) st.tab = "live";
      render();
      tick();
      setInterval(tick, 20000); setInterval(() => rp().pulso(), 2000); setInterval(() => { if (getLg() === "nfl" && !document.hidden) ponTxt("nfAct", rp().txt()); }, 1000); rp().pulso();
      // Al volver a la app (pantalla apagada, otra app): actualiza YA, sin esperar los 20 s, y reintenta pronto si la red aún no despierta
      const wake = () => { if (document.visibilityState !== "visible" || getLg() !== "nfl") return; vivoT = 0; live.sbT = 0; live.sumT = 0; tick(); rp().ya(); setTimeout(() => { if (Date.now() - vivoT > 15000) { vivoT = 0; tick(); } }, 4000); };
      document.addEventListener("visibilitychange", wake); window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
      setInterval(async () => { if (getLg() === "nfl" && !typing() && !document.hidden) { const y = window.scrollY; await load(); await loadVivo(); render(); window.scrollTo(0, y); } }, 5 * 60000);
    })();
    return loading;
  }
  const typing = () => escribiendo();      // está en base.js (en GitHub este archivo corre solo, sin pantalla)
  const game = () => (D.games || []).find((g) => g.id === st.gid) || D.games[0];
  const tShort = (a) => (D.teams[a] && D.teams[a].short) || a;
  const crest = (a, cls = "") => `<img class="nf-crest ${cls}" src="https://a.espncdn.com/i/teamlogos/nfl/500/${String(a).toLowerCase()}.png" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const lastName = (n) => { const w = String(n).split(" "); let x = w.pop(); if (/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(x) && w.length) x = w.pop(); return x; };
  const ini = (n) => String(n).split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const photo = (p, cls = "") => `<span class="nf-ph ${cls}" aria-hidden="true">${e(ini(p.n))}${p.espn !== false ? `<img src="https://a.espncdn.com/i/headshots/nfl/players/full/${p.id}.png" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
  const when = (utc) => { const d = new Date(utc); return isNaN(d) ? "" : d.toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(".", ""); };
  const lvState = (g) => sbOf(g).state;
  // Estado en vivo: ESPN directo y, si aún no llega, lo último de la VPS/GitHub (nunca "undefined")
  // Si ESPN directo se atora y la VPS tiene algo más nuevo, manda la VPS (marcador, cuarto y reloj)
  // Avance del partido (para quedarse con la fuente que va más adelante: ESPN directo o VPS)
  const prog = (x) => x.state === "post" ? 1e6 : x.state === "in" ? (x.period || 1) * 1000 + ((x.period > 4 ? 10 : 15) - clkMin(x.clock, x.period || 1)) * 10 : 0;
  const sbOf = (g) => { const L = live.sb[g.id];
    const V = { state: g.state, done: g.done, sh: g.sh || 0, sa: g.sa || 0, period: g.period || 0, clock: g.clock || "", tname: g.tname || "", detail: g.detail || "",
      poss: g.poss || null, possText: g.possText || "", dd: g.dd || "", red: !!g.red, last: g.last || "", el: null, homeId: g.homeId || (L || {}).homeId, awayId: g.awayId || (L || {}).awayId, lq: g.lq || (L || {}).lq, t: g.vT || 0 };
    const useV = !L || (g.vT && g.state && (prog(V) > prog(L) || (prog(V) === prog(L) && (V.sh + V.sa) > (L.sh + L.sa)) || (Date.now() - (L.t || 0) > 60000 && g.vT > (L.t || 0))));
    let s = useV ? Object.assign({}, L || {}, V) : L;
    return s.state === "in" && !s.period ? Object.assign({}, s, { period: 1, clock: s.clock && s.clock !== "0:00" ? s.clock : "15:00" }) : s; };

  // ---------------------------------------------------------------- en vivo (ESPN directo)
  // Un partido de ESPN. La lista de la semana a veces llega más atrasada que el partido directo: nunca retrocede
  function ponSb(ev, directo) {
    const c = (ev.competitions || [])[0] || {}; const ty = ((c.status || ev.status || {}).type) || {};
    const side = {}; (c.competitors || []).forEach((x) => { side[x.homeAway] = x; });
    const sit = c.situation || {};
    const n = { t: Date.now(), state: ty.state, done: !!ty.completed, detail: ty.shortDetail, tname: ty.name || "", period: (c.status || {}).period || 0, clock: (c.status || {}).displayClock || "",
      sh: +((side.home || {}).score || 0), sa: +((side.away || {}).score || 0), poss: sit.possession, possText: sit.possessionText || "", dd: sit.downDistanceText || sit.shortDownDistanceText || "",
      red: !!sit.isRedZone, last: (sit.lastPlay || {}).text || "", el: clkSec((((sit.lastPlay || {}).drive || {}).timeElapsed || {}).displayValue), homeId: ((side.home || {}).team || {}).id, awayId: ((side.away || {}).team || {}).id,
      lq: { h: ((side.home || {}).linescores || []).map((q) => +q.value || 0), a: ((side.away || {}).linescores || []).map((q) => +q.value || 0) } };
    const o = live.sb[ev.id]; if (!directo && o && o.dir && Date.now() - o.dir < 2e4 && prog(n) < prog(o)) return;
    n.dir = directo ? Date.now() : (o || {}).dir; live.sb[ev.id] = n;
  }
  let R = null;
  const rp = () => R || (R = rapido({
    juego: () => { const g = getLg() === "nfl" && D && st.tab === "live" ? game() : null, t = g && Date.parse(g.utc); return g && (lvState(g) === "in" || (lvState(g) !== "post" && Date.now() > t && Date.now() < t + 5 * 36e5)) ? g : null; },
    async pide(g) { const x = await espnEvento("football/nfl", g.id); if (!x) return false; const foto = () => { const s = Object.assign({}, live.sb[g.id]); delete s.t; delete s.dir; return JSON.stringify(s); }, a = foto(); ponSb(x.ev, true); if (foto() !== a && getLg() === "nfl" && !typing()) { const y = window.scrollY; render(); window.scrollTo(0, y); } return true; }
  }));
  async function tick() {
    if (getLg() !== "nfl" || !D) return;
    if (document.hidden && (!D.games.some((g) => lvState(g) === "in") || Date.now() - vivoT < 55000)) return;   // segundo plano: una vez por minuto y solo con partido en juego
    const soonV = D.games.some((g) => lvState(g) === "in" || (lvState(g) === "pre" && Date.parse(g.utc) - Date.now() < 150 * 6e4));
    if (Date.now() - vivoT > (D.games.some((g) => lvState(g) === "in") ? 18000 : soonV ? 30000 : 240000)) { if (await loadVivo() && !typing() && st.tab !== "live") { const y = window.scrollY; render(); window.scrollTo(0, y); } }
    const near = D.games.some((g) => { const t = Date.parse(g.utc); return lvState(g) === "in" || (t && Date.now() > t - 15 * 6e4 && Date.now() < t + 5 * 36e5 && lvState(g) !== "post"); });
    if (!near && Date.now() - live.sbT < 10 * 6e4) return;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`${ESPN}/scoreboard?week=${D.week}&seasontype=2&_=${Date.now()}`, { cache: "no-store", signal: ctl.signal }); clearTimeout(tm);
      const j = await r.json(); live.sbT = Date.now();
      for (const ev of j.events || []) {
        ponSb(ev);
      }
      if (!st.manual) { const lv = D.games.find((x) => lvState(x) === "in"); if (lv && lvState(game()) !== "in") st.gid = lv.id; }
      const g = game();
      if (g && (lvState(g) === "in" || (lvState(g) === "post" && !live.box[g.id])) && Date.now() - live.sumT > 25000) { live.sumT = Date.now(); await fetchBox(g.id); }
    } catch (x) { /* ESPN no respondió: se usa lo de la VPS y se reintenta en 20 s */ }
    if (!typing() && (st.tab === "live" || D.games.some((x) => lvState(x) === "in"))) { const y = window.scrollY; render(); window.scrollTo(0, y); }
  }
  // Estadísticas de cada jugador en el partido: {espnId: {PY, PC, PTD, INT, RY, CAR, REC, RECY}}
  async function fetchBox(gid) {
    try {
      const r = await fetch(`${ESPN}/summary?event=${gid}&_=${Date.now()}`, { cache: "no-store" });
      const j = await r.json(); const out = {};
      for (const side of ((j.boxscore || {}).players || [])) {
        for (const cat of side.statistics || []) {
          const L = (cat.labels || []).map((x) => String(x).toUpperCase());
          const at = (k) => L.indexOf(k);
          for (const a of cat.athletes || []) {
            const id = String((a.athlete || {}).id); const s = a.stats || []; const o = out[id] || (out[id] = {});
            const n = (k) => { const i = at(k); return i < 0 ? 0 : parseFloat(String(s[i]).replace(/[^\d.-]/g, "")) || 0; };
            if (cat.name === "passing") { const ca = String(s[at("C/ATT")] || "0/0").split("/"); o.PC = +ca[0] || 0; o.ATT = +ca[1] || 0; o.PY = n("YDS"); o.PTD = n("TD"); o.INT = n("INT"); }
            if (cat.name === "rushing") { o.CAR = n("CAR"); o.RY = n("YDS"); }
            if (cat.name === "receiving") { o.REC = n("REC"); o.RECY = n("YDS"); o.TGT = n("TGTS"); }
          }
        }
      }
      live.box[gid] = out;
    } catch (x) { /* sigue */ }
  }

  // ---------------------------------------------------------------- análisis del partido
  function gameView(g) {
    const m = g.model, L = g.lines || {};
    if (!m) return null;
    const pH = m.pWinHome, favH = pH >= 0.5;
    const out = { win: { tm: favH ? g.home : g.away, p: favH ? pH : 1 - pH } };
    if (m.pCoverHome != null && m.spreadHome != null) {
      const home = m.pCoverHome >= 0.5;
      out.sp = { tm: home ? g.home : g.away, line: home ? m.spreadHome : -m.spreadHome, p: home ? m.pCoverHome : 1 - m.pCoverHome };
    }
    if (m.pOver != null && m.total != null) { const ov = m.pOver >= 0.5; out.tot = { over: ov, line: m.total, p: ov ? m.pOver : 1 - m.pOver }; }
    // Valor con cuota de 1.7 o más (DraftKings)
    const cand = [];
    const add = (k, tm, txt, p, odds) => { if (odds && odds >= 1.7 && p - 1 / odds >= 0.03 && p - 1 / odds <= 0.15) cand.push({ k, tm, txt, p, odds, ev: p - 1 / odds, book: "DK" }); };
    add("GANADOR", g.home, `${tShort(g.home)} gana`, pH, L.mlHome); add("GANADOR", g.away, `${tShort(g.away)} gana`, 1 - pH, L.mlAway);
    if (m.pCoverHome != null && L.spreadHome != null && L.spreadHome === m.spreadHome) { add("HÁNDICAP", g.home, `${tShort(g.home)} ${sg(L.spreadHome)}`, m.pCoverHome, L.spreadHomeOdds); add("HÁNDICAP", g.away, `${tShort(g.away)} ${sg(-L.spreadHome)}`, 1 - m.pCoverHome, L.spreadAwayOdds); }
    if (m.pOver != null && L.total === m.total) { add("TOTAL", null, `Más de ${r1(L.total)}`, m.pOver, L.over); add("TOTAL", null, `Menos de ${r1(L.total)}`, 1 - m.pOver, L.under); }
    const km = kMain(g); const kv = (o) => { if (o.v != null && o.v < 2000) return; const odds = 1 / o.kp; if (odds >= 1.7 && odds <= 3 && o.p - o.kp >= 0.03 && o.p - o.kp <= 0.12) cand.push({ k: o.k, tm: o.tm, txt: o.txt, p: o.p, odds, ev: o.p - o.kp, book: "Kalshi" }); };
    if (km.winH != null) { kv({ k: "GANADOR", tm: g.home, txt: `${tShort(g.home)} gana`, p: pH, kp: km.winH }); kv({ k: "GANADOR", tm: g.away, txt: `${tShort(g.away)} gana`, p: 1 - pH, kp: 1 - km.winH }); }
    km.spAll.forEach((r) => { const ph = pMargin(m, r.x); kv({ k: "HÁNDICAP", tm: g.home, txt: `${tShort(g.home)} ${sg(-r.x)}`, p: ph, kp: r.p, v: r.v }); kv({ k: "HÁNDICAP", tm: g.away, txt: `${tShort(g.away)} ${sg(r.x)}`, p: 1 - ph, kp: 1 - r.p, v: r.v }); });
    km.totAll.forEach((r) => { const po = pTotal(m, r.L); kv({ k: "TOTAL", tm: null, txt: `Más de ${r1(r.L)}`, p: po, kp: r.p, v: r.v }); kv({ k: "TOTAL", tm: null, txt: `Menos de ${r1(r.L)}`, p: 1 - po, kp: 1 - r.p, v: r.v }); });
    out.val = cand.sort((a, b) => b.ev - a.ev)[0] || null;
    // Calificación al terminar
    const s = live.sb[g.id] || {}; const done = g.done || s.done;
    if (done) {
      const sh = s.done ? s.sh : g.sh, sa = s.done ? s.sa : g.sa, M = sh - sa, T = sh + sa;
      out.final = { sh, sa };
      out.win.res = M === 0 ? "push" : (M > 0) === favH ? "ok" : "ko";
      if (out.sp) { const c = M + m.spreadHome; out.sp.res = c === 0 ? "push" : (c > 0) === (out.sp.tm === g.home) ? "ok" : "ko"; }
      if (out.tot) out.tot.res = T === m.total ? "push" : (T > m.total) === out.tot.over ? "ok" : "ko";
    }
    return out;
  }

  // Kalshi: líneas principales (las más cercanas al 50%) y probabilidad IA para cualquier línea
  const pMargin = (m, x) => Phi((m.margin - x) / 13.5);                 // P(local gana por más de x)
  const pTotal = (m, L) => 1 - Phi((L - m.exp - (m.med || 0)) / 13.3);   // P(total > L)
  function kMain(g, K0) {
    const K = K0 || g.kalshi || {}; const out = {};
    if (K.win && K.win[g.home] != null) out.winH = K.win[g.home];
    const sp = (K.spread || []).filter((r) => r[0] === g.home || r[0] === g.away).map((r) => (r[0] === g.home ? { x: r[1], p: r[2], v: r[3] } : { x: -r[1], p: 1 - r[2], v: r[3] }));
    if (sp.length) out.sp = sp.reduce((a, b) => (Math.abs(b.p - 0.5) < Math.abs(a.p - 0.5) ? b : a));
    out.spAll = sp;
    const tt = (K.total || []).map((r) => ({ L: r[0], p: r[1], v: r[2] }));
    if (tt.length) out.tot = tt.reduce((a, b) => (Math.abs(b.p - 0.5) < Math.abs(a.p - 0.5) ? b : a));
    out.totAll = tt;
    return out;
  }
  const sg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + r1(Math.abs(v));
  const resChip = (r) => (r ? `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : r === "ko" ? "✕ Falló" : "Empate"}</span>` : "");
  const strong = (p) => (pc(p) >= 55 ? '<span class="nf-fu">Fuerte</span>' : "");      // totales de 55%+: los que más aciertan
  const bajo = (m) => (m.baja ? `la línea bajó ${r1(m.baja)}` : "");
  const mkRow = (icon, k, val, sub, p, res) => `<div class="nf-row">${icon}<div class="grow"><div class="k">${k}</div><div class="v">${val}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${res || ""}${pctBox(p)}</div>`;
  const pctBox = (p) => `<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${pc(p)}%</b><i><s style="width:${pc(p)}%"></s></i></div>`;
  const sumIcon = '<span class="nf-crest" style="font-size:13px">Σ</span>';

  // ---------------------------------------------------------------- props de jugador
  const IX = { att: 2, cmp: 3, py: 4, ptd: 5, int: 6, car: 7, ry: 8, rtd: 9, tgt: 10, rec: 11, recy: 12, rectd: 13 };
  const SD = {
    PY: { n: "Yardas pase", s: "yds pase", i: IX.py, use: IX.att, min: 15, d: "n" },
    PC: { n: "Pases compl.", s: "pases compl.", i: IX.cmp, use: IX.att, min: 15, d: "n" },
    PTD: { n: "TD pase", s: "TD pase", i: IX.ptd, use: IX.att, min: 15, d: "p" },
    INT: { n: "Intercep.", s: "intercep.", i: IX.int, use: IX.att, min: 15, d: "p" },
    RY: { n: "Yardas carrera", s: "yds carrera", i: IX.ry, use: IX.car, min: 5, d: "n" },
    CAR: { n: "Acarreos", s: "acarreos", i: IX.car, use: IX.car, min: 5, d: "n" },
    REC: { n: "Recepciones", s: "recepciones", i: IX.rec, use: IX.tgt, min: 2, d: "p" },
    RECY: { n: "Yardas recep.", s: "yds recep.", i: IX.recy, use: IX.tgt, min: 2, d: "n" },
  };
  const STAT_FULL = { PY: "Yardas de pase", PC: "Pases completos", PTD: "TD de pase", INT: "Intercepciones", RY: "Yardas por tierra", CAR: "Acarreos", REC: "Recepciones", RECY: "Yardas recibidas" };
  const POS_STATS = { QB: ["PY", "PC", "PTD", "RY", "INT"], RB: ["RY", "CAR", "REC", "RECY"], WR: ["REC", "RECY"], TE: ["REC", "RECY"] };
  const POS_ES = { QB: "Quarterback", RB: "Corredor", WR: "Receptor", TE: "Ala cerrada" };
  const DPOS_ES = { QB: "Quarterback", RB: "Corredor", FB: "Fullback", WR: "Receptor", TE: "Ala cerrada", LT: "Tackle izquierdo", LG: "Guardia izquierdo", C: "Centro", RG: "Guardia derecho", RT: "Tackle derecho",
    LDE: "Ala defensiva izq.", RDE: "Ala defensiva der.", DE: "Ala defensiva", LDT: "Tackle defensivo izq.", RDT: "Tackle defensivo der.", DT: "Tackle defensivo", NT: "Tackle nariz",
    WLB: "Apoyador débil", MLB: "Apoyador central", SLB: "Apoyador fuerte", LILB: "Apoyador interior izq.", RILB: "Apoyador interior der.", LOLB: "Apoyador exterior izq.", ROLB: "Apoyador exterior der.", OLB: "Apoyador exterior", ILB: "Apoyador interior", LB: "Apoyador",
    LCB: "Esquinero izq.", RCB: "Esquinero der.", CB: "Esquinero", NB: "Esquinero nickel", SS: "Safety fuerte", FS: "Safety libre", S: "Safety", PK: "Pateador", K: "Pateador", P: "Despejador" };
  const DEF_TXT = { PY: "vs pase", PC: "vs pase", PTD: "vs pase", INT: "vs pase", RY: "vs carrera", CAR: "vs carrera", REC: "vs recepción", RECY: "vs recepción" };
  function statVals(p, k) {
    // Todos los partidos que jugó (antes solo los de mucho uso: eso inflaba la proyección 6-14% y empujaba a "Más")
    const d = SD[k]; const useI = k === "RY" && p.pos === "QB" ? IX.att : d.use;
    return p.g.filter((r) => r[useI] >= 1).map((r) => r[d.i]);
  }
  function oppOf(p) { const g = D.games.find((x) => x.home === p.t || x.away === p.t); return g ? (g.home === p.t ? g.away : g.home) : null; }
  // Yardas: curva gamma (sesgada a la derecha, como las yardas reales) en vez de la campana normal
  function gammaQ(a, x) {   // Q(a, x) = 1 - P(a, x), gamma incompleta regularizada
    if (x <= 0) return 1; const gl = lgam(a);
    if (x < a + 1) { let sum = 1 / a, del = sum, ap = a; for (let n = 0; n < 200; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-10) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - gl); }
    let b = x + 1 - a, c = 1e30, d = 1 / b, hh = d;
    for (let i = 1; i < 200; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30; c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; hh *= del; if (Math.abs(del - 1) < 1e-10) break; }
    return Math.exp(-x + a * Math.log(x) - gl) * hh;
  }
  function lgam(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let ser = 1.000000000190015; for (const c of g) ser += c / ++y; return -t + Math.log(2.5066282746310005 * ser / x); }
  const gammaOver = (ex, sd, line) => { if (ex <= 0) return 0; const k = (ex / sd) ** 2, th = sd * sd / ex; return gammaQ(k, line / th); };
  // Fórmula de props v2 (dic 2026). Medida con 24,216 props reales de DraftKings y ESPN BET 2024-2026: la línea de la casa predice mejor que el promedio
  // del jugador, así que se parte de la línea y sus números solo la mueven lo que de verdad ha servido. Probada semana a semana en la 2026 sin verla antes.
  const PW = { b: -0.0664, ex: 0.1349, m6: -0.1957, med: 0.0271, h10: 0.2384, h12: 0.1913, k: { PY: [0.0967, 0.0106], PC: [0.0134, 0.0082], PTD: [0.3899, -0.4272], RY: [-0.1647, 0.0232], CAR: [-0.2048, 0.0537], REC: [0.0517, -0.086], RECY: [0.0178, -0.0057] } };
  const PCV = { PY: [3.6, 0.45], PC: [1.7, 0.6], RY: [3.5, 0.45], CAR: [1, 0.4], REC: [1.1, 0.5], RECY: [3.8, 0.45] };      // qué tanto varía cada estadística según su línea
  const mitad = (f, lo, hi) => { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; } return (lo + hi) / 2; };
  function propBase(v, ex, k, L) {      // prob. de Más en la línea de la casa
    const c = (x) => Math.max(-1.2, Math.min(1.2, Math.log((x + 0.6) / (L + 0.6)))), av = (a) => a.reduce((x, y) => x + y, 0) / a.length, h = v.slice(-12), h10 = v.slice(-10), so = [...h10].sort((a, b) => a - b), n = so.length;
    const med = n % 2 ? so[(n - 1) / 2] : (so[n / 2 - 1] + so[n / 2]) / 2, K = PW.k[k] || [0, 0], over = (a) => a.filter((x) => x > L).length / a.length - 0.5;
    const z = PW.b + PW.ex * c(ex) + PW.m6 * c(av(v.slice(-6))) + PW.med * c(med) + PW.h10 * over(h10) + PW.h12 * over(h) + K[0] + K[1] * Math.log(L + 1);
    return 1 / (1 + Math.exp(-z));
  }
  function propEval(p, k, line) {
    const v = statVals(p, k); if (v.length < 2) return null;
    const h = v.slice(-12); let ws = 0, s = 0; h.forEach((x, i) => { const w = Math.pow(0.9, h.length - 1 - i); ws += w; s += w * x; });
    const mu = s / ws; const opp = oppOf(p); const df = (opp && D.def[opp] && D.def[opp][k]) || 1;
    const own = mu * (0.7 + 0.3 * df), dk = dkLine(p, k); let ex = own, med = own, pOver;
    if (dk != null) {
      // Con línea de la casa: se calcula ahí y la curva lo lleva a cualquier otra línea. "Esperamos" es el punto medio (mitad de las veces arriba, mitad abajo)
      const pd = propBase(v, own, k, dk), cv = PCV[k];
      if (cv) {
        const c = Math.max(0.12, Math.min(2.2, cv[0] * Math.pow(dk, -cv[1])));
        ex = mitad((m) => gammaOver(m, c * m, dk) < pd, 0.01, dk * 8 + 5); med = mitad((x) => gammaOver(ex, c * ex, x) > 0.5, 0, dk * 4 + 5); pOver = Math.abs(line - dk) < 0.01 ? pd : gammaOver(ex, c * ex, line);
      } else { ex = mitad((m) => poisOver(m, dk) < pd, 0.01, dk * 4 + 5); med = ex; pOver = Math.abs(line - dk) < 0.01 ? pd : poisOver(ex, line); }
    } else {
      if (SD[k].d === "p") pOver = poisOver(own, line);
      else { const h16 = v.slice(-16), m16 = h16.reduce((a, b) => a + b, 0) / h16.length; const sd = Math.max(Math.sqrt(h16.reduce((a, b) => a + (b - m16) ** 2, 0) / h16.length), 0.35 * own + 1); pOver = gammaOver(own, sd, line); }
      pOver = 0.5 + (pOver - 0.5) * 0.85;
    }
    pOver = Math.max(0.05, Math.min(0.95, pOver));
    // "Esperamos" nunca contradice el lado que se marca (se muestra con un decimal)
    const m1 = Math.round(med * 10) / 10, esp = pOver >= 0.5 ? Math.max(m1, Math.round((line + 0.1) * 10) / 10) : Math.min(m1, Math.round((line - 0.1) * 10) / 10);
    const hits = (n) => { const x = v.slice(-n); return [x.filter((y) => (pOver >= 0.5 ? y > line : y < line)).length, x.length]; };      // veces que se cumplió el lado que se marca
    return { pOver, ex, med: esp, own, mu, dk, n: v.length, h3: hits(3), h5: hits(5), h8: hits(8), opp, df, rk: opp && D.def[opp] ? D.def[opp][k + "_rk"] : null };
  }
  const dkLine = (p, k) => { const x = (D.props || {})[String(p.id)]; return x && x[k] ? x[k][0] : null; };
  const injOf = (p) => D.injById.get(String(p.id)) || null;
  function injChip(i) {
    if (!i) return "";
    if (i.susp || /susp/i.test(i.s)) return '<span class="nf-chip sus">Suspendido</span>';
    if (/out|reserve/i.test(i.s)) return '<span class="nf-chip out">Fuera</span>';
    return '<span class="nf-chip q">Duda</span>';
  }
  const PART = { knee: "rodilla", ankle: "tobillo", hamstring: "isquiotibial", back: "espalda", foot: "pie", hip: "cadera", calf: "pantorrilla", achilles: "Aquiles", shoulder: "hombro", wrist: "muñeca", groin: "ingle", illness: "enfermedad", concussion: "conmoción", hand: "mano", finger: "dedo", thumb: "pulgar", toe: "dedo del pie", elbow: "codo", quadriceps: "cuádriceps", neck: "cuello", personal: "motivo personal", chest: "pecho", ribs: "costillas", rib: "costilla", pectoral: "pectoral", abdomen: "abdomen", oblique: "oblicuo", head: "cabeza", eye: "ojo", heel: "talón", shin: "espinilla", forearm: "antebrazo", biceps: "bíceps", triceps: "tríceps", leg: "pierna" };
  const partEs = (x) => PART[String(x || "").toLowerCase()] || x || "";
  const ST_ES = (s) => (/reserve/i.test(s) ? "Lista de lesionados" : /out/i.test(s) ? "Fuera" : /doubt/i.test(s) ? "Dudoso" : /question/i.test(s) ? "Duda" : /susp/i.test(s) ? "Suspendido" : s);
  function bestProps(teams, limit) {
    const rows = [];
    for (const p of D.players) {
      if (!teams.includes(p.t)) continue;
      const i = injOf(p); if (i && /out|reserve|susp/i.test(i.s + (i.susp ? " susp" : ""))) continue;
      const pr = (D.props || {})[String(p.id)]; if (!pr) continue;
      let best = null;
      for (const k of Object.keys(pr)) {
        if (!SD[k]) continue; const line = pr[k][0]; const ev = propEval(p, k, line); if (!ev) continue;
        const over = ev.pOver >= 0.5, prob = over ? ev.pOver : 1 - ev.pOver;
        if (!best || prob > best.prob) best = { p, k, line, over, prob, ev };
      }
      if (best) rows.push(best);
    }
    return rows.sort((a, b) => b.prob - a.prob).slice(0, limit);
  }

  // ---------------------------------------------------------------- vistas
  function render() {
    if (!D) return;
    const el = $("#nflView"); const g = game();
    const nLive = D.games.filter((x) => lvState(x) === "in").length;
    $("#updatedNfl").textContent = `Semana ${D.week} · ${D.games.length} partidos${nLive ? ` · ${nLive} en vivo` : ""}`;
    const nav = `<div class="nf-nav" role="group" aria-label="Secciones NFL">
      <button data-nt="live" aria-pressed="${st.tab === "live"}">${nLive ? '<i class="nf-dot"></i>' : ""}En vivo</button>
      <button data-nt="ia" aria-pressed="${st.tab === "ia"}">Análisis IA</button>
      <button data-nt="odds" aria-pressed="${st.tab === "odds"}">Odds</button></div>`;
    const opts = D.games.map((x) => {
      const s = live.sb[x.id] || {}; const stt = lvState(x);
      const tag = stt === "in" ? `${pause(s) === "Medio tiempo" ? "Desc." : "Vivo"} ${s.sa ?? x.sa}–${s.sh ?? x.sh}` : stt === "post" ? `Final ${s.done ? s.sa : x.sa}–${s.done ? s.sh : x.sh}` : when(x.utc);
      return `<option value="${x.id}"${x.id === g.id ? " selected" : ""}>${e(tShort(x.away))} @ ${e(tShort(x.home))} · ${e(tag)}</option>`;
    }).join("");
    const gsel = `<label class="sr" for="nfG">Partido</label><div class="nf-gsel"><select id="nfG">${opts}</select></div>`;
    let body = "";
    if (st.tab === "ia") body = st.pid ? playerView() : iaView(g);
    else if (st.tab === "live") body = liveView(g);
    else body = oddsView(g);
    const ago = (t) => (t ? (Date.now() - t) / 60000 : null);
    const dot = (m) => (m == null ? "na" : m > 60 ? "lo" : m > 15 ? "md" : "ok");
    const hm = (t) => (t ? new Date(t).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "—");
    const tD = Math.max(Date.parse(D.updated) || 0, Date.parse(D.injUpdated) || 0) || null, tL = live.sbT || null;
    const tDK = Math.max(Date.parse(D.updated) || 0, Date.parse(D.vivoUpdated) || 0) || null;
    const anyLive = D.games.some((x) => lvState(x) === "in");
    const srcs = `<div class="srcs"><div class="srow"><div class="src"><span><i class="${dot(ago(tD))}"></i>Datos ESPN</span><b>${hm(tD)}</b></div><div class="src"><span><i class="${dot(ago(tDK))}"></i>DraftKings</span><b>${hm(tDK)}</b></div><div class="src kz"><span><i class="${dot(ago(Date.parse(D.kalshiUpdated) || null))}"></i>Kalshi</span><b>${hm(Date.parse(D.kalshiUpdated) || null)}</b></div></div>
      <div class="slg"><span><i class="ok"></i>al día</span><span><i class="md"></i>más de 15 min</span><span><i class="lo"></i>más de 1 h</span></div></div>`;
    const upd = D.updated ? new Date(D.updated).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "";
    el.innerHTML = `<div class="nf">${srcs}${nav}${st.tab === "ia" && (st.pid || st.sec === "rend" || (st.sec === "partido" && st.gm === "cal")) ? "" : gsel}${body}
      <p class="nf-note">Datos ESPN y líneas DraftKings · actualizado ${e(upd)}. Son estimaciones, no garantías. Apuesta con responsabilidad.</p></div>`;
    bind(el);
  }

  function iaView(g) {
    const seg = `<div class="vvtop"><div class="nf-seg two" role="group" aria-label="Qué ver">${[["partido", "Partido"], ["props", "Props"]].map(([k, l]) => `<button data-sec="${k}" aria-pressed="${st.sec === k}">${l}</button>`).join("")}</div><button class="vvic" data-sec="rend" aria-pressed="${st.sec === "rend"}" aria-label="Rendimiento" title="Rendimiento">${RD_ICO}</button></div>`;
    const frozen = lvState(g) !== "pre" ? `<div class="nf-frozen">🔒 Análisis de antes del partido: se congeló al iniciar${(g.done || (live.sb[g.id] || {}).done) ? " · ✓ / ✕ ya calificados" : " · se califica al terminar"}.</div>` : `<div class="nf-frozen">🔒 Antes del partido · se congela al iniciar y al final se marca ✓ / ✕</div>`;
    let sec = "";
    if (st.sec === "partido" && st.gm === "cal") return seg + modo() + calView();
    if (st.sec === "partido") sec = modo() + partidoView(g);
    else if (st.sec === "props") sec = propsView(g);
    else return seg + rendView();
    return seg + sec + frozen;
  }

  // ---- Partidos anteriores por día (data/registro/nfl_dias.json), con el mismo calendario de la NBA
  let diT = 0, diN = null, diE = {};
  async function loadDias() {
    if (Date.now() - diT < 3e5) return; diT = Date.now();
    try { const r = await fetch("data/registro/nfl_dias.json?h=" + Math.floor(Date.now() / 3e5), { cache: "no-store" }); if (r.ok) { const j = await r.json(); diN = j.games || {}; diE = j.teams || {}; } } catch (x) { /* sin internet */ }
    if (!diN) { diN = {}; diT = 0; } loadAc(); if (st.tab === "ia" && (st.gm === "cal" || st.sec === "rend")) render();
  }
  const modo = () => `<div class="bmode gmode" role="group" aria-label="Ver">${[["sem", `Semana ${D.week}`], ["cal", '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendario']].map(([k, l]) => `<button data-gm="${k}" aria-pressed="${(st.gm || "sem") === k}">${l}</button>`).join("")}</div>`;
  const cuenta = (g) => { const v = gameView(g) || {}, r = [v.win, v.sp, v.tot].filter((x) => x && x.res && x.res !== "push"); return [r.filter((x) => x.res === "ok").length, r.length]; };
  const cuentaMT = (g) => { const h = g.half, M = g.sh - g.sa, T = g.sh + g.sa, r = []; if (!h) return null; if (h.tot && T !== h.tot.L) r.push(h.tot.over === T > h.tot.L); if (h.sp && M !== h.sp.x) r.push((h.sp.tm === g.home) === M > h.sp.x); if (h.win && M) r.push((h.win.tm === g.home) === M > 0); r.push(...sumaE(eqMT(g, h, finMT(h), [g.sa, g.sh]))); return [r.filter(Boolean).length, r.length]; };
  function calView() {
    loadDias(); if (!diN) return '<div class="nf-empty">Cargando los partidos anteriores…</div>';
    for (const k in diE) if (!D.teams[k]) D.teams[k] = diE[k];      // equipos que ya no juegan esta semana
    const all = Object.values(diN); if (!all.length) return '<div class="nf-empty"><b>Todavía no hay partidos guardados.</b><br>Cada partido se guarda solo al terminar.</div>';
    const dias = [...new Set(all.map((g) => g.date))].sort(), dia = dias.includes(st.cDay) ? st.cDay : dias[dias.length - 1], larga = (k) => { const x = rdFmt(k, "long"); return x.charAt(0).toUpperCase() + x.slice(1); };
    const cls = (a) => (a && a[1] ? (a[0] / a[1] >= 0.5 ? "up" : "dn") : "");
    const g = st.cGid && diN[st.cGid];
    if (g) {                                                     // un partido: lo que decía la app antes, en el medio tiempo y en las props
      const ps = ((acN || {})[g.id] || {}).p || [], P = ps.filter((r) => r[7] === 0 || r[7] === 1), mt = cuentaMT(g), cu = cuotasPasado(g, tShort, (t) => crest(t, "s")), op = [["ia", "Análisis IA", cuenta(g)], ["cu", "Cuotas", cu.n], ["mt", "Medio tiempo", mt], ["pr", "Líderes (props)", P.length ? [P.filter((r) => r[7] === 1).length, P.length] : null]], sel = op.some((x) => x[0] === st.cSec) ? st.cSec : "ia";
      const cuerpo = sel === "ia" ? partidoView(g) : sel === "cu" ? cu.html : sel === "mt" ? halfCard(g, g) || '<div class="nf-empty">De este partido no quedó guardado el medio tiempo.</div>' : propsDia(g, P);
      return `<button class="pback" data-cback="1">‹ Volver a ${e(larga(g.date))}</button>${pasadoHTML({ utc: g.utc, extra: ((g.lq || {}).h || []).length > 4, away: [crest(g.away, "l"), e(tShort(g.away))], home: [crest(g.home, "l"), e(tShort(g.home))], sa: g.sa, sh: g.sh, secs: op, sel })}${cuerpo}`;
    }
    const rows = all.flatMap((x) => { const [a, n] = cuenta(x); return Array.from({ length: n }, (_, i) => ({ day: x.date, ok: i < a })); }), S = st.cS || (st.cS = {});
    const L = all.filter((x) => x.date === dia).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), tot = L.reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1]]; }, [0, 0]);
    return `<section class="nf-card">${rdCal(rows, dias.slice().reverse(), dia, S)}<div class="nf-note">% de ganador, hándicap y total acertados</div></section>
      <div class="pdh"><b>${e(larga(dia))}</b><span>${L.length} partido${L.length > 1 ? "s" : ""} · IA <b class="${cls(tot)}">${tot[0]} de ${tot[1]}</b></span></div>
      <div class="plist2">${L.map((x) => { const c = cuenta(x); return `<button class="pgm" data-cgid="${x.id}"><div class="pgt">${[[x.away, x.sa, x.sa > x.sh], [x.home, x.sh, x.sh > x.sa]].map(([a, p, w]) => `<div>${crest(a, "s")}<b>${e(tShort(a))}</b><em class="${w ? "w" : ""}">${p}</em></div>`).join("")}</div><div class="pgs"><b class="${cls(c)}">${c[0]}/${c[1]}</b><small>aciertos IA</small></div><i aria-hidden="true">›</i></button>`; }).join("")}</div>`;
  }
  // Props de un partido anterior, por equipo: lo que marcaba la app y lo que hizo cada jugador
  function propsDia(g, P) {
    if (!P.length) return '<div class="nf-empty">De este partido no quedaron props guardadas.</div>';
    const jug = (id) => { const n = (g.nom || {})[id]; return n ? { id, n: n[0], t: n[1] } : D.byId.get(String(id)) || {}; }, de = (r) => jug(r[0]).t, tm = [g.away, g.home].includes(st.cT) ? st.cT : g.away, por = new Map();
    P.filter((r) => de(r) === tm).forEach((r) => { if (!por.has(r[0])) por.set(r[0], []); por.get(r[0]).push(r); });
    const seg = `<div class="nf-seg two" role="group" aria-label="Equipo">${[g.away, g.home].map((a) => `<button data-ct="${a}" aria-pressed="${a === tm}">${crest(a, "s")}${e(tShort(a))}</button>`).join("")}</div>`;
    const filas = [...por].sort((a, b) => b[1].length - a[1].length).map(([id, R]) => { const p = jug(id); return `<div class="nf-pd">${photo(p)}<div class="grow"><b>${e(p.n)}</b>${R.map((r) => `<div class="nf-pdl"><span>${r[3] === "o" ? "Más" : "Menos"} de ${r1(r[2])} ${e((SD[r[1]] || {}).s || r[1])} · ${pc(r[4])}%</span><em class="${r[7] ? "ok" : "ko"}">${r[7] ? "✓" : "✕"} ${r1(r[6])}</em></div>`).join("")}</div></div>`; }).join("");
    return `<section class="nf-card">${seg}${filas || '<div class="nf-note">Sin props de este equipo.</div>'}<div class="nf-note">El número de la derecha es lo que hizo.</div></section>`;
  }
  function partidoView(g) {
    const v = gameView(g), m = g.model;
    if (!v) return `<div class="nf-empty">El análisis de este partido aparece cuando DraftKings publica sus líneas.</div>`;
    const t = (a) => D.teams[a] || {};
    const score = v.final ? `<b>${v.final.sa} – ${v.final.sh}</b><span>final · esperábamos ${Math.round(m.pts[1])}–${Math.round(m.pts[0])}</span>` : `<b>${Math.round(m.pts[1])} – ${Math.round(m.pts[0])}</b><span>marcador esperado</span>`;
    // Clasificación (ESPN), tal como llegaron al partido: solo informa, no cambia ningún porcentaje. Etiqueta desde la semana 15, aviso desde la 16
    const CLIN = { "*": ["1º lugar", "ok"], z: ["Ganó división", "ok"], x: ["Clasificado", "ok"], e: ["Eliminado", "no"] };
    const sem = g.sem || D.week, gc = sem >= 15 && g.clin || null, clin = (i) => { if (!gc) return ""; const q = CLIN[gc[i]] || ["En la pelea", "pe"]; return `<em class="nf-clin ${q[1]}">${q[0]}</em>`; };
    const fin17 = D.week >= 17, avC = gc && D.week >= 16 && g.state === "pre" ? [g.away, g.home].map((a, i) => { const k = gc[i], n = `<b>${e(tShort(a))}</b>`; if (!CLIN[k]) return "";
      return k === "e" ? `${n} ya está eliminado: puede probar suplentes.` : k === "*" ? `${n} ya aseguró el 1º lugar: es probable que descanse titulares.` : fin17 ? `${n} ya clasificó: puede descansar titulares.` : `${n} ya clasificó: podría jugar con menos presión.`; }).filter(Boolean) : [];
    const avisoC = avC.length ? `<div class="nf-avc"><i aria-hidden="true">!</i><div>${avC.map((x) => `<p>${x}</p>`).join("")}<small>${fin17 ? "Revisa los inactivos y cuidado con los «Más» de sus jugadores." : "Revisa los inactivos antes de apostar."}</small></div></div>` : "";
    const head = `<div class="nf-match"><div class="nf-team">${crest(g.away, "l")}<b>${e(tShort(g.away))}</b><span>${e((g.rec || [])[0] || t(g.away).rec || "")} · visita</span>${clin(0)}</div>
      <div class="nf-score">${score}</div><div class="nf-team">${crest(g.home, "l")}<b>${e(tShort(g.home))}</b><span>${e((g.rec || [])[1] || t(g.home).rec || "")} · local</span>${clin(1)}</div></div>${avisoC}`;
    const row = (icon, k, val, p, res, sub) => mkRow(icon, k, val, sub, p, resChip(res));
    const L = g.lines || {}, km = kMain(g), hasK = !!(km.winH != null || km.sp || km.tot);
    const book = hasK && st.book === "k" ? "k" : "dk";
    const bookSeg = hasK ? `<div class="nf-seg two" role="group" aria-label="Casa"><button data-book="dk" aria-pressed="${book === "dk"}">DraftKings</button><button data-book="k" aria-pressed="${book === "k"}">Kalshi</button></div>` : "";
    const cK = (p) => `cuota <b>${Math.max(1.01, 1 / Math.max(.01, p)).toFixed(2)}</b> · Kalshi ${pc(p)}%`;
    let rows = "";
    if (book === "dk") {
      const cq = (o, ...x) => [o ? `cuota <b>${(+o).toFixed(2)}</b>` : "", ...x].filter(Boolean).join(" · ");
      rows = row(crest(v.win.tm), "Ganador", `${e(tShort(v.win.tm))} gana`, v.win.p, v.win.res, cq(v.win.tm === g.home ? L.mlHome : L.mlAway, sxq(L, "gana")));
      if (v.sp) rows += row(crest(v.sp.tm), "Hándicap", `${e(tShort(v.sp.tm))} ${sg(v.sp.line)}`, v.sp.p, v.sp.res, cq(v.sp.tm === g.home ? L.spreadHomeOdds : L.spreadAwayOdds, sxq(L, "hand")));
      if (v.tot) rows += row(sumIcon, `Total · esperamos ${Math.round(m.exp + (m.med || 0))}`, `${v.tot.over ? "Más" : "Menos"} de ${r1(v.tot.line)}${strong(v.tot.p)}`, v.tot.p, v.tot.res, cq(v.tot.over ? L.over : L.under, sxq(L, "total"), bajo(m)));
    } else {
      const fin = v.final; const M = fin ? fin.sh - fin.sa : null, T = fin ? fin.sh + fin.sa : null;
      if (km.winH != null) { const h = m.pWinHome >= 0.5; const kp = h ? km.winH : 1 - km.winH; rows += row(crest(h ? g.home : g.away), "Ganador", `${e(tShort(h ? g.home : g.away))} gana`, h ? m.pWinHome : 1 - m.pWinHome, fin ? (M === 0 ? "push" : (M > 0) === h ? "ok" : "ko") : null, cK(kp)); }
      if (km.sp) { const ph = pMargin(m, km.sp.x), h = ph >= 0.5; rows += row(crest(h ? g.home : g.away), "Hándicap", `${e(tShort(h ? g.home : g.away))} ${sg(h ? -km.sp.x : km.sp.x)}`, h ? ph : 1 - ph, fin ? (M === km.sp.x ? "push" : (M > km.sp.x) === h ? "ok" : "ko") : null, cK(h ? km.sp.p : 1 - km.sp.p)); }
      if (km.tot) { const po = pTotal(m, km.tot.L), ov = po >= 0.5; rows += row(sumIcon, `Total · esperamos ${Math.round(m.exp + (m.med || 0))}`, `${ov ? "Más" : "Menos"} de ${r1(km.tot.L)}${strong(ov ? po : 1 - po)}`, ov ? po : 1 - po, fin ? (T === km.tot.L ? "push" : (T > km.tot.L) === ov ? "ok" : "ko") : null, cK(ov ? km.tot.p : 1 - km.tot.p)); }
    }
    const q = qTiles(g, m);
    const val = v.val && !v.final ? `<section class="nf-val">${v.val.tm ? crest(v.val.tm) : sumIcon}<div style="flex-grow:1"><div class="t">★ VALOR · CUOTA 1.7+</div><b class="v">${e(v.val.txt)}</b></div><div class="o"><b>${v.val.odds.toFixed(2)}</b><div>IA ${pc(v.val.p)}% · ${v.val.book} ${pc(1 / v.val.odds)}%</div></div></section>` : "";
    const W = g.weather; const clima = g.indoor ? "Estadio techado" : W ? [W.t != null ? Math.round((W.t - 32) * 5 / 9) + " °C" : "", /[a-z]/i.test(W.txt || "") ? e(climaEs(W.txt)) : "", g.wind != null ? `viento ${Math.round(g.wind * 1.609)} km/h` : ""].filter(Boolean).join(" · ") : "";
    // Lesiones y suspensiones
    const injT = st.injT && [g.home, g.away].includes(st.injT) ? st.injT : g.away;
    const toggle = (key, cur) => `<div class="nf-seg two" role="group">${[g.away, g.home].map((a) => `<button data-${key}="${a}" aria-pressed="${a === cur}">${crest(a, "s")}${e(tShort(a))}</button>`).join("")}</div>`;
    const ORD = { QB: 0, RB: 1, WR: 2, TE: 3 };
    const list = D.inj.filter((i) => i.t === injT).sort((a, b) => (/out|reserve/i.test(b.s) - /out|reserve/i.test(a.s)) || ((ORD[a.pos] ?? 9) - (ORD[b.pos] ?? 9)));
    const shown = st.more === "inj" ? list : list.slice(0, 6);
    const injRows = shown.map((i) => { const p = D.byId.get(String(i.id)); return `<div class="nf-inj">${photo(p || { id: i.id, n: i.n, espn: !!i.id })}<div class="grow"><b>${e(i.n)}</b> <small>${e(i.pos)}${i.part ? " · " + e(partEs(i.part)) : ""} · ${e(ST_ES(i.s))}</small></div>${injChip(i)}</div>`; }).join("") || `<div class="nf-note">Sin lesiones reportadas.</div>`;
    const injMore = list.length > 6 && st.more !== "inj" ? `<button class="nf-more" data-more="inj">Ver las ${list.length} ⌄</button>` : "";
    // Alineación titular probable
    const luT = st.luT && [g.home, g.away].includes(st.luT) ? st.luT : g.away;
    const s = (D.starters || {})[luT] || {};
    const dep = (D.depth || {})[luT];
    let lu;
    if (dep && (dep.of || []).length) {
      const luG = ["of", "df", "st"].includes(st.luG) ? st.luG : "of";
      const OUTR = /out|reserve|suspen|doubtful/i;
      const rowsL = (dep[luG] || []).map(([pos, id, n, bid, bn]) => {
        const iS = D.injById.get(String(id)); let sub = "";
        if (iS && OUTR.test(iS.s) && bid) { sub = ` · entra por ${e(n || "titular")}`; id = bid; n = bn; }
        const p = D.byId.get(String(id)) || { id, n: n || "—", espn: !!id }; const i = D.injById.get(String(id));
        return `<div class="nf-inj">${photo(p)}<div class="grow"><b>${e(n || p.n)}</b><small>${e(DPOS_ES[pos] || pos)}${sub}</small></div>${i ? injChip(i) : '<span class="nf-chip ok">✓</span>'}</div>`;
      }).join("");
      lu = `<div class="nf-seg" role="group" aria-label="Unidad" style="margin-top:8px">${[["of", "Ataque"], ["df", "Defensa"], ["st", "Pateadores"]].map(([k, t]) => `<button data-lug="${k}" aria-pressed="${k === luG}">${t}</button>`).join("")}</div>${rowsL || '<div class="nf-note">Sin datos.</div>'}`;
    } else {
      lu = ["QB", "RB", "WR", "TE"].map((pos) => { const p = D.byId.get(String(s[pos])); return `<div class="nf-inj">${p ? photo(p) : '<span class="nf-ph">—</span>'}<div class="grow"><b>${p ? e(p.n) : "—"}</b><small>${POS_ES[pos]}</small></div>${p ? (injOf(p) ? injChip(injOf(p)) : '<span class="nf-chip ok">✓</span>') : ""}</div>`; }).join("");
    }
    const base = `<section class="nf-card">${head}${bookSeg}${rows}${q}<div class="nf-note">${e(tShort(g.away))} – ${e(tShort(g.home))}${clima ? " · " + clima : ""}</div></section>`;
    if (g.date) return base;                                     // partido del calendario: las lesiones y la alineación de hoy no son las de ese día
    return `${base}
      ${val}
      ${halfCard(g, sbOf(g))}
      ${topHTML(g)}
      <section class="nf-card"><div class="nf-h"><b>Lesiones y suspensiones</b><small>reporte oficial</small></div>${toggle("inj", injT)}<div>${injRows}</div>${injMore}</section>
      <section class="nf-card"><div class="nf-h"><b>Alineación titular</b><small>${(() => { const m = (Date.parse(g.utc) - Date.now()) / 60000; return lvState(g) !== "pre" ? "del partido" : m <= 90 ? "con inactivos oficiales" : "probable · inactivos 90 min antes"; })()}</small></div>${toggle("lu", luT)}<div>${lu}</div></section>`;
  }

  // Los 3 jugadores con más producción esperada de cada equipo (puntos de fantasía aproximados)
  const MAIN = { QB: "PY", RB: "RY", WR: "RECY", TE: "RECY" };
  function topPlayers(team, n = 3) {
    const exp = (p, k) => { const v = statVals(p, k).slice(-8); if (!v.length) return 0; let ws = 0, s = 0; v.forEach((x, i) => { const w = Math.pow(0.8, v.length - 1 - i); ws += w; s += w * x; }); return s / ws; };
    return D.players.filter((p) => p.t === team && MAIN[p.pos]).map((p) => {
      const i = injOf(p); if (i && /out|reserve|susp/i.test(i.s + (i.susp ? " susp" : ""))) return null;
      const sQB = ((D.starters || {})[team] || {}).QB; if (p.pos === "QB" && sQB && String(sQB) !== String(p.id)) return null;   // solo el QB titular
      const last = p.g.length ? p.g[p.g.length - 1][0] : 0; const recent = Math.max(...D.players.filter((q) => q.t === team).map((q) => (q.g.length ? q.g[q.g.length - 1][0] : 0)));
      if (last < recent - 2) return null;                       // sin jugar las últimas semanas
      const fp = exp(p, "PY") * 0.04 + exp(p, "PTD") * 4 + exp(p, "RY") * 0.1 + exp(p, "RECY") * 0.1 + exp(p, "REC") * 0.5;
      return { p, fp };
    }).filter(Boolean).sort((a, b) => b.fp - a.fp).slice(0, n).map(({ p }) => {
      const k = MAIN[p.pos] === "RECY" && dkLine(p, "RECY") == null && dkLine(p, "REC") != null ? "REC" : MAIN[p.pos];
      const dk = dkLine(p, k); const v = statVals(p, k);
      const line = dk != null ? dk : v.length ? Math.floor([...v.slice(-8)].sort((a, b) => a - b)[Math.floor(Math.min(8, v.length) / 2)]) + 0.5 : 0.5;
      const ev = propEval(p, k, line);
      return { p, k, line, dk: dk != null, ev, inj: injOf(p) };
    });
  }
  function topHTML(g) {
    const tT = st.topT && [g.home, g.away].includes(st.topT) ? st.topT : g.away;
    const rows = topPlayers(tT).map((r) => {
      if (!r.ev) return "";
      const over = r.ev.pOver >= 0.5, prob = over ? r.ev.pOver : 1 - r.ev.pOver;
      return `<button class="nf-pr" data-pid="${r.p.id}" data-k="${r.k}">${photo(r.p)}<span class="grow"><b class="n">${e(r.p.n)} <small>${e(r.p.pos)}</small></b><small>Esperamos <b style="color:var(--txt)">${r1(r.ev.med)}</b> ${e(SD[r.k].s)} · ${over ? "Más" : "Menos"} de ${r1(r.line)}${r.dk ? " DK" : ""} · últ. 5: ${r.ev.h5[0]}/${r.ev.h5[1]}</small></span>${r.inj ? injChip(r.inj) : ""}${pctBox(prob)}</button>`;
    }).join("");
    return `<section class="nf-card"><div class="nf-h"><b>Mejores jugadores probables</b></div>
      <div class="nf-seg two" role="group">${[g.away, g.home].map((a) => `<button data-top="${a}" aria-pressed="${a === tT}">${crest(a, "s")}${e(tShort(a))}</button>`).join("")}</div>${rows || '<div class="nf-note">Sin datos suficientes.</div>'}</section>`;
  }
  const climaEs = (t) => { const m = ({ Rain: "Lluvia", Snow: "Nieve", Sunny: "Soleado", Clear: "Despejado", Cloudy: "Nublado", "Mostly Cloudy": "Mayormente nublado", "Partly Cloudy": "Parcialmente nublado", "Partly Sunny": "Parcialmente soleado", "Mostly Sunny": "Mayormente soleado", Showers: "Chubascos", Windy: "Viento", Fog: "Niebla", Thunderstorms: "Tormentas", "Light Rain": "Llovizna", Flurries: "Nevada ligera" }); const k = Object.keys(m).find((x) => x.toLowerCase() === String(t || "").toLowerCase()); return k ? m[k] : t || ""; };

  function propsView(g) {
    const srch = `<div class="nf-srch"><label><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A93A1" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="nfQ" placeholder="Buscar jugador…" aria-label="Buscar jugador" value="${e(st.q)}"></label><button id="nfQb">Buscar</button></div>`;
    let res = "";
    if (st.qres) {
      res = `<section class="nf-card"><div class="nf-h"><b>Resultados</b><button class="nf-back" id="nfQx">✕</button></div>${st.qres.length ? st.qres.map((p) => `<button class="nf-pr" data-pid="${p.id}">${photo(p)}<span class="grow"><b class="n">${e(p.n)}</b><small>${e(POS_ES[p.pos] || p.pos)} · ${e(tShort(p.t))}</small></span>${crest(p.t, "s")}</button>`).join("") : '<div class="nf-note">No encontré a ese jugador entre los equipos que juegan esta semana.</div>'}</section>`;
    }
    const pT = st.pT && [g.home, g.away].includes(st.pT) ? st.pT : g.away;
    const top = bestProps([pT], st.more === "props" ? 12 : 3);
    const rows = top.map((r) => `<button class="nf-pr" data-pid="${r.p.id}" data-k="${r.k}">${photo(r.p)}<span class="grow"><b class="n">${e(lastName(r.p.n))} · ${r.over ? "Más" : "Menos"} de ${r1(r.line)} ${e(SD[r.k].s)}</b><small>esperamos ${r1(r.ev.med)} · últ. 5: ${r.ev.h5[0]}/${r.ev.h5[1]}</small></span>${pctBox(r.prob)}</button>`).join("");
    const sel = `<select class="nf-sel" id="nfPT" aria-label="Equipo">${[g.away, g.home].map((a) => `<option value="${a}"${a === pT ? " selected" : ""}>${e(tShort(a))}</option>`).join("")}</select>`;
    const more = !st.more || st.more !== "props" ? `<button class="nf-more" data-more="props">Ver más jugadores ⌄</button>` : "";
    return `${srch}<p class="nf-note" style="text-align:left;margin:-4px 2px 0">Busca a cualquier jugador para ver sus stats, líneas y % · al tocar uno se abre su análisis completo</p>${res}
      <section class="nf-card"><div class="nf-h">${crest(pT, "s")}<b>Mejores · líneas DraftKings</b>${sel}</div>${rows || '<div class="nf-note">DraftKings todavía no publica las props de este partido.</div>'}${rows ? more : ""}</section>`;
  }

  function playerView() {
    const p = D.byId.get(String(st.pid)); if (!p) { st.pid = null; return ""; }
    const ks = (POS_STATS[p.pos] || ["REC", "RECY"]).filter((k) => statVals(p, k).length >= 2 || dkLine(p, k) != null);
    if (!st.stat || !ks.includes(st.stat)) st.stat = ks.find((k) => dkLine(p, k) != null) || ks[0];
    const k = st.stat; const vals = statVals(p, k);
    const avgN = (kk) => { const v = statVals(p, kk).slice(-st.n); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
    const dk = dkLine(p, k);
    if (st.line == null) st.line = dk != null ? dk : Math.floor([...vals.slice(-8)].sort((a, b) => a - b)[Math.floor(Math.min(8, vals.length) / 2)] || 0) + 0.5;
    const ev = propEval(p, k, st.line); const i = injOf(p);
    const opp = oppOf(p); const g = D.games.find((x) => x.home === p.t || x.away === p.t);
    const grid = ks.map((kk) => `<button data-stat="${kk}" aria-pressed="${kk === k}"><span>${SD[kk].n}</span><b>${r1(avgN(kk))}</b></button>`).join("");
    const nSel = `<select class="nf-sel" id="nfN" aria-label="Partidos">${[3, 5, 8].map((n) => `<option value="${n}"${n === st.n ? " selected" : ""}>Últimos ${n}</option>`).join("")}</select>`;
    let card = "";
    if (ev) {
      const over = ev.pOver >= 0.5, prob = over ? ev.pOver : 1 - ev.pOver;
      const hc = (h) => (h[1] ? `${h[0]}/${h[1]}` : "—");
      const col = (h) => (h[1] && h[0] / h[1] >= 0.6 ? "var(--good)" : h[1] && h[0] / h[1] <= 0.4 ? "var(--bad)" : "var(--warn)");
      const W = g && g.weather;
      const clima = g ? (g.indoor ? "Techado" : W ? [W.t != null ? Math.round((W.t - 32) * 5 / 9) + " °C" : "", /[a-z]/i.test(W.txt || "") ? climaEs(W.txt) : ""].filter(Boolean).join(" · ") || "—" : "—") : "—";
      card = `<section class="nf-card" style="gap:12px">
        <div style="display:flex;gap:12px;align-items:flex-start"><div style="flex-grow:1"><div class="nf-note" style="text-align:left">${e(p.n)} · ${SD[k].n}</div><div style="font:700 22px var(--display)">${over ? "Más" : "Menos"} de ${r1(st.line)}</div><div class="nf-note" style="text-align:left">Esperamos <b style="color:var(--txt)">${r1(ev.med)}</b> · cuota aprox. 1.87</div></div>
        <div style="text-align:right"><div style="font:700 40px var(--display);color:${prob >= 0.55 ? "var(--good)" : "var(--warn)"};line-height:1">${pc(prob)}%</div><div class="nf-note">probabilidad</div></div></div>
        <div style="height:8px;border-radius:4px;background:var(--chip);overflow:hidden"><div style="width:${pc(prob)}%;height:8px;background:var(--good2)"></div></div>
        <div class="nf-res3"><div><span>Últ. 3</span><b style="color:${col(ev.h3)}">${hc(ev.h3)}</b></div><div><span>Últ. 5</span><b style="color:${col(ev.h5)}">${hc(ev.h5)}</b></div><div><span>Últ. 8</span><b style="color:${col(ev.h8)}">${hc(ev.h8)}</b></div></div>
        <div class="nf-fac"><span aria-hidden="true">🛡️</span><span class="g">Defensa ${opp ? e(tShort(opp)) : "rival"} ${DEF_TXT[k]}</span><b style="color:${ev.rk ? (ev.rk <= 10 ? "var(--bad)" : ev.rk >= 23 ? "var(--good)" : "var(--warn)") : "var(--muted)"}">${ev.rk ? `#${ev.rk} de 32` : "—"}</b></div>
        <div class="nf-fac"><span aria-hidden="true">🌬️</span><span class="g">Clima</span><b>${e(clima)}</b></div>
        <div class="nf-fac"><span aria-hidden="true">🩹</span><span class="g">Lesión</span><b style="color:${i ? "var(--bad)" : "var(--good)"}">${i ? e(ST_ES(i.s)) + (i.part ? " · " + e(partEs(i.part)) : "") : "Sin reporte"}</b></div>
        <div class="nf-btns" style="grid-template-columns:1fr"><button id="nfWhy">¿Por qué?</button></div>
        <div id="nfWhyT" hidden class="nf-note" style="text-align:left">${ev.dk != null ? `Partimos de la línea de DraftKings (${r1(ev.dk)}), que es lo que más acierta, y la movemos según sus partidos. ` : ""}Promedio de sus últimos 12 partidos (con más peso a los recientes): ${r1(ev.mu)}. Ajuste por la defensa rival (${ev.df >= 1 ? "permite" : "permite menos"} ${Math.round(Math.abs(ev.df - 1) * 100)}% ${ev.df >= 1 ? "más" : ""} que el promedio). Ranking: #1 = la defensa que menos permite.</div>
      </section>`;
    } else card = `<div class="nf-empty">Sin suficientes partidos para calcular este tipo de apuesta.</div>`;
    return `<button class="nf-back" id="nfBack">← Volver</button>
      <section class="nf-card"><div style="display:flex;align-items:center;gap:12px">${photo(p, "l")}<div style="flex-grow:1"><b style="font-size:17px">${e(p.n)}</b><div class="nf-note" style="text-align:left">${e(POS_ES[p.pos] || p.pos)} · ${e(tShort(p.t))}${opp ? ` vs ${e(tShort(opp))}` : ""}</div></div>${crest(p.t)}${i ? injChip(i) : ""}</div></section>
      <section class="nf-card" style="gap:12px"><div class="nf-h"><b>Tipo de apuesta</b>${nSel}</div><div class="nf-statgrid">${grid}</div>
      <div class="nf-line"><button aria-label="Bajar la línea" data-ln="-1">−</button><div><input id="nfLine" inputmode="decimal" value="${r1(st.line)}" aria-label="Línea"><span>${dk != null && Math.abs(dk - st.line) < 0.01 ? "línea DraftKings" : dk != null ? `DraftKings: ${r1(dk)} · tu línea` : "no está en DraftKings · tu línea"}</span></div><button aria-label="Subir la línea" data-ln="1">+</button></div></section>
      ${card}`;
  }

  // ---------------------------------------------------------------- rendimiento de las props por día
  let acT = 0, acN = null;
  async function loadAc() {
    if (Date.now() - acT < 12e4) return; acT = Date.now();
    try { const r = await fetch("data/registro/aciertos_nfl.json?h=" + Math.floor(Date.now() / 12e4), { cache: "no-store" }); if (r.ok) { const j = await r.json(); if (j && j.games) { acN = j.games; if (st.tab === "ia" && (st.sec === "rend" || (st.sec === "partido" && st.gm === "cal"))) render(); } } } catch (x) { /* sin datos todavía */ }
  }
  function rendView() {
    loadAc(); loadDias();
    const nomDe = (id) => (D.byId.get(String(id)) || {}).n || ((Object.values(diN || {}).find((g) => (g.nom || {})[id]) || { nom: {} }).nom[id] || [])[0] || "Jugador";
    return rendimientoHTML({ games: acN || {}, s: st, tipos: Object.keys(SD).map((k) => [k, SD[k].n]), unidad: Object.fromEntries(Object.keys(SD).map((k) => [k, SD[k].s])),
      nombre: nomDe, foto: (id, n) => photo(D.byId.get(String(id)) || { id, n, espn: true }) });
  }

  // ---------------------------------------------------------------- En vivo
  // Reloj de ESPN a minutos: "8:42" -> 8.7 · "45.0" o "0:45" (menos de 1 min) -> 0.75 · vacío -> cuarto completo
  function clkMin(c, p) {
    const full = p > 4 ? 10 : 15, t = String(c == null ? "" : c).trim();
    if (!t) return full;
    let v;
    if (t.includes(":")) { const [a, b] = t.split(":"); v = (parseFloat(a) || 0) + (parseFloat(b) || 0) / 60; }
    else v = (parseFloat(t) || 0) / 60;               // solo segundos
    return isFinite(v) ? Math.max(0, Math.min(full, v)) : full;
  }
  const clkTxt = (c) => { const t = String(c == null ? "" : c).trim(); if (!t || t.includes(":")) return t || "0:00"; const sec = Math.round(parseFloat(t) || 0); return `0:${String(sec).padStart(2, "0")}`; };
  const clkSec = (t) => { const m = String(t || "").match(/^(\d+):(\d+)$/); return m ? +m[1] * 60 + +m[2] : null; };
  const ordC = (q) => (+q === 1 ? "1er" : +q === 3 ? "3er" : q + "º");
  // Medio tiempo y fin de cuarto
  function pause(s) {
    const n = String(s.tname || "").toUpperCase(), q = s.period || 0, m = clkMin(s.clock, q), zero = m <= 0;
    if (m > 0.04 && m < (q > 4 ? 10 : 15)) return null;      // el reloj corre: ESPN dejó pegado el aviso de fin de cuarto
    if (/HALFTIME/.test(n) || (q === 2 && zero && s.state === "in")) return "Medio tiempo";
    if (/END_PERIOD|END_OF_PERIOD/.test(n) || (zero && s.state === "in" && q !== 4)) return q > 4 ? "Fin del tiempo extra" : `Fin del ${ordC(q)} cuarto`;
    return null;
  }
  // Curva real (nflverse 2019-2026, cada medio minuto, con el salto de la ofensiva de 2 minutos): fracción del total esperado que falta y su desviación
  const LIVE_MIN = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0, 16.0, 18.0, 20.0, 22.0, 24.0, 26.0, 28.0, 28.5, 29.0, 29.5, 30.0, 30.5, 31.0, 31.5, 32.0, 32.5, 33.0, 33.5, 34.0, 36.0, 38.0, 40.0, 42.0, 44.0, 46.0, 48.0, 50.0, 52.0, 54.0, 56.0, 58.0], LIVE_R = [0.0229, 0.0284, 0.0351, 0.0472, 0.059, 0.0713, 0.083, 0.0933, 0.1298, 0.1632, 0.1954, 0.2282, 0.2604, 0.297, 0.331, 0.3625, 0.394, 0.4263, 0.4584, 0.4835, 0.488, 0.4903, 0.4923, 0.5044, 0.5616, 0.5694, 0.5768, 0.5912, 0.6026, 0.6127, 0.6215, 0.6292, 0.6599, 0.6903, 0.722, 0.7539, 0.7853, 0.82, 0.8519, 0.8815, 0.9117, 0.944, 0.9751, 0.9976], LIVE_SD = [2.88, 3.11, 3.33, 3.75, 4.09, 4.41, 4.67, 4.89, 5.59, 6.06, 6.54, 7.04, 7.47, 7.83, 8.1, 8.42, 8.74, 9.06, 9.33, 9.51, 9.56, 9.58, 9.61, 9.69, 10.13, 10.17, 10.22, 10.3, 10.36, 10.42, 10.48, 10.51, 10.68, 10.91, 11.1, 11.41, 11.69, 11.85, 12.05, 12.25, 12.43, 12.66, 12.83, 12.96];
  const interp = (xs, ys, x) => { if (x <= xs[0]) return ys[0] * x / xs[0]; if (x >= xs[xs.length - 1]) return ys[ys.length - 1]; let i = 1; while (xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); };
  const remR = (mins) => mins <= 0 ? 0 : interp(LIVE_MIN, LIVE_R, mins);
  const remSD = (mins) => mins <= 0 ? 0.8 : interp(LIVE_MIN, LIVE_SD, mins);
  // Yardas que le faltan a quien tiene el balón para anotar ("BUF 32", "50"); null si no se sabe
  function toGoalOf(g, s) {
    if (!s.poss) return null; const t = String(s.possText || "").trim(); if (/^50$/.test(t)) return 50;
    const m = t.match(/([A-Z]+)\s+(\d+)/); if (!m) return null; const yl = +m[2];
    return yl === 50 ? 50 : m[1] === (s.poss === s.homeId ? g.home : g.away) ? 100 - yl : yl;
  }
  // ¿Cómo termina esta ofensiva? Touchdown, gol de campo o sin puntos. Regresión logística con ~357,000 jugadas (nflverse 2018-2026):
  // yarda, oportunidad, yardas por avanzar, reloj de la mitad y, al final del partido, el marcador. [constante, un peso por variable]
  const DRV_TD = [0.886, -1.671, -0.029, -0.274, 0.023, -0.494, 1.002, 0.354, 0.441, 1.129, -0.377, -0.789, -2.497, -0.314, -0.341, -0.454, -1.15, -0.832, -0.103, 0.466, -0.099, -1.449, 0.704, -2.537, 3.043, 0.045, -2.666, 0.563, -0.065, 0.115, -2.038, 1.04, 0.312, -2.83, -0.579, -0.313, -2.16, -2.183, 2.046, 1.94, -1.732, 2.203, -0.298];
  const DRV_FG = [0.357, -3.013, -0.468, -0.975, -0.313, -1.335, -0.212, 2.205, -0.013, 0.453, 0.37, -0.323, -3.773, 0.121, -0.124, -0.09, 0.161, -1.038, -0.366, 0.827, 0.845, -2.072, -1.238, -1.662, 7.876, 0.314, -0.867, 6.32, -2.584, 0.575, -12.101, -3.897, -1.06, 4.191, 0.514, 1.117, 0.818, -3.136, -3.547, -0.126, -1.883, -0.529, -1.547];
  function driveFeats(yl, dn, tg0, hs, gs, sd0) {
    const P = (x) => Math.max(0, x), I = (b) => (b ? 1 : 0), tg = Math.min(tg0, 25), h = hs / 60, t = gs / 60, sd = Math.max(-21, Math.min(21, sd0)), lt = Math.log(tg), L = P(6 - t) / 6, x = [yl / 100];
    for (const k of [5, 10, 20, 30, 38, 45, 60, 80]) x.push(P(k - yl) / k);
    for (const q of [2, 3, 4]) x.push(I(dn === q));
    for (const q of [1, 2, 3, 4]) x.push(I(dn === q) * lt);
    for (const q of [3, 4]) for (const k of [5, 20, 38, 60]) x.push(I(dn === q) * P(k - yl) / k);
    x.push(I(yl <= 10 && tg >= yl));
    for (const k of [0.5, 1, 2, 4]) x.push(P(k - h) / k);
    for (const k of [1, 2]) { const z = P(k - h) / k; x.push(z * yl / 100, z * P(38 - yl) / 38, z * I(dn === 4)); }
    x.push(L, L * I(sd > 0), L * I(sd <= -4), L * I(sd < 0 && sd >= -3), L * I(sd <= -4) * P(38 - yl) / 38, L * I(sd <= -4) * I(dn === 4), L * I(sd > 8));
    return x;
  }
  function driveProb(yl, dn, tg, hs, gs, sd) {
    const x = driveFeats(yl, dn, tg, hs, gs, sd), z = (w) => Math.exp(x.reduce((a, v, i) => a + v * w[i + 1], w[0])), a = z(DRV_TD), b = z(DRV_FG);
    return { td: a / (1 + a + b), fg: b / (1 + a + b), no: 1 / (1 + a + b) };
  }
  // Datos de la serie actual desde el texto de ESPN ("3rd & 1 at 50", "1st & Goal at SEA 5"); null en patadas y pausas
  // ---- Tiempo extra (regla 2025: los dos atacan una vez; después gana el primero que anote). Medido en 147 prórrogas, 2,328 jugadas (2017-2026) ----
  const OT_DT = 95, OT_Y0 = 65;     // segundos por serie y yarda de salida
  // ¿Es la primera serie de la prórroga? Con el tiempo de la serie se sabe exacto; si no llega, por el reloj
  const otAbre = (s, t) => { const q = s.lq || {}, pts = ((q.h || [])[4] || 0) + ((q.a || [])[4] || 0); return s.sh === s.sa && !pts && (s.el != null ? t + s.el >= 585 : t > 330); };
  const otProb = (yl, dn, tg, t, sd, abre) => driveProb(yl, dn, tg, t, sd < 0 || !abre ? Math.min(t, 120) : t, sd);
  // Finales posibles: [margen de quien ataca, puntos que se suman, probabilidad]
  function otFin(yl, dn, tg, t, sd, abre, n = 0) {
    const o = new Map(), add = (m, x, p) => { const k = m * 1000 + x; o.set(k, [m, x, ((o.get(k) || [0, 0, 0])[2]) + p]); };
    if (t <= 0 || n > 8 || sd > 0) { add(sd, 0, 1); return [...o.values()]; }
    const p = otProb(yl, dn, tg, t, sd, abre), t2 = t - (n ? OT_DT : OT_DT * Math.max(0.25, Math.min(1, yl / 70)));
    const sigue = (sd2, x, w) => { for (const [m, x2, q] of otFin(OT_Y0, 1, 10, t2, -sd2, false, n + 1)) add(-m, x + x2, q * w); };
    if (sd < 0) {                                       // responde: si no anota, pierde
      add(sd, 0, p.no); const d = sd + 6;
      if (d > 0) add(d, 6, p.td); else if (d === 0) { add(1, 7, p.td * 0.95); sigue(0, 6, p.td * 0.05); }
      else if (d === -1) { add(1, 8, p.td * 0.27); add(-1, 6, p.td * 0.27); sigue(0, 7, p.td * 0.46); }
      else if (d === -2) { add(-2, 6, p.td * 0.52); sigue(0, 8, p.td * 0.48); } else add(d, 6, p.td);
      const f = sd + 3; if (f > 0) add(f, 3, p.fg); else if (f === 0) sigue(0, 3, p.fg); else add(sd, 0, p.fg);
    } else if (abre) { sigue(7, 7, p.td); sigue(3, 3, p.fg); sigue(0, 0, p.no); }
    else { add(6, 6, p.td); add(3, 3, p.fg); sigue(0, 0, p.no); }
    return [...o.values()];
  }
  // ---- Últimos 5 minutos del 4º cuarto: finales posibles serie por serie (el empate sigue en la prórroga). Tabla de 2016-2022 y probado en 2023-2026 ----
  // Por resultado de la serie y quién va ganando: [se acaba el partido, parte del reloj que queda, yarda de la siguiente serie], con 15, 45, 90, 150, 240 y 390 s
  const Q4T = { "td-1": [[0.35,0.51,65.0],[0.12,0.53,64.0],[0.07,0.54,63.0],[0.02,0.58,62.0],[0.0,0.62,66.0],[0.0,0.68,70.0]], "td0": [[0.35,0.51,65.0],[0.11,0.54,65.0],[0.06,0.56,63.0],[0.01,0.61,64.0],[0.0,0.71,72.0],[0.0,0.69,74.0]], "td1": [[0.35,0.51,65.0],[0.11,0.54,65.0],[0.02,0.71,70.0],[0.0,0.78,72.0],[0.0,0.74,74.0],[0.0,0.71,74.0]], "fg-1": [[0.53,0.49,64.0],[0.27,0.47,62.0],[0.21,0.49,62.0],[0.08,0.58,64.0],[0.05,0.66,69.0],[0.02,0.74,74.0]], "fg0": [[0.83,0.56,72.0],[0.67,0.38,72.0],[0.49,0.58,74.0],[0.24,0.64,74.0],[0.14,0.59,75.0],[0.05,0.55,76.0]], "fg1": [[0.64,0.52,66.0],[0.4,0.47,64.0],[0.03,0.64,73.0],[0.01,0.71,74.0],[0.0,0.69,74.0],[0.0,0.65,75.0]], "no-1": [[0.75,0.46,65.0],[0.45,0.51,64.0],[0.24,0.58,62.0],[0.08,0.65,62.0],[0.02,0.71,65.0],[0.0,0.78,67.0]], "no0": [[0.73,0.44,69.0],[0.39,0.5,67.0],[0.12,0.62,70.0],[0.06,0.7,70.0],[0.02,0.71,71.0],[0.0,0.78,73.0]], "no1": [[0.85,0.57,78.0],[0.88,0.66,76.0],[0.58,0.6,76.0],[0.34,0.67,76.0],[0.18,0.7,76.0],[0.04,0.76,75.0]] }, Q4M = [15, 45, 90, 150, 240, 390];
  const q4Fila = (res, sd, t) => { const F = Q4T[res + Math.sign(sd)]; if (t <= Q4M[0]) return F[0]; for (let i = 1; i < 6; i++) if (t <= Q4M[i]) { const w = (t - Q4M[i - 1]) / (Q4M[i] - Q4M[i - 1]); return F[i].map((x, k) => x * w + F[i - 1][k] * (1 - w)); } return F[5]; };
  let q4OT = null;
  const q4Prorr = () => { if (!q4OT) { const o = {}; for (const [m, x, p] of otFin(OT_Y0, 1, 10, 600, 0, true)) for (const s of [1, -1]) { const k = m * s + "|" + x; (o[k] = o[k] || [m * s, x, 0])[2] += p / 2; } q4OT = Object.values(o); } return q4OT; };
  function q4Fin(yl, dn, tg, t, sd, memo = {}, n = 0) {
    const key = n ? [Math.round(yl / 4), Math.round(t / 6), sd].join() : null; if (key && memo[key]) return memo[key];
    const o = new Map(), add = (m, x, p) => { const k = m * 1000 + x, r = o.get(k); if (r) r[2] += p; else o.set(k, [m, x, p]); };
    const cierra = (m, x, p) => { if (m) add(m, x, p); else for (const [a, b, q] of q4Prorr()) add(a, x + b, p * q); };
    const listo = () => { const v = [...o.values()]; if (key) memo[key] = v; return v; };
    if (t < 4 || n > 7) { cierra(sd, 0, 1); return listo(); }
    const p = driveProb(yl, dn, tg, t, t, sd), d = sd + 6;
    const sigue = (res, m, x, w) => {
      if (w < 1e-5) return; const [e0, r, y] = q4Fila(res, sd, t); cierra(m, x, w * e0); if (e0 >= 1) return;
      const y0 = res === "no" && !n ? Math.max(20, Math.min(90, y + 22 - 0.33 * yl)) : y;
      for (const [a, b, q] of q4Fin(y0, 1, 10, t * r, -m, memo, n + 1)) add(-a, x + b, w * (1 - e0) * q);
    };
    if ([-2, 1, 5, -5].includes(d)) { sigue("td", d + 2, 8, p.td * 0.48); sigue("td", d, 6, p.td * 0.52); } else { sigue("td", d + 1, 7, p.td * 0.95); sigue("td", d, 6, p.td * 0.05); }
    sigue("fg", sd + 3, 3, p.fg); sigue("no", sd, 0, p.no);
    return listo();
  }
  let finC = { k: "", v: null };     // el último cálculo: la pantalla se redibuja muchas veces con la misma jugada
  // Marcadores finales posibles del partido (últimos 5 minutos y prórroga): [{a, h, p}]
  function otCalc(g, s) {
    const kc = [g.id, s.period, s.clock, s.sh, s.sa, s.poss, s.possText, s.dd, s.last, s.el].join("|"); if (finC.k === kc) return finC.v;
    const p = s.period || 1, q4 = p === 4 && clkMin(s.clock, p) > 0, ini = p === 4 && !q4;             // terminó el 4º empatado: todavía no se sabe quién recibe
    const t = ini ? 600 : clkMin(s.clock, p) * 60, D0 = ini ? null : driveNow(g, s), M = s.sh - s.sa;
    let home = s.poss ? s.poss === s.homeId : null; if (ini) home = null;
    // acaba de anotar (o de intentar el gol de campo): el balón es del otro
    if (!D0 && home != null && ((p > 4 && (home ? M : -M) > 0) || /extra point|field goal|touchdown|conversion|kick\)/i.test(s.last || ""))) home = !home;
    const abre = ini || otAbre(s, t), out = {};
    for (const hm of home == null ? [true, false] : [home]) for (const [m, x, q] of (q4 ? q4Fin : otFin)(D0 ? D0.yl : q4 ? 72 : OT_Y0, D0 ? D0.dn : 1, D0 ? Math.max(1, D0.tg) : 10, t, hm ? M : -M, q4 ? {} : abre)) {
      const mg = hm ? m : -m, tot = s.sh + s.sa + x, k = mg + "|" + tot; (out[k] = out[k] || { a: (tot - mg) / 2, h: (tot + mg) / 2, p: 0 }).p += q / (home == null ? 2 : 1);
    }
    finC = { k: kc, v: Object.values(out) }; return finC.v;
  }
  function driveNow(g, s) {
    const yl = toGoalOf(g, s), m = String(s.dd || "").match(/^(\d)\w\w\s*&\s*(\d+|goal|inches)/i), p = s.period || 1;
    if (yl == null || !m || pause(s) || s.state !== "in") return null;
    const dn = +m[1], tg = /goal/i.test(m[2]) ? yl : /inches/i.test(m[2]) ? 1 : +m[2], q = clkMin(s.clock, p) * 60, home = s.poss === s.homeId, sd = home ? s.sh - s.sa : s.sa - s.sh;
    if (dn < 1 || dn > 4 || !(yl > 0 && yl < 100)) return null;
    if (p > 4) { const abre = otAbre(s, q); return Object.assign({ tm: home ? g.home : g.away, dn, tg, yl, ot: true, abre, sd }, otProb(yl, dn, Math.max(1, tg), q, sd, abre)); }
    return Object.assign({ tm: home ? g.home : g.away, dn, tg, yl, goal: /goal/i.test(m[2]) }, driveProb(yl, dn, Math.max(1, tg), q + (p % 2 ? 900 : 0), q + (4 - p) * 900, sd));
  }
  function driveHTML(g, s) {
    const d = driveNow(g, s);
    if (!d) {   // patada, punto extra o pausa: la tarjeta se queda y avisa (en descanso y fin de cuarto no aplica)
      if (s.state !== "in" || pause(s)) return "";
      return `<div class="nf-drv"><div class="nf-drvh"><div class="grow"><b>Esperando el siguiente ataque</b><small>Hay patada, punto extra o una pausa. Touchdown y gol de campo vuelven en la próxima jugada.</small></div></div></div>`;
    }
    const td = pc(d.td), fg = pc(d.fg);
    const bar = (n, sub, v, col) => `<div class="nf-drvr"><div><span><b>${n}</b> <small>${sub}</small></span><b class="pp">${v}%</b></div><i><s style="width:${v}%;background:${col}"></s></i></div>`;
    return `<div class="nf-drv"><div class="nf-drvh">${crest(d.tm)}<div class="grow"><b>${e(tShort(d.tm))} tiene el balón</b><small>¿Qué puede anotar en este ataque?</small></div></div>
      ${bar("Touchdown", d.ot && !d.abre && d.sd > -6 ? "gana el partido" : "6 puntos + extra", td, "#16A34A")}${bar("Gol de campo", d.ot && !d.abre && d.sd > -3 ? "gana el partido" : d.ot && d.sd === -3 ? "empata" : "3 puntos", fg, "#F59E0B")}</div>`;
  }
  function liveCalc(g, s) {
    const m = g.model; if (!m) return null;
    const p = s.period || 1;
    const qLeft = clkMin(s.clock, p);
    const ps = pause(s); const rem = p > 4 ? qLeft : (4 - p) * 15 + qLeft; const f = Math.max(0, Math.min(1, rem / 60));
    let ep = 0;
    const toGoal = toGoalOf(g, s);
    if (toGoal != null && !pause(s)) { const e0 = Math.max(-0.5, Math.min(5.5, 6 - 0.065 * toGoal)); ep = s.poss === s.homeId ? e0 : -e0; }
    const M = s.sh - s.sa + m.margin * f + ep * Math.min(1, 0.4 + f);
    const sd = Math.max(13.5 * Math.sqrt(f), 0.8);
    const pH = Math.max(0.01, Math.min(0.99, Phi(M / sd)));      // con el partido en juego nada está decidido: tope de 99%
    // Total en vivo con la curva real de la NFL (2019-2025): cuánto de lo esperado falta según los minutos que quedan
    const T = p > 4 ? s.sh + s.sa + m.exp * f + Math.abs(ep) * 0.5 : s.sh + s.sa + m.exp * remR(rem) + Math.abs(ep) * 0.3;
    const sdT = p > 4 ? Math.max(13 * Math.sqrt(f), 0.8) : Math.max(remSD(rem) * Math.sqrt(m.exp / 45), 0.8);
    const qi = Math.min(p, 4) - 1; const endQ = (4 - Math.min(p, 4)) * 15;
    const curQ = p <= 4 ? m.exp * (remR(rem) - remR(endQ)) : 0; const nextQ = p < 4 ? m.exp * (remR(endQ) - remR(endQ - 15)) : 0;
    const half = ps === "Medio tiempo";
    const ot = p > 4 || (p === 4 && qLeft <= 0 && s.sh === s.sa);
    if (ot || (p === 4 && qLeft > 0 && qLeft <= 5)) {     // final del partido y tiempo extra: finales posibles, no una curva
      const F = otCalc(g, s), tope = (x) => Math.max(0.01, Math.min(0.99, x)), P = (f2) => F.reduce((x, r) => x + (f2(r) ? r.p : 0), 0), E = (f2) => F.reduce((x, r) => x + f2(r) * r.p, 0);
      const pH1 = P((r) => r.h > r.a), pA1 = P((r) => r.a > r.h), z = ot ? 1 : pH1 + pA1 || 1;
      return { ot, F, M: E((r) => r.h - r.a), T: E((r) => r.h + r.a), pH: tope(pH1 / z), pA: tope(pA1 / z), sdT, f, curQ: E((r) => r.h + r.a) - s.sh - s.sa, nextQ: 0, p: ot ? 5 : 4, half: false,
        por: (x) => tope(P((r) => r.h - r.a > x)), mas: (x) => (s.sh + s.sa > x ? 1 : tope(P((r) => r.h + r.a > x))) };
    }
    return { M, pH, pA: 1 - pH, T, sdT, f, curQ, nextQ, p, half, q3: m.exp * SH[2], q4: m.exp * SH[3] };
  }

  // Total por equipo al medio tiempo. Medido con 224 partidos de 2026 (448 equipos): dice 75% y acierta 75%; dice 87% y acierta 87%
  function eqMT(g, h, fin, res) {
    const T0 = h.tot ? h.tot.L : h.Tf, S0 = h.sp ? h.sp.x : h.Mf, s = (t) => ({ ic: crest(t), nm: e(tShort(t)) });
    return totEquipo({ a: s(g.away), h: s(g.home), ya: [h.as, h.hs], fin, b: [(T0 - S0) / 2, (T0 + S0) / 2], Ks: lineasEq(h.eq, [g.away, g.home]), mas: (l, x) => 1 - Phi((x - (h.Tf + (l ? h.Mf : -h.Mf)) / 2) / 6.7), res });
  }
  const finMT = (h) => finalMT(h.Tf, h.Mf, h.tot && h.tot.over, h.tot && h.tot.L);
  // Análisis al medio tiempo (lo hace la VPS en el descanso y se congela al empezar el 3er cuarto)
  function halfCard(g, s) {
    const h = g.half || (D.half || {})[g.id]; if (!h) return "";
    const fin = s.state === "post" || s.done, M = fin ? s.sh - s.sa : null, T = fin ? s.sh + s.sa : null, r = (d) => (!fin ? null : d === 0 ? "push" : d > 0 ? "ok" : "ko"), n = (t) => e(tShort(t)), nw = (x) => `<span class="nw">${x}</span>`, P = [];
    const L = g.lines || {}, A = kMain(g), kz = (x) => x && x.src === "Kalshi en vivo", t0 = A.tot ? A.tot.L : L.total, x0 = A.sp ? A.sp.x : L.spreadHome != null ? -L.spreadHome : null;
    if (h.win) P.push({ k: "GANADOR", v: n(h.win.tm), p: h.win.p, kp: h.win.kp, r: r(h.win.tm === g.home ? M : -M) });
    if (h.sp) P.push({ k: "HÁNDICAP", v: `${n(h.sp.tm)} ${nw(sg(h.sp.line))}`, p: h.sp.p, kp: h.sp.kp, an: x0 == null || x0 === h.sp.x ? "" : sg(h.sp.tm === g.home ? -x0 : x0), r: r(h.sp.tm === g.home ? M - h.sp.x : h.sp.x - M) });
    if (h.tot) P.push({ k: "TOTAL", v: `${h.tot.over ? "Más" : "Menos"} de ${nw(r1(h.tot.L))}`, p: h.tot.p, kp: h.tot.kp, r: r(h.tot.over ? T - h.tot.L : h.tot.L - T) });
    const lq = s.lq || g.lq || {}, R = (k, i) => (fin && (lq[k] || []).length > i ? lq[k][i] : null), [FA, FH] = finMT(h);
    const Q = (i) => ["a", "h"].map((k) => [(lq[k] || []).length > i ? lq[k][i] : "–"]);
    const v = h.val; let val = null;
    if (v) { const d = !fin ? 0 : v.k === "TOTAL" ? (v.over ? T - v.L : v.L - T) : v.tm === g.home ? M - v.x : v.x - M; val = { ic: v.tm ? crest(v.tm) : '<i class="sg">Σ</i>', v: v.k === "TOTAL" ? e(v.txt) : `${n(v.tm)} ${sg(v.line)}`, p: v.p, kp: v.kp, odds: v.odds, bk: v.bk === "DraftKings" ? "DraftKings" : "Kalshi", r: r(d), lim: "1.7+" }; }
    return mtCard({ a: { ic: crest(g.away), nm: n(g.away) }, h: { ic: crest(g.home), nm: n(g.home) }, tab: "Cuartos", as: h.as, hs: h.hs, fin: fin ? [s.sa, s.sh] : null, fijo: h.frozen, win: (fin ? M : h.Mf) >= 0 ? "h" : "a",
      C: [["Q1", ...Q(0)], ["Q2", ...Q(1)], ["Q3", [R("a", 2), Math.round(h.q3[1])], [R("h", 2), Math.round(h.q3[0])]], ["Q4", [R("a", 3), Math.round(h.q4[1])], [R("h", 3), Math.round(h.q4[0])]], ["Final", [fin ? s.sa : null, FA], [fin ? s.sh : null, FH]]],
      P, E: eqMT(g, h, [FA, FH], fin ? [s.sa, s.sh] : null), te: FA + FH, nota: h.tot && !kz(h.tot) ? `Con la línea de ${e(h.tot.src)}` : "", lin: [t0, h.tot && h.tot.src !== "antes del partido" ? h.tot.L : null], val });
  }
  // Colores de la barra: si los dos equipos usan tonos oscuros o parecidos, el local usa su color alterno
  function barCols(g) {
    const T = (a) => D.teams[a] || {}; const rgb = (h) => { const m = String(h || "").replace("#", ""); return m.length === 6 ? [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) : [128, 128, 128]; };
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let a = T(g.away).color || "#E31837", h = T(g.home).color || "#FFB612";
    if (lum(rgb(a)) < 40) a = T(g.away).alt || a;
    if (dist(rgb(a), rgb(h)) < 120 || lum(rgb(h)) < 40) h = T(g.home).alt && dist(rgb(a), rgb(T(g.home).alt)) >= 120 ? T(g.home).alt : "#C9CED6";
    return [a, h];
  }
  // Color del empate (tiempo extra): ámbar, o azul claro si algún equipo ya usa un tono parecido
  function empCol(g) {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16)), lejos = (x) => barCols(g).every((k) => { const a = rgb(x), b = rgb(k[0] === "#" ? k : "#" + k); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= 110; });
    return ["#F59E0B", "#38BDF8", "#4ADE80"].find(lejos) || "#F59E0B";
  }
  // Segundos desde el último dato en vivo (ESPN directo o VPS)
  const liveAge = (g) => { const t = Math.max((live.sb[g.id] || {}).t || 0, g.vT || 0); return t ? (Date.now() - t) / 1000 : 1e9; };
  // Cuartos con marcadores reales de la NFL (7–3, 10–7…) y % de ganar cada cuarto; ✓/✕ al terminar
  function qTiles(g, m) {
    if (!m.qs || !m.qw) return `<div class="nf-qs">` + [0, 1, 2, 3].map((i) => `<div>Q${i + 1}<b>${Math.round(m.qa[i])}–${Math.round(m.qh[i])}</b></div>`).join("") + `<div class="nffin">Final<b>${Math.round(m.pts[1])}–${Math.round(m.pts[0])}</b></div>` + "</div>";
    const S = sbOf(g), lq = S.lq || g.lq, fin = S.state === "post", Q4 = [0, 1, 2, 3];
    // Dos pronósticos distintos, cada uno con su calificación: quién gana el cuarto y el marcador más probable
    const real = Q4.map((i) => (lq && lq.h && lq.a && lq.h.length > i && lq.a.length > i && (fin || (S.period || 0) > i + 1) ? [lq.a[i], lq.h[i]] : null));
    const side = (a, h) => (h > a ? "H" : a > h ? "A" : "T"), ab = (k) => (k === "T" ? "Empate" : e(g[k === "H" ? "home" : "away"]));
    const pick = Q4.map((i) => { const [pH, pT, pA] = m.qw[i]; const k = pA >= pH && pA >= pT ? "A" : pH >= pT ? "H" : "T"; return [k, k === "T" ? pT : k === "H" ? pH : pA]; });
    const okW = Q4.map((i) => real[i] && side(...real[i]) === pick[i][0]), okS = Q4.map((i) => real[i] && real[i][0] === m.qs.a[i] && real[i][1] === m.qs.h[i]);
    const n = real.filter(Boolean).length, cnt = (ok) => (n ? `<span class="nf-qn">${ok.filter(Boolean).length} de ${n}</span>` : "");
    const res = (ok, t) => `<i class="${ok ? "ok" : "ko"}">${ok ? "✓" : "✕"} ${t}</i>`;
    const fa = m.qs.a.reduce((x, y) => x + y, 0), fh = m.qs.h.reduce((x, y) => x + y, 0);
    return `<div class="nf-qh"><b>¿Quién gana cada cuarto?</b>${cnt(okW)}</div>
      <div class="nf-qs four">${Q4.map((i) => `<div>Q${i + 1}<b>${pick[i][0] === "T" ? "Emp." : ab(pick[i][0])} ${pc(pick[i][1])}%</b>${real[i] ? res(okW[i], side(...real[i]) === "T" ? "empate" : ab(side(...real[i]))) : ""}</div>`).join("")}</div>
      <div class="nf-qh"><b>Marcador más probable</b>${cnt(okS)}</div>
      <div class="nf-qs">${Q4.map((i) => `<div>Q${i + 1}<b>${m.qs.a[i]}–${m.qs.h[i]}</b>${real[i] ? res(okS[i], `${real[i][0]}–${real[i][1]}`) : ""}</div>`).join("")}<div class="nffin">Final<b>${fa}–${fh}</b>${fin ? `<i>${S.sa}–${S.sh}</i>` : ""}</div></div>`;
  }
  // ---------------------------------------------------------------- prop en vivo: lo que lleva + lo que falta, ajustado por su uso y por cómo va el partido
  const PASS = { PY: 1, PC: 1, PTD: 1, INT: 1, REC: 1, RECY: 1 }, RUSH = { RY: 1, CAR: 1 };
  const USE = { PY: "ATT", PC: "ATT", PTD: "ATT", INT: "ATT", RY: "CAR", CAR: "CAR", REC: "TGT", RECY: "TGT" };
  const USE_IX = { ATT: IX.att, CAR: IX.car, TGT: IX.tgt }, USE_ES = { ATT: "pases", CAR: "acarreos", TGT: "veces buscado" };
  // casa: línea en vivo de la casa. Manda ella (70%) y lo nuestro pesa 30%, igual que con Kalshi al medio tiempo: la casa ve lesiones y rotaciones
  // Fórmula en vivo ajustada con jugadas reales de 2018-2022 y probada con 139 mil props de 2023-2026 en 5 momentos del partido:
  // los «Más» pasaron de decir 70% y acertar 64.5% a decir 69% y acertar 70.8%. [pesos de lo que falta], [forma de la distribución]
  const LVF = {
    PY: [[1.1658, -0.5829, -0.1159, 0.5252, -0.0717, -0.2423, 0.2001, -0.0483], [0.8484, -1.0251, 2.1692, -0.9775]],
    PC: [[1.1198, -0.7289, -0.0737, 0.6722, -0.0815, -0.2528, 0.1589, -0.1551], [2.6798, 0.6113]],
    PTD: [[1.0792, -0.2184, -0.0595, 0.2214, -0.0491, -0.3776, 0.0622, 0.1772], [8.5849, -0.0272]],
    REC: [[1.0224, -0.2757, -0.0046, 0.1906, -0.0876, -0.2074, -0.0066, 0.0317], [2.1601, 0.4191]],
    RECY: [[1.0249, -0.26, -0.0341, 0.2631, -0.0635, -0.2325, -0.0102, 0.0332], [0.1269, -2.0588, 2.7169, -1.3205]],
    RY: [[0.8897, -0.3125, 0.0596, 0.2614, -0.0492, 0.2497, 0.0006, 0.3105], [0.1991, -1.9345, 3.1692, -1.7259]],
    CAR: [[1.0029, -0.5808, -0.0724, 0.5838, -0.0489, 0.2813, 0.1562, -0.0431], [2.1736, 0.8174]]
  };
  // Cuánto le falta en promedio: lo esperado, su ritmo de hoy, el marcador y cuánto lo están usando (los pesos cambian con el tiempo)
  function lvFalta(k, mu, cur, d, uso, el, f) {
    const W = LVF[k][0], x = Math.max(0.25, Math.min(0.85, el)), w = (i) => W[2 * i] + W[2 * i + 1] * x, b = mu * f;
    const r = w(0) + w(1) * Math.min(4, el > 0 ? cur / el / Math.max(mu, 0.1) : 1) + w(2) * Math.max(-2.1, Math.min(2.1, d / 10)) + w(3) * (Math.min(2.5, uso) - 1);
    return Math.max(0.15 * b + 0.01, b * (el < 0.25 ? 1 + (r - 1) * (el / 0.25) : r));      // al empezar casi no hay datos de hoy: manda lo esperado
  }
  // Probabilidad de que lo que falta pase de "need": yardas con muchos juegos cortos y pocos enormes; lo demás, conteos
  function lvPasa(k, m, need, f) {
    const t = LVF[k][1]; if (m <= 0) return 0;
    if (t.length > 2) { const z = 1 / (1 + Math.exp(-t[2] - t[3] * Math.log(m))), mm = m / (1 - z); return (1 - z) * gammaOver(mm, Math.max(Math.exp(t[0]) * Math.pow(mm, 1 - Math.exp(t[1])), 0.1), need); }
    const r = Math.exp(Math.max(-3, Math.min(8, t[0] + t[1] * Math.log(Math.max(f, 0.005))))), q = m / (r + m); let c = 0, u = Math.exp(-r * Math.log1p(m / r));
    for (let i = 0; i <= Math.floor(need); i++) { c += u; u *= ((r + i) / (i + 1)) * q; }
    return Math.max(0, 1 - c);
  }
  function calcLive(p, k, line, { home, s, box, f, fin, casa }) {
    const el = 1 - f;
    const ev = propEval(p, k, line); if (!ev) return null;
    const b = box[String(p.id)] || {}; const cur = b[k] || 0;
    const d = p.t === home ? s.sh - s.sa : s.sa - s.sh;             // ventaja de su equipo
    const cd = Math.max(-14, Math.min(14, d));
    const gs = PASS[k] && !(k === "RY") ? 1 - cd * 0.012 : RUSH[k] ? 1 + cd * 0.012 : 1;   // perdiendo pasa más, ganando corre más
    const rateObs = el > 0.2 ? cur / el : null;                        // ritmo de este partido (por partido completo)
    const wObs = Math.min(0.45, 0.5 * el);                           // el ritmo del partido pesa más conforme avanza
    const perGame = rateObs != null ? (1 - wObs) * ev.ex + wObs * rateObs : ev.ex;
    const u = USE[k], uNow = b[u], uAvg = statVals(p, k).length ? p.g.slice(-8).reduce((a, r) => a + r[USE_IX[u]], 0) / Math.min(8, p.g.length) : null, nv = LVF[k];
    const usoR = uAvg > 0 && el > 0 ? (uNow || 0) / Math.max(uAvg * el, 0.5) : 1;
    const rem0 = nv ? (f > 0 ? lvFalta(k, ev.ex, cur, d, usoR, el, f) : 0) : Math.max(0, perGame * f * gs), dkv = casa ? casa(p, k) : null, hay = dkv != null && dkv > cur;
    // La línea de la casa es el punto medio: se pasa a promedio con la misma distribución antes de mezclar
    const mCasa = hay ? (nv ? mitad((m) => lvPasa(k, m, dkv - cur, f) < 0.5, 0.01, (dkv - cur) * 6 + 5) : dkv - cur) : null, rem = hay ? 0.3 * rem0 + 0.7 * mCasa : rem0;
    const sdR = Math.max(Math.sqrt(Math.max(f, 0.02)) * Math.max(0.45 * ev.ex, 3), 0.5);
    const pOver = (L) => { const need = L - cur; if (need < 0) return 1; if (fin) return 0; if (nv) return lvPasa(k, rem, need, f); return SD[k].d === "p" ? poisOver(rem, need) : 1 - Phi((need - rem) / sdR); };
    // "Esperamos" es el punto medio y nunca contradice el lado que se marca en la línea que se enseña
    const med = cur + (nv && nv[1].length > 2 && !fin ? mitad((x) => lvPasa(k, rem, x, f) > 0.5, 0, rem * 4 + 5) : rem), Lm = hay ? dkv : line;
    const exp = fin || cur > Lm ? Math.max(cur, med) : pOver(Lm) >= 0.5 ? Math.max(med, Lm + 0.1) : Math.min(med, Lm - 0.1);
    return { p, k, line, dkv: dkv != null && dkv > cur ? dkv : null, cur, exp, rem, pOver, d, gs, uNow, uExp: uAvg != null ? uAvg * el : null, u };
  }
  function liveView(g) {
    const s = sbOf(g);
    if (s.state === "pre" || !s.state) {
      const nx = D.games.filter((x) => lvState(x) === "in");
      return `<div class="nf-empty">${nx.length ? `Hay ${nx.length} partido${nx.length > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${e(tShort(g.away))} @ ${e(tShort(g.home))}</b> empieza ${e(when(g.utc))}.<br>El análisis en vivo aparece al empezar.</div>`;
    }
    const c = liveCalc(g, s); const fin = s.state === "post";
    const posH = !pause(s) && s.poss && s.poss === s.homeId, posA = !pause(s) && s.poss && s.poss === s.awayId;
    const ps = !fin && pause(s);
    const qTxt = fin ? "Final" : ps || (s.period > 4 ? "Tiempo extra · " + clkTxt(s.clock) : `${ordC(s.period)} cuarto · ${clkTxt(s.clock)}`);
    const board = `<section class="nf-live"><div class="nfst">${fin ? "" : ps ? '<em style="background:#D97706">⏸ DESCANSO</em>' : "<em>EN VIVO</em>"}<span>${e(qTxt)}</span><span style="flex-grow:1"></span><span>${fin ? "" : liveAge(g) > 90 ? "⟳ actualizando…" : `<span id="nfAct">${rp().txt()}</span>`}</span></div>
      <div class="nfsc"><div class="nftm">${crest(g.away, "l")}<span>${e(tShort(g.away))}${posA ? " 🏈" : ""}</span></div><div class="nfbig">${s.sa}<span>–</span>${s.sh}</div><div class="nftm">${crest(g.home, "l")}<span>${e(tShort(g.home))}${posH ? " 🏈" : ""}</span></div></div>
      ${!fin && !ps && s.dd ? `<div class="nfdd"><b>${e(s.dd)}</b><span>${e(s.possText)}${s.red ? " · zona roja" : ""}</span></div>` : ""}
      ${c && !fin ? `<div class="nfwp"><div><span>${c.ot ? "Ganar" : "Probabilidad de ganar"}</span><b>${e(g.away)} ${pc(c.pA)}% · ${c.ot && 100 - pc(c.pA) - pc(c.pH) > 0 ? `<em style="color:${empCol(g)}">empate ${100 - pc(c.pA) - pc(c.pH)}%</em> · ` : ""}${e(g.home)} ${pc(c.pH)}%</b></div><i style="background:${barCols(g)[1]}${c.ot ? ";display:flex" : ""}"><s style="width:${pc(c.pA)}%;background:${barCols(g)[0]}"></s>${c.ot ? `<s class="emp" style="width:${100 - pc(c.pA) - pc(c.pH)}%;background:${empCol(g)}"></s>` : ""}</i></div>` : ""}</section>`;
    let ana = "", liveVal = "";
    if (c && !fin) {
      const L = g.lines || {}; const favH = c.pH >= c.pA;
      const row = mkRow;
      const exH = (c.T + c.M) / 2, exA = (c.T - c.M) / 2;
      const KL = g.kalshiLive && Date.now() - Date.parse(g.kalshiLive.t) < 3 * 6e4 ? kMain(g, g.kalshiLive) : null;
      const sdM = Math.max(13.5 * Math.sqrt(c.f), 0.8);
      const kW = KL && KL.winH != null ? ` · Kalshi ${pc(favH ? KL.winH : 1 - KL.winH)}%` : "";
      // Cuota de cada selección: la de Kalshi (1 entre su precio) o la de DraftKings, de la misma línea que se muestra
      const DV = g.dkLive && Date.now() - Date.parse(g.dkLive.t) < 3 * 6e4 ? g.dkLive : null;
      const cuo = (o) => (o && o > 1 && o < 100 ? `<span class="nf-cuo"><small>Cuota</small><b>${o.toFixed(2)}</b></span>` : ""), cuoK = (p) => cuo(p > 0 ? 1 / p : null);
      let rows = row(crest(favH ? g.home : g.away), "Ganador", `${e(tShort(favH ? g.home : g.away))} gana`, kW.replace(" · ", ""), favH ? c.pH : c.pA, KL && KL.winH != null ? cuoK(favH ? KL.winH : 1 - KL.winH) : cuo(DV && (favH ? DV.mlHome : DV.mlAway)));
      const t99 = (p) => Math.max(0.01, Math.min(0.99, p)), pOverL = (x) => c.F ? c.mas(x) : s.sh + s.sa > x ? 1 : t99(1 - Phi((x - c.T) / c.sdT)), pHomeBy = (x) => c.F ? c.por(x) : t99(Phi((c.M - x) / sdM));
      // Una sola línea por mercado: Kalshi en vivo; si no hay, DraftKings en vivo; si tampoco, la de antes del partido
      const DL = DV;
      const cub = (hm) => { const x = KL.sp.x * (hm ? -1 : 1); return c.F && hm !== favH && x > 0 ? (c.ot && x < 3 ? "también si empatan · " : `gana o pierde por ${Math.floor(x)} o menos · `) : ""; };
      if (KL && KL.sp) { const ph = pHomeBy(KL.sp.x), hm = ph >= 0.5; rows += row(crest(hm ? g.home : g.away), "Hándicap · Kalshi", `${e(tShort(hm ? g.home : g.away))} ${sg(hm ? -KL.sp.x : KL.sp.x)}`, `${cub(hm)}Kalshi ${pc(hm ? KL.sp.p : 1 - KL.sp.p)}%`, hm ? ph : 1 - ph, cuoK(hm ? KL.sp.p : 1 - KL.sp.p)); }
      else if (DL && DL.spreadHome != null) { const ph = pHomeBy(-DL.spreadHome), hm = ph >= 0.5, o = hm ? DL.spreadHomeOdds : DL.spreadAwayOdds; rows += row(crest(hm ? g.home : g.away), "Hándicap · DraftKings", `${e(tShort(hm ? g.home : g.away))} ${sg(hm ? DL.spreadHome : -DL.spreadHome)}`, "", hm ? ph : 1 - ph, cuo(o)); }
      else if (L.spreadHome != null) { const pc0 = pHomeBy(-L.spreadHome); const hm = pc0 >= 0.5; rows += row(crest(hm ? g.home : g.away), "Hándicap · línea de antes", `${e(tShort(hm ? g.home : g.away))} ${sg(hm ? L.spreadHome : -L.spreadHome)}`, "", hm ? pc0 : 1 - pc0); }
      if (KL && KL.tot) { const po = pOverL(KL.tot.L); rows += row(sumIcon, "Total · Kalshi", `${po >= 0.5 ? "Más" : "Menos"} de ${r1(KL.tot.L)}`, `Esperamos ${Math.round(c.T)}<br>Kalshi ${pc(po >= 0.5 ? KL.tot.p : 1 - KL.tot.p)}%`, po >= 0.5 ? po : 1 - po, cuoK(po >= 0.5 ? KL.tot.p : 1 - KL.tot.p)); }
      else if (DL && DL.total != null) { const po = pOverL(DL.total), o = po >= 0.5 ? DL.over : DL.under; rows += row(sumIcon, "Total · DraftKings", `${po >= 0.5 ? "Más" : "Menos"} de ${r1(DL.total)}`, `Esperamos ${Math.round(c.T)}`, po >= 0.5 ? po : 1 - po, cuo(o)); }
      else if (L.total != null) { const po = pOverL(L.total); rows += row(sumIcon, "Total · línea de antes", `${po >= 0.5 ? "Más" : "Menos"} de ${r1(L.total)}`, `Esperamos ${Math.round(c.T)} puntos`, po >= 0.5 ? po : 1 - po); }
      // ★ Valor en vivo contra Kalshi (cuota 1.7+)
      if (KL) {
        let best = null;      // solo del mismo lado que el análisis de arriba (nunca "Más" arriba y "Menos" aquí)
        const vS = KL.sp ? KL.sp.x : DL && DL.spreadHome != null ? -DL.spreadHome : L.spreadHome != null ? -L.spreadHome : null, vT = KL.tot ? KL.tot.L : DL && DL.total != null ? DL.total : L.total, casa = vS == null || pHomeBy(vS) >= 0.5, mas = vT == null || pOverL(vT) >= 0.5;
        const tv = (o) => { if (o.tm ? (o.tm === g.home) !== casa : o.txt.startsWith("Más") !== mas) return; if (o.v != null && o.v < 1000) return; const odds = 1 / o.kp; if (odds >= 1.7 && odds <= 3.2 && o.p - o.kp >= 0.04 && o.p - o.kp <= 0.12 && (!best || o.p - o.kp > best.ev)) best = Object.assign(o, { odds, ev: o.p - o.kp }); };
        KL.spAll.forEach((r) => { const ph = pHomeBy(r.x); tv({ tm: g.home, txt: `${tShort(g.home)} ${sg(-r.x)}`, p: ph, kp: r.p, v: r.v }); tv({ tm: g.away, txt: `${tShort(g.away)} ${sg(r.x)}`, p: 1 - ph, kp: 1 - r.p, v: r.v }); });
        KL.totAll.forEach((r) => { const po = pOverL(r.L); tv({ tm: null, txt: `Más de ${r1(r.L)}`, p: po, kp: r.p, v: r.v }); tv({ tm: null, txt: `Menos de ${r1(r.L)}`, p: 1 - po, kp: 1 - r.p, v: r.v }); });
        if (best) liveVal = `<section class="nf-val">${best.tm ? crest(best.tm) : sumIcon}<div style="flex-grow:1"><div class="t">★ VALOR EN VIVO · CUOTA 1.7+</div><b class="v">${e(best.txt)}</b></div><div class="o"><b>${best.odds.toFixed(2)}</b><div>IA ${pc(best.p)}% · Kalshi ${pc(best.kp)}%</div></div></section>`;
      }
      // Marcador final más probable: uno que sí puede darse y que coincide con el ganador, el total y el hándicap de abajo
      const xT = KL && KL.tot ? KL.tot.L : DL && DL.total != null ? DL.total : L.total, xS = KL && KL.sp ? KL.sp.x : DL && DL.spreadHome != null ? -DL.spreadHome : L.spreadHome != null ? -L.spreadHome : null;
      const oT = xT != null ? pOverL(xT) >= 0.5 : null, oS = xS != null ? pHomeBy(xS) >= 0.5 : null;
      const okOT = (r, todo) => (favH ? r.h > r.a : r.a > r.h) && (!todo || ((oT == null || (r.a + r.h > xT) === oT) && (oS == null || (r.h - r.a > xS) === oS)));
      // El final más probable con ese ganador; si contradice el total o el hándicap, el siguiente que cumpla y que no sea mucho más raro
      const mejor = (k) => c.F.filter((r) => okOT(r, k)).sort((x, y) => y.p - x.p)[0], m1 = c.F && mejor(false), m2 = c.F && mejor(true), mpOT = m2 && m2.p >= 0.35 * m1.p ? m2 : m1;
      const mp = c.F ? mpOT || { a: s.sa, h: s.sh } : PNCore.nflMarcador({ sa: s.sa, sh: s.sh, eA: exA, eH: exH, ok: (a, h) => (favH ? h > a : a > h) && (oT == null || (a + h > xT) === oT) && (oS == null || (h - a > xS) === oS) });
      const qBox = c.half ? `<div class="nf-qs" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div>3er cuarto<b>${r1(c.q3)} pts</b></div><div>4º cuarto<b>${r1(c.q4)} pts</b></div></div>`
        : c.p <= 4 ? `<div class="nf-qs" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div>Resto del ${c.F ? "partido" : ordC(c.p) + " cuarto"}<b>${r1(c.curQ)} pts</b></div><div>${c.p < 4 ? `${ordC(c.p + 1)} cuarto<b>${r1(c.nextQ)} pts</b>` : "Último cuarto<b>—</b>"}</div></div>` : "";
      ana = `<section class="nf-card"><div class="nf-h"><b style="white-space:nowrap">Análisis IA en vivo</b><small>se actualiza en cada jugada</small></div><div class="nf-mp">Marcador probable <b>${mp.a}–${mp.h} = ${mp.a + mp.h}</b></div>${driveHTML(g, s)}${rows}${qBox}</section>${liveVal}`;
    }
    if (fin) {
      const v = gameView(g);
      ana = v ? `<section class="nf-card"><div class="nf-h"><b>¿Se cumplió el análisis de antes?</b></div>
        ${mkRow(crest(v.win.tm), "Ganador", `${e(tShort(v.win.tm))} gana`, "", v.win.p, resChip(v.win.res))}
        ${v.sp ? mkRow(crest(v.sp.tm), "Hándicap", `${e(tShort(v.sp.tm))} ${sg(v.sp.line)}`, "", v.sp.p, resChip(v.sp.res)) : ""}
        ${v.tot ? mkRow(sumIcon, "Total", `${v.tot.over ? "Más" : "Menos"} de ${r1(v.tot.line)}`, "", v.tot.p, resChip(v.tot.res)) : ""}</section>` : "";
    }
    // Props en vivo: lo que lleva + lo que falta, ajustado por su uso y por cómo va el partido
    const lT = st.lT && [g.home, g.away].includes(st.lT) ? st.lT : g.away;
    const box = live.box[g.id] || {};
    const f = c ? c.f : fin ? 0 : 1;
    const PV = !fin && g.pvLive && Date.now() - Date.parse(g.pvLive.t) < 3 * 6e4 ? g.pvLive.ps : {};
    const lvCtx = { home: g.home, s, box, f, fin, casa: (p, k) => { const v = (PV[String(p.id)] || {})[k]; return v == null ? null : v; } };
    const liveProp = (p, k, line) => calcLive(p, k, line, lvCtx);
    // Línea para apostar ahora, calculada con lo que lleva: la más probable que todavía paga 1.7 o más (cuota aprox. de una casa)
    const lineaViva = (r) => {
      if (r.dkv != null) { const q = r.pOver(r.dkv), ov = q >= 0.5; return { ov, L: r.dkv, p: ov ? q : 1 - q, dk: true }; }      // la de la casa, si la hay
      for (const ov of [true, false]) for (let L = Math.floor(r.cur) + 0.5; L <= r.exp * 2 + 30; L++) { const q = ov ? r.pOver(L) : 1 - r.pOver(L); if (q <= 0.563 && q >= 0.45) return { ov, L, p: q }; }
      return null;                                                  // ya no queda una línea que pague 1.7
    };
    // Los mejores jugadores del equipo (los mismos de Análisis IA) con su prop principal
    st.lpk = st.lpk || {};
    const lineFor = (p, k) => { const dk = dkLine(p, k); if (dk != null) return { line: dk, dk: true }; const v = statVals(p, k); return { line: v.length ? Math.floor([...v.slice(-8)].sort((a, b) => a - b)[Math.floor(Math.min(8, v.length) / 2)]) + 0.5 : 0.5, dk: false }; };
    const pr = !Object.keys(box).length ? [] : topPlayers(lT, 4).filter((t) => t.dk).map((t) => {
      const opts = (POS_STATS[t.p.pos] || [t.k]).filter((k) => k === t.k || statVals(t.p, k).length >= 3);
      const k = opts.includes(st.lpk[t.p.id]) ? st.lpk[t.p.id] : t.k; const LF = k === t.k ? { line: t.line, dk: true } : lineFor(t.p, k);
      const lp = liveProp(t.p, k, LF.line); if (!lp) return null; lp.opts = opts; lp.dkLine = LF.dk;
      const pO = lp.pOver(lp.line), ov = pO >= 0.5, prob = ov ? pO : 1 - pO;
      const dec = lp.cur > lp.line ? (ov ? "ok" : "ko") : null;
      return Object.assign(lp, { ov, prob, dec, sg: fin ? null : lineaViva(lp) });
    }).filter(Boolean);
    const sel = `<select class="nf-sel" id="nfLT" aria-label="Equipo">${[g.away, g.home].map((a) => `<option value="${a}"${a === lT ? " selected" : ""}>${e(tShort(a))}</option>`).join("")}</select>`;
    const sel1 = pr.find((r) => String(r.p.id) === String(st.lvp)) || null;
    const odds = (pp) => Math.max(1.03, 1 / Math.min(0.97, pp + 0.025));          // cuota aprox. con el margen normal de una casa
    // Tu línea y cuota: el % de la IA para la línea exacta de tu casa (la cuota es opcional)
    st.tlv = st.tlv || {};
    const tlCalc = (r, v) => {
      const L = parseFloat(String(v.L || "").replace(",", ".")), C = parseFloat(String(v.C || "").replace(",", "."));
      if (!isFinite(L)) return { html: '<div class="nf-note" style="text-align:left">Escribe la línea de tu casa para ver el %.</div>' };
      const pO = r.pOver(L), q = v.side === "u" ? 1 - pO : pO;
      const need = isFinite(C) && C > 1 ? 1 / C : null, valor = need != null && C >= 1.7 && q - need >= 0.02;
      return { q, L, C, valor, html: `<div class="nf-tlres"><div class="nf-tlrow"><span>${v.side === "u" ? "Menos" : "Más"} de <b>${r1(L)}</b> ${e(SD[r.k].s)}</span><b class="pp" style="color:${q >= 0.55 ? "var(--ok,#15803D)" : "#B45309"}">${pc(q)}%</b></div>
        <i class="nf-tlbar"><s style="width:${pc(q)}%;background:${q >= 0.55 ? "#16A34A" : "#D97706"}"></s></i>
        ${need != null ? `<div class="nf-tlrow" style="font-size:12.5px;color:var(--muted)"><span>Tu cuota ${C.toFixed(2)} pide acertar</span><b style="color:var(--txt)">${pc(need)}%</b></div>` : ""}</div>
        ${valor ? `<div class="nf-tlval"><b aria-hidden="true">★</b><div><b>Valor · IA ${pc(q)}% contra ${pc(need)}%</b><small>La IA le da más % del que pide tu cuota</small></div></div>` : ""}` };
    };
    const tuLinea = (r) => {
      const key = r.p.id + "|" + r.k, v = st.tlv[key] || (st.tlv[key] = { side: r.ov ? "o" : "u", L: "", C: "" });
      if (String(st.tl) !== String(r.p.id)) return `<button class="nf-tlbtn" data-tlopen="${r.p.id}">✎ Poner tu línea y cuota</button>`;
      const R0 = tlCalc(r, v);
      return `<div class="nf-tl" data-tlkey="${key}"><div class="nf-tlh"><b>Tu línea y cuota</b><button class="nf-tlx" data-tlclose="1" aria-label="Cerrar">×</button></div>
        <div class="nf-seg" role="group" aria-label="Lado">${[["o", "Más"], ["u", "Menos"]].map(([k2, t]) => `<button data-tlside="${k2}" aria-pressed="${v.side === k2}">${t}</button>`).join("")}</div>
        <div class="nf-tlin"><label>Línea de tu casa<input id="nfTlL" inputmode="decimal" value="${e(v.L)}" placeholder="${r1(r.line)}"></label><label>Cuota (opcional)<input id="nfTlC" inputmode="decimal" value="${e(v.C)}" placeholder="1.85"></label></div>
        <div id="nfTlRes">${R0.html}</div>
        <div class="nf-note" style="text-align:left">Se recalcula en cada jugada con lo que lleva y cómo va el partido.</div></div>`;
    };
    live.tlCtx = { pr, tlCalc };
    // Jugando o en banca: la ofensiva solo está en el campo cuando su equipo tiene el balón y hay jugada marcada
    const campo = (tm) => {
      if (!pause(s) && !s.poss) return "";                        // sin el dato, no se inventa
      const ata = pause(s) || !s.poss || !s.dd ? null : s.poss === s.homeId ? g.home : s.poss === s.awayId ? g.away : null, on = ata === tm;
      return `<div class="nf-campo ${on ? "on" : ""}" role="status"><i aria-hidden="true"></i><b>${on ? "Jugando" : "En banca"}</b></div>`;
    };
    let card = "";
    if (sel1 && !fin) {
      const r = sel1; const step = SD[r.k].d === "p" ? 1 : r.k === "PY" ? 5 : r.k === "RY" || r.k === "RECY" ? 2 : 1;
      const lines = []; for (let L = Math.floor(r.cur) + 0.5; L <= r.exp * 2 + 20; L += step) lines.push(L);
      const safe = lines.filter((L) => r.pOver(L) >= 0.8).pop();
      const val = lines.find((L) => { const q = r.pOver(L); return q <= 0.48 && q >= 0.36 && L > r.exp; });
      const sug = (L, lab, cls) => { const q = r.pOver(L); return `<div class="nf-sug ${cls}"><div class="grow"><div class="lab">${lab}</div><b>Más de ${r1(L)}</b><small>Gana si hace más de ${r1(L)} ${e(SD[r.k].s)}</small></div><div style="text-align:right"><b class="pp">${pc(q)}%</b><small>cuota aprox. <b>${odds(q).toFixed(2)}</b></small></div></div>`; };
      const usoTxt = r.uNow != null && r.uExp ? `${r1(r.uNow)} ${USE_ES[r.u]} (${r.uNow > r.uExp * 1.15 ? "más" : r.uNow < r.uExp * 0.85 ? "menos" : "igual"} que su promedio)` : "";
      const gsTxt = Math.abs(r.d) >= 9 ? (r.d > 0 ? `va arriba por ${r.d}: corre más, pasa menos` : `va abajo por ${-r.d}: pasa más, corre menos`) : Math.abs(r.d) > 0 ? `${r.d > 0 ? "arriba" : "abajo"} por ${Math.abs(r.d)}: ritmo normal` : "empatados: ritmo normal";
      card = `<section class="nf-card" style="gap:10px"><div style="display:flex;align-items:center;gap:10px">${photo(r.p, "l")}<div style="flex-grow:1"><b style="font-size:16px">${e(r.p.n)}</b><div class="nf-note" style="text-align:left">${e(r.p.pos)} · ${SD[r.k].n}</div></div>${crest(r.p.t)}<button class="nf-tlx" data-lvx="1" aria-label="Cerrar ${e(r.p.n)}">×</button></div>
        <div class="nf-res3"><div><span>Lleva</span><b>${r1(r.cur)}</b></div><div><span>Esperamos</span><b>${r1(r.exp)}</b></div><div><span>Línea antes</span><b>${r1(r.line)}</b></div></div>
        <div class="nf-frozen">📈 <b>Ajuste por el partido:</b> ${[usoTxt, gsTxt].filter(Boolean).join(" · ")}</div>
        ${tuLinea(r)}
        <b style="font-size:13.5px">¿Qué apostar ahora?</b>
        ${safe != null ? sug(safe, "MUY PROBABLE · PAGA POCO", "g") : ""}${val != null ? sug(val, "PAGA BIEN · RIESGO MEDIO", "a") : ""}
        ${safe == null && val == null ? '<div class="nf-note">Sin una línea clara ahora; revisa en unos minutos.</div>' : ""}
        <div class="nf-note" style="text-align:left">Líneas calculadas por la IA con lo que lleva y cómo va el partido. Cuota aprox. = lo que pagaría una casa por ese %; verifica la de tu casa.</div>${campo(r.p.t)}</section>`;
    }
    const props = pr.length ? `<section class="nf-card"><div class="nf-h">${crest(lT, "s")}<b>Props en vivo</b>${sel}</div>${pr.map((r) => `<div class="nf-prw"><button class="nf-pr tl" data-lvp="${r.p.id}" aria-pressed="${sel1 === r}">${photo(r.p)}<span class="grow"><b class="n">${e(r.p.n)}</b><small>lleva <b style="color:var(--txt)">${r1(r.cur)}</b><br>esperamos ${r1(r.exp)}</small></span>${fin ? resChip(r.cur > r.line === r.ov ? "ok" : "ko") : r.sg ? `<span class="nf-lv"><small>${r.sg.dk ? "DraftKings" : "línea IA"}</small><b>${r.sg.ov ? "Más" : "Menos"} ${r1(r.sg.L)}</b><small><i class="${r.sg.p < 0.55 ? "mid" : ""}">${pc(r.sg.p)}%</i>${r.sg.dk ? " en vivo" : ` · cuota ≈${odds(r.sg.p).toFixed(2)}`}</small></span>` : `<span class="nf-lv"><small>sin línea<br>de 1.7+</small></span>`}<span aria-hidden="true" style="color:var(--faint)">›</span></button><div class="nf-prbar"><select class="nf-statsel" data-lpk="${r.p.id}" aria-label="Estadística de ${e(r.p.n)}">${r.opts.map((k) => `<option value="${k}"${k === r.k ? " selected" : ""}>${STAT_FULL[k] || SD[k].n}</option>`).join("")}</select>${fin ? "" : `<button class="nf-tlmini${String(st.tl) === String(r.p.id) ? " on" : ""}" data-tlopen="${r.p.id}" aria-label="Poner mi línea y cuota para ${e(r.p.n)}">✎ Tu línea</button>`}</div></div>`).join("")}${!fin ? '<div class="nf-note" style="text-align:left">Toca un jugador para ver sus líneas sugeridas</div>' : ""}</section>${card}` : "";
    const last = !fin && s.last ? `<div class="nf-last"><b>Última jugada:</b> ${e(s.last)}</div>` : "";
    const hc = halfCard(g, s);
    return board + (pause(s) === "Medio tiempo" && hc ? hc : ana + hc) + props + last;
  }

  // ---------------------------------------------------------------- Odds (movimiento de líneas)
  // Gráfica de escalones: pts = [[tiempo, valor], ...]
  function stepChart(pts, fmt, goodUp, endLbl) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = (y1 - y0) * 0.25 || 1, lo = y0 - pad, hi = y1 + pad;
    const W = 340, Hh = 140, X = (x) => 34 + ((x - x0) / Math.max(1, x1 - x0)) * (W - 46), Y = (y) => 10 + (1 - (y - lo) / (hi - lo)) * (Hh - 30);
    let d = `M${X(xs[0]).toFixed(1)} ${Y(ys[0]).toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += ` L${X(xs[i]).toFixed(1)} ${Y(ys[i - 1]).toFixed(1)} L${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`;
    const diff = ys[ys.length - 1] - ys[0];
    const col = !diff ? "#5B6472" : (goodUp ? diff > 0 : diff < 0) ? "#15803D" : "#B91C1C";
    return `<svg class="nf-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Movimiento"><line x1="34" x2="${W - 8}" y1="${Y(ys[0])}" y2="${Y(ys[0])}" stroke="#E3E6EB" stroke-dasharray="4 4"/>
      <path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(xs[xs.length - 1])}" cy="${Y(ys[ys.length - 1])}" r="4" fill="${col}"/>
      <text x="2" y="${Y(y1) + 4}" font-size="10" fill="#8A93A1">${fmt(y1)}</text>${y1 !== y0 ? `<text x="2" y="${Y(y0) + 4}" font-size="10" fill="#8A93A1">${fmt(y0)}</text>` : ""}
      <text x="34" y="${Hh - 4}" font-size="10" fill="#8A93A1">abrió</text><text x="${W - 8}" y="${Hh - 4}" font-size="10" fill="#8A93A1" text-anchor="end">${endLbl}</text></svg>`;
  }
  function series(rows, f, endT) {
    let pts = rows.map((r) => [r[0] === "open" ? null : Date.parse(r[0]), f(r)]).filter((x) => x[1] != null && isFinite(x[1]));
    if (!pts.length) return null;
    const t0 = (pts.find((p) => p[0]) || [Date.now()])[0] - 36e5;
    pts = pts.map((p) => [p[0] || t0, p[1]]);
    if (pts.length === 1 || pts[pts.length - 1][0] < endT) pts.push([endT, pts[pts.length - 1][1]]);
    return pts;
  }
  function oddsView(g) {
    const H = ((D.hist || {})[g.id] || []).filter((r) => r);
    const pre = lvState(g) === "pre"; const endLbl = pre ? "ahora" : "cierre";
    const kinds = { total: "Total", sp: "Hándicap", ml: "Ganador", props: "Props" };
    const seg = `<div class="nf-seg" style="grid-template-columns:repeat(4,minmax(0,1fr))" role="group">${Object.entries(kinds).map(([k, n]) => `<button data-ok="${k}" aria-pressed="${st.oKind === k}">${n}</button>`).join("")}</div>`;
    if (st.oKind === "props") return seg + propsMoves(g);
    // Jugadores que pesan (40+ yardas por partido) y que quedaron fuera en los últimos 6 días
    const fuera = (t) => (D.inj || []).filter((i) => i.t === t && /out|reserve|doubt|susp/i.test(i.s) && Date.parse(g.utc) - Date.parse(i.d) < 6 * 864e5 && Date.parse(i.d) < Date.parse(g.utc)).map((i) => { const p = D.byId.get(String(i.id)), v = p ? p.g.slice(-6) : []; return { n: i.n, y: v.length ? v.reduce((a, r) => a + r[IX.py] + r[IX.ry] + r[IX.recy], 0) / v.length : 0 }; }).filter((x) => x.y >= 40).sort((a, b) => b.y - a.y).map((x) => x.n);
    const lect = LECT.html({ lg: "nfl", filas: H, home: tShort(g.home), away: tShort(g.away), crest: (k) => crest(k === "h" ? g.home : g.away, "s"), fueraH: fuera(g.home), fueraA: fuera(g.away), viento: g.wind, techo: g.indoor, pT: g.model && g.model.total === H.reduce((x, r) => (r[1] != null ? r[1] : x), null) ? g.model.pOver : null, pH: g.model && g.model.spreadHome === H.reduce((x, r) => (r[2] != null ? r[2] : x), null) ? g.model.pCoverHome : null, pre });
    // Lado (contraparte)
    const sides = st.oKind === "total" ? [["o", "Más"], ["u", "Menos"]] : [["a", tShort(g.away), g.away], ["h", tShort(g.home), g.home]];
    let side = st.oSide && sides.some((x) => x[0] === st.oSide) ? st.oSide : sides[0][0];
    const sideSeg = `<div class="nf-seg two" role="group" aria-label="Lado">${sides.map(([k, n, ab]) => `<button data-os="${k}" aria-pressed="${k === side}">${ab ? crest(ab, "s") : ""}${e(n)}</button>`).join("")}</div>`;
    const HK = ((D.hist || {})["k:" + g.id] || []).filter((r) => r);
    const ob = HK.length && st.oBook === "k" ? "k" : "dk";
    const bookSeg = HK.length ? `<div class="nf-seg two" role="group" aria-label="Casa"><button data-ob="dk" aria-pressed="${ob === "dk"}">DraftKings</button><button data-ob="k" aria-pressed="${ob === "k"}">Kalshi</button></div>` : "";
    const HH = ob === "k" ? HK : H;
    if (!HH.length) return lect + seg + sideSeg + `<div class="nf-empty">Todavía no hay movimiento guardado para este partido. Se registra cada vez que DraftKings cambia algo.</div>`;
    const endT = pre ? Date.now() : Math.max(...HH.filter((r) => r[0] !== "open").map((r) => Date.parse(r[0])), 0) || Date.now();
    const inv = (x) => (x ? 1 / x : null);
    let lineS = null, oddS = null, fmt, goodUp, title, meaning = "";
    if (st.oKind === "total") {
      lineS = series(HH, (r) => r[1], endT); oddS = ob === "k" ? series(HH, (r) => (r[2] == null ? null : side === "o" ? inv(r[2]) : inv(1 - r[2])), endT) : series(HH, (r) => (side === "o" ? r[5] : r[6]), endT);
      fmt = (v) => r1(v); goodUp = side === "u"; title = `${side === "o" ? "Más" : "Menos"} de`;
    } else if (st.oKind === "sp") {
      const ix = ob === "k" ? 3 : 2;
      lineS = series(HH, (r) => (r[ix] == null ? null : side === "h" ? r[ix] : -r[ix]), endT); oddS = ob === "k" ? null : series(HH, (r) => (side === "h" ? r[7] : r[8]), endT);
      fmt = (v) => sg(v); goodUp = true; title = `${tShort(side === "h" ? g.home : g.away)}`;
    } else {
      oddS = ob === "k" ? series(HH, (r) => inv(side === "h" ? r[4] : r[5]), endT) : series(HH, (r) => (side === "h" ? r[3] : r[4]), endT); fmt = (v) => v.toFixed(2); goodUp = true; title = `${tShort(side === "h" ? g.home : g.away)} gana`;
    }
    const main = lineS || oddS;
    if (!main) return lect + seg + bookSeg + sideSeg + `<div class="nf-empty">Sin datos de esta línea.</div>`;
    const first = main[0][1], last = main[main.length - 1][1], diff = last - first;
    const easier = st.oKind === "ml" ? diff > 0 : goodUp ? diff > 0 : diff < 0;    // la apuesta paga más o es más fácil
    if (!diff) meaning = "Sin movimiento desde que abrió.";
    else if (st.oKind === "total") meaning = side === "o" ? (diff < 0 ? `La línea bajó: el <b>Más</b> quedó más fácil, porque el dinero entró al <b>Menos</b>.` : `La línea subió: el <b>Más</b> quedó más difícil, porque el dinero entró al <b>Más</b>.`) : (diff < 0 ? `La línea bajó: el <b>Menos</b> quedó más difícil, porque el dinero entró al <b>Menos</b>.` : `La línea subió: el <b>Menos</b> quedó más fácil, porque el dinero entró al <b>Más</b>.`);
    else if (st.oKind === "sp") meaning = diff > 0 ? `<b>${e(title)}</b> recibe más puntos: el dinero está entrando al rival.` : `<b>${e(title)}</b> recibe menos puntos: el dinero está entrando a este equipo.`;
    else meaning = diff > 0 ? `La cuota de <b>${e(title)}</b> subió: el dinero va al rival.` : `La cuota de <b>${e(title)}</b> bajó: el dinero entra a este equipo.`;
    const oddTxt = oddS && st.oKind !== "ml" ? `<div class="nf-mv"><span>Cuota</span><span style="flex-grow:1"></span><b>${oddS[0][1].toFixed(2)}</b><span>→</span><b>${oddS[oddS.length - 1][1].toFixed(2)}</b></div>` : "";
    // Resultado al terminar
    const s = live.sb[g.id] || {}; const done = s.done || g.done; let res = "";
    if (done) {
      const sh = s.done ? s.sh : g.sh, sa = s.done ? s.sa : g.sa;
      let ok = null;
      if (st.oKind === "total") ok = last === sh + sa ? null : side === "o" ? sh + sa > last : sh + sa < last;
      else if (st.oKind === "sp") { const c = (side === "h" ? sh - sa : sa - sh) + last; ok = c === 0 ? null : c > 0; }
      else ok = side === "h" ? sh > sa : sa > sh;
      res = `<div class="nf-mv">Terminó ${sa}–${sh} · <b>${e(title)} ${st.oKind === "ml" ? "" : fmt(last)}</b> ${ok == null ? '<span class="nf-res push">Empate</span>' : ok ? '<span class="nf-res ok">✓ Se dio</span>' : '<span class="nf-res ko">✕ No se dio</span>'}</div>`;
    }
    return lect + seg + bookSeg + sideSeg + `<section class="nf-card"><div class="nf-h">${crest(g.away, "s")}${crest(g.home, "s")}<b>${e(tShort(g.away))} @ ${e(tShort(g.home))}</b><small>${ob === "k" ? "Kalshi" : "DraftKings"}</small></div>
      <div class="nf-mv"><span>${e(title)}</span><span style="flex-grow:1"></span><span>Abrió <b>${fmt(first)}</b></span><span>→</span><span>${pre ? "Ahora" : "Cierre"} <b class="${diff ? (easier ? "up" : "dn") : ""}">${fmt(last)}</b></span></div>
      ${stepChart(main, fmt, st.oKind === "ml" ? true : goodUp, endLbl)}${oddTxt}<div class="nf-note" style="text-align:left">${meaning}</div>${res}</section>`;
  }
  // Movimiento de las líneas de props (DraftKings): mejores jugadores primero y los que más se movieron
  function propsMoves(g) {
    const fin = (live.sb[g.id] || {}).done || g.done, pre = lvState(g) === "pre";
    const block = (team) => {
      const rows = topPlayers(team).filter((r) => r.dk).map((r) => {
        const pr = (D.props || {})[String(r.p.id)][r.k]; const cur = pr[0]; const H = (D.hist || {})[`p:${r.p.id}:${r.k}`] || [];
        const first = pr[1] != null ? pr[1] : H.length ? H[0][1] : cur, ys = [first, ...H.map((x) => x[1]), cur], y0 = Math.min(...ys), y1 = Math.max(...ys);
        const box = live.box[g.id] && live.box[g.id][String(r.p.id)], v = box ? box[r.k] || 0 : null, ev = propEval(r.p, r.k, cur), s = ev && ev.pOver >= 0.5;
        const res = fin && v != null && ev ? `<div class="nf-mv">Hizo <b>${v}</b> · ${s ? "Más" : "Menos"} de ${r1(cur)} ${resChip(v === cur ? "push" : (v > cur) === s ? "ok" : "ko")}</div>` : "";
        const spark = y1 > y0 ? `<svg width="56" height="22" viewBox="0 0 56 22" aria-hidden="true"><polyline fill="none" stroke="#5B6472" stroke-width="2" points="${ys.map((y, i) => `${(i / (ys.length - 1)) * 54 + 1},${20 - ((y - y0) / (y1 - y0)) * 18}`).join(" ")}"/></svg>` : "";
        const L = LECT.jugador({ sec: [["open", first], ...H.map((x) => [x[0], x[1]]), ["ahora", cur]], vals: fin ? [] : statVals(r.p, r.k), pOver: pre && ev ? ev.pOver : null, fin });
        return `<div class="lpj"><div class="nf-pr">${photo(r.p)}<span class="grow"><b class="n">${e(r.p.n)}</b><small>${STAT_FULL[r.k]}</small></span>${spark}<span style="white-space:nowrap"><small>${r1(first)} → </small><b style="font:700 17px var(--display)">${r1(cur)}</b></span></div>${L.html}${res}</div>`;
      }).join("");
      return rows || '<div class="nf-note" style="text-align:left">DraftKings todavía no publica sus props.</div>';
    };
    const pmT = st.pmT && [g.home, g.away].includes(st.pmT) ? st.pmT : g.away;
    const tSeg = `<div class="nf-seg two" role="group" aria-label="Equipo">${[g.away, g.home].map((a) => `<button data-pmt="${a}" aria-pressed="${a === pmT}">${crest(a, "s")}${e(tShort(a))}</button>`).join("")}</div>`;
    return `<section class="nf-card"><div class="nf-h"><b>Movimiento de jugadores</b><small>DraftKings</small></div>${tSeg}${block(pmT)}
      <div class="nf-note" style="text-align:left">El movimiento explica el precio; el resultado sale de sus estadísticas y es el mismo de Props.</div></section>`;
  }

  // ---------------------------------------------------------------- eventos
  function bind(el) {
    const rr = (keep) => { const y = window.scrollY; render(); if (keep) window.scrollTo(0, y); };
    el.querySelectorAll("[data-nt]").forEach((b) => b.onclick = () => { st.tab = b.dataset.nt; st.pid = null; rr(); if (st.tab === "live") tick(); });
    const gs = $("#nfG", el); if (gs) gs.onchange = () => { st.gid = gs.value; st.manual = true; st.more = false; st.qres = null; rr(true); if (st.tab === "live") { live.sumT = 0; tick(); } };
    el.querySelectorAll("[data-sec]").forEach((b) => b.onclick = () => { st.sec = b.dataset.sec; st.more = false; rr(true); });
    const arr = () => { rr(); window.scrollTo(0, 0); };
    el.querySelectorAll("[data-gm]").forEach((b) => b.onclick = () => { st.gm = b.dataset.gm; st.cGid = null; rr(true); });
    el.querySelectorAll("[data-cgid]").forEach((b) => b.onclick = () => { st.cGid = b.dataset.cgid; st.cSec = "ia"; arr(); });
    el.querySelectorAll("[data-cback]").forEach((b) => b.onclick = () => { st.cGid = null; arr(); });
    el.querySelectorAll("[data-csec]").forEach((b) => b.onclick = () => { st.cSec = b.dataset.csec; rr(true); });
    el.querySelectorAll("[data-ct]").forEach((b) => b.onclick = () => { st.cT = b.dataset.ct; rr(true); });
    if (st.gm === "cal" && st.sec === "partido" && st.tab === "ia") { el.querySelectorAll("[data-rdd]").forEach((b) => b.onclick = () => { st.cDay = +b.dataset.rdd; rr(true); }); el.querySelectorAll("[data-rdm]").forEach((b) => b.onclick = () => { const S = st.cS; let y = Math.floor(S.rdYm / 100), m = S.rdYm % 100 + +b.dataset.rdm; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.rdMes = y * 100 + m; rr(true); }); }
    el.querySelectorAll("[data-inj]").forEach((b) => b.onclick = () => { st.injT = b.dataset.inj; st.more = false; rr(true); });
    el.querySelectorAll("[data-lu]").forEach((b) => b.onclick = () => { st.luT = b.dataset.lu; rr(true); });
    el.querySelectorAll("[data-lug]").forEach((b) => b.onclick = () => { st.luG = b.dataset.lug; rr(true); });
    el.querySelectorAll("[data-more]").forEach((b) => b.onclick = () => { st.more = b.dataset.more; rr(true); });
    el.querySelectorAll("[data-ok]").forEach((b) => b.onclick = () => { st.oKind = b.dataset.ok; st.oSide = null; st.more = false; rr(true); });
    el.querySelectorAll("[data-os]").forEach((b) => b.onclick = () => { st.oSide = b.dataset.os; rr(true); });
    el.querySelectorAll("[data-book]").forEach((b) => b.onclick = () => { st.book = b.dataset.book; rr(true); });
    el.querySelectorAll("[data-ob]").forEach((b) => b.onclick = () => { st.oBook = b.dataset.ob; rr(true); });
    el.querySelectorAll("[data-lvp]").forEach((b) => b.onclick = () => { st.lvp = String(st.lvp) === b.dataset.lvp ? null : b.dataset.lvp; rr(true); });
    el.querySelectorAll("[data-lpk]").forEach((sl) => sl.onchange = () => { st.lpk[sl.dataset.lpk] = sl.value; st.lvp = sl.dataset.lpk; sl.blur(); rr(true); });
    el.querySelectorAll("[data-tlopen]").forEach((b) => b.onclick = () => { st.lvp = b.dataset.tlopen; st.tl = b.dataset.tlopen; rr(true); const t = el.querySelector(".nf-tl"); if (t) t.scrollIntoView({ block: "center" }); });
    // Cerrar la tarjeta del jugador: se regresa a su renglón en la lista, para no perder el lugar
    el.querySelectorAll("[data-lvx]").forEach((b) => b.onclick = () => { const id = st.lvp; st.lvp = null; st.tl = null; rr(true); const f = document.querySelector(`#nflView [data-lvp="${id}"]`); if (f) { f.scrollIntoView({ block: "center" }); f.focus({ preventScroll: true }); } });
    el.querySelectorAll("[data-tlclose]").forEach((b) => b.onclick = () => { st.tl = null; rr(true); });
    const tlBox = el.querySelector(".nf-tl");
    if (tlBox && live.tlCtx) {
      const key = tlBox.dataset.tlkey, v = st.tlv[key], r = live.tlCtx.pr.find((x) => x.p.id + "|" + x.k === key);
      const upd = () => { if (!r) return; const R0 = live.tlCtx.tlCalc(r, v); tlBox.querySelector("#nfTlRes").innerHTML = R0.html; };
      tlBox.querySelectorAll("[data-tlside]").forEach((b) => b.onclick = () => { v.side = b.dataset.tlside; rr(true); });
      const iL = tlBox.querySelector("#nfTlL"), iC = tlBox.querySelector("#nfTlC");
      iL.oninput = () => { v.L = iL.value; upd(); }; iC.oninput = () => { v.C = iC.value; upd(); };
      iL.onblur = iC.onblur = () => setTimeout(() => { if (!typing()) rr(true); }, 50);
    }
    el.querySelectorAll("[data-pmt]").forEach((b) => b.onclick = () => { st.pmT = b.dataset.pmt; rr(true); });
    el.querySelectorAll("[data-top]").forEach((b) => b.onclick = () => { st.topT = b.dataset.top; rr(true); });
    const pt = $("#nfPT", el); if (pt) pt.onchange = () => { st.pT = pt.value; st.more = false; rr(true); };
    const lt = $("#nfLT", el); if (lt) lt.onchange = () => { st.lT = lt.value; rr(true); };
    const q = $("#nfQ", el), qb = $("#nfQb", el);
    const doSearch = () => { st.q = q.value.trim(); const s = norm(st.q); st.qres = s.length < 2 ? [] : D.players.filter((p) => norm(p.n).includes(s)).slice(0, 8); rr(true); };
    if (qb) qb.onclick = doSearch;
    if (q) q.onkeydown = (ev) => { if (ev.key === "Enter") { q.blur(); doSearch(); } };
    const qx = $("#nfQx", el); if (qx) qx.onclick = () => { st.qres = null; st.q = ""; rr(true); };
    el.querySelectorAll("[data-pid]").forEach((b) => b.onclick = () => { st.pid = b.dataset.pid; st.stat = b.dataset.k || null; st.line = null; window.scrollTo(0, 0); render(); });
    const back = $("#nfBack", el); if (back) back.onclick = () => { st.pid = null; st.line = null; render(); };
    el.querySelectorAll("[data-stat]").forEach((b) => b.onclick = () => { st.stat = b.dataset.stat; st.line = null; rr(true); });
    const n = $("#nfN", el); if (n) n.onchange = () => { st.n = +n.value; rr(true); };
    el.querySelectorAll("[data-ln]").forEach((b) => b.onclick = () => { st.line = Math.max(0.5, (st.line || 0) + +b.dataset.ln); rr(true); });
    const li = $("#nfLine", el); if (li) li.onchange = () => { const v = parseFloat(li.value.replace(",", ".")); if (isFinite(v)) st.line = v; rr(true); };
    const why = $("#nfWhy", el); if (why) why.onclick = () => { const t = $("#nfWhyT", el); t.hidden = !t.hidden; };
    rendimientoBind(el, st, () => rr(true));
  }

  // ---------------------------------------------------------------- arranque
  function init() {
    const sw = $("#lgSw"); if (!sw || !$("#nflView")) return;
    sw.querySelectorAll("[data-lg]").forEach((b) => b.addEventListener("click", () => setLg(b.dataset.lg)));
    setLg(getLg()); ligasVivo(); setInterval(ligasVivo, 6e4); document.addEventListener("visibilitychange", ligasVivo);
  }
  // Para GitHub (scripts/nfl/props_run.js): las mismas props que muestra la app, antes del partido y al medio tiempo
  function propsRegistro(datos, ent) {
    prep(datos); const out = { antes: {}, vivo: {}, casa: {} }, r3 = (x) => Math.round(x * 1000) / 1000;
    (ent.antes || []).forEach((id) => {
      const g = D.games.find((x) => x.id === id), rows = []; if (!g) return;
      D.players.filter((p) => p.t === g.home || p.t === g.away).forEach((p) => {
        const i = injOf(p); if (i && /out|reserve|susp/i.test(i.s + (i.susp ? " susp" : ""))) return;
        Object.keys(SD).forEach((k) => { const L = dkLine(p, k); if (L == null) return; const ev = propEval(p, k, L); if (!ev) return; const ov = ev.pOver >= 0.5; rows.push([p.id, k, L, ov ? "o" : "u", r3(ov ? ev.pOver : 1 - ev.pOver)]); });
      });
      out.antes[id] = rows;
    });
    Object.entries(ent.vivo || {}).forEach(([id, c]) => {
      const g = D.games.find((x) => x.id === id), rows = []; if (!g) return;
      const s = { state: "in", period: 2, clock: "0:00", tname: "STATUS_HALFTIME", sh: c.sh, sa: c.sa }, lc = liveCalc(g, s), f = lc ? lc.f : 0.5;
      (c.lin || []).forEach(([pid, k, L]) => {
        const p = D.byId.get(String(pid)); if (!p || !c.ps[String(pid)]) return;
        const v = calcLive(p, k, L, { home: g.home, s, box: c.ps, f, fin: false }); if (!v || v.cur > L) return;   // ya se decidió: no cuenta
        const pO = v.pOver(L), ov = pO >= 0.5; rows.push([p.id, k, L, ov ? "o" : "u", r3(ov ? pO : 1 - pO), v.cur]);
      });
      // Contra la línea que tenía DraftKings en ese momento (la que de verdad se puede apostar): lo que muestra la app y, aparte, solo nuestra fórmula
      const w = [];
      Object.entries(c.dk || {}).forEach(([pid, ks]) => Object.entries(ks).forEach(([k, L]) => {
        const p = D.byId.get(String(pid)); if (!p || !SD[k] || !c.ps[String(pid)] || L == null) return;
        const cx = { home: g.home, s, box: c.ps, f, fin: false }, v = calcLive(p, k, L, { ...cx, casa: () => L }), n = calcLive(p, k, L, cx); if (!v || !n || v.cur > L) return;
        const pO = v.pOver(L), ov = pO >= 0.5, q = n.pOver(L); w.push([p.id, k, L, ov ? "o" : "u", r3(ov ? pO : 1 - pO), r3(ov ? q : 1 - q), v.cur]);
      }));
      out.casa[id] = w;
      out.vivo[id] = rows;
    });
    return out;
  }
  window.PRNFL = { _props: propsRegistro, _base: propBase, _falta: lvFalta, _pasa: lvPasa, _eval: (d, id, k, L) => { if (D !== d) prep(d); return propEval(D.byId.get(String(id)), k, L); }, setLg, state: st, live, get data() { return D; } };
  init();
})();
