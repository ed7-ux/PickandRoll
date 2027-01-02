/* Pick&Roll · Fútbol, independiente de las otras ligas.
 * Lee data/futbol.json (scripts/futbol/update_fut.py) y, durante los partidos, el marcador directo de ESPN.
 * Pestañas: En vivo | Análisis IA (Partido, Props, Calendario) | Odds. Las props dicen su % y la cuota mínima que vale la pena.
 */
"use strict";
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const pc = (p) => Math.max(1, Math.min(99, Math.round(p * 100)));
  const f2 = (v) => (+v).toFixed(2);
  const minima = (p) => (Math.ceil(100 / Math.max(0.01, p)) / 100).toFixed(2);      // cuota desde la que ya paga lo justo
  const LOGO = '<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><circle cx="20" cy="20" r="11" fill="none" stroke="#FF6A1A" stroke-width="2.4"/><path d="M20 14.500l5.200 3.800-2 6.200h-6.400l-2-6.200z" fill="#FF6A1A"/><path d="M20 14.500V9M25.200 18.300l5.200-1.800M23.200 24.500l3.300 4.500M16.800 24.500L13.500 29M14.800 18.300l-5.200-1.800" stroke="#FF6A1A" stroke-width="2"/></svg>';
  const ENG = '<rect width="30" height="30" fill="#fff"/><path d="M15 0v30M0 15h30" stroke="#CE1124" stroke-width="6"/>';
  const AUS = '<rect width="30" height="30" fill="#012169"/><path d="M0 2l15 11M15 2L0 13" stroke="#FFFFFF" stroke-width="2.400"/><path d="M7.500 1v13M0 7.500h15" stroke="#FFFFFF" stroke-width="4.400"/><path d="M7.500 1v13M0 7.500h15" stroke="#E4002B" stroke-width="2.400"/>' + [[8, 22, 3.4], [22, 6.5, 2.2], [17.8, 13.5, 2.2], [25.6, 12, 2.2], [22, 23, 2.4]].map(([x, y, r]) => `<path d="M${Array.from({ length: 14 }, (_, i) => { const q = i % 2 ? r * 0.45 : r, t = i * Math.PI / 7; return `${(x + q * Math.sin(t)).toFixed(1)} ${(y - q * Math.cos(t)).toFixed(1)}`; }).join("L")}z" fill="#FFFFFF"/>`).join("");      // bandera de Australia
  const fr = (a, b, c, h) => (h ? `<rect width="30" height="10" fill="${a}"/><rect y="10" width="30" height="10" fill="${b}"/><rect y="20" width="30" height="10" fill="${c}"/>` : `<rect width="10" height="30" fill="${a}"/><rect x="10" width="10" height="30" fill="${b}"/><rect x="20" width="10" height="30" fill="${c}"/>`);
  const LIG = { "eng.1": ["Premier League", ENG],
    "uefa.champions": ["Champions League", '<rect width="30" height="30" fill="#0B1F6B"/>' + Array.from({ length: 12 }, (_, i) => `<circle cx="${(15 + 9 * Math.sin(i * Math.PI / 6)).toFixed(1)}" cy="${(15 - 9 * Math.cos(i * Math.PI / 6)).toFixed(1)}" r="1.5" fill="#FFD400"/>`).join("")],
    "esp.1": ["La Liga", '<rect width="30" height="30" fill="#AA151B"/><rect y="7.5" width="30" height="15" fill="#F1BF00"/><rect x="7" y="11" width="5" height="7" rx="1" fill="#AA151B"/>'],
    "ita.1": ["Serie A", fr("#008C45", "#FFFFFF", "#CD212A")], "ger.1": ["Bundesliga", fr("#111111", "#DD0000", "#FFCE00", 1)], "fra.1": ["Ligue 1", fr("#0055A4", "#FFFFFF", "#EF4135")],
    "mex.1": ["Liga MX", fr("#006847", "#FFFFFF", "#CE1126") + '<circle cx="15" cy="15" r="3" fill="none" stroke="#8C5A2B" stroke-width="1.8"/>'],
    "por.1": ["Liga Portugal Betclic", '<rect width="30" height="30" fill="#DA291C"/><rect width="12" height="30" fill="#046A38"/><circle cx="12" cy="15" r="5" fill="#FFE900"/><circle cx="12" cy="15" r="2.600" fill="#DA291C"/>'],
    "eng.2": ["Championship", ENG], "ned.1": ["Eredivisie", fr("#AE1C28", "#FFFFFF", "#21468B", 1)],
    "bra.1": ["Brasileirão", '<rect width="30" height="30" fill="#009739"/><path d="M15 4L27 15 15 26 3 15z" fill="#FEDD00"/><circle cx="15" cy="15" r="5" fill="#012169"/>'],
    "usa.1": ["MLS", Array.from({ length: 10 }, (_, i) => `<rect y="${i * 3}" width="30" height="3" fill="${i % 2 ? "#FFFFFF" : "#B22234"}"/>`).join("") + '<rect width="15" height="15" fill="#3C3B6E"/><path d="M4 4h.1M8 4h.1M12 4h.1M6 7.500h.1M10 7.500h.1M4 11h.1M8 11h.1M12 11h.1" stroke="#FFFFFF" stroke-width="1.700" stroke-linecap="round"/>'],
    "ksa.1": ["Saudi Pro League", '<rect width="30" height="30" fill="#006C35"/><path d="M6.500 9v4.500q1.800 1.500 3.200 0V9.500M9.700 13.500q2 1.500 3.300 0V9M15.500 10.500v3q1.800 1.500 3.200 0V9M18.700 13.500q2.400 1.600 4.600-.5V9.500M12 16h5" fill="none" stroke="#FFFFFF" stroke-width="1.300" stroke-linecap="round"/><path d="M7 20.500h15.500M20 19v3" stroke="#FFFFFF" stroke-width="1.300" stroke-linecap="round"/>'],
    "aus.1": ["A-League Men", AUS], "aus.w.1": ["A-League Women", AUS] };
  const flag = (k, s = 26) => `<svg class="ftf" width="${s}" height="${s}" viewBox="0 0 30 30" aria-hidden="true">${(LIG[k] || [])[1] || ""}</svg>`;
  let D = null, cargado = 0, loading = null, on = false, timers = false;
  const st = { tab: "ia", sec: "partido", lg: "eng.1", gid: null, lado: "h", pid: null, k: "s", ligas: false, oK: "h", manual: false };

  // ---------------------------------------------------------------- la fórmula en vivo (la misma cuenta de scripts/futbol/fut_model.py)
  const RHO = /*RHO*/-0.05/*RHO*/, FRAC = /*FRAC*/[0.0,0.0042,0.0115,0.0194,0.0284,0.0399,0.0486,0.0579,0.0674,0.0782,0.0869,0.0964,0.1077,0.1176,0.1266,0.1359,0.1434,0.1541,0.1635,0.1726,0.1803,0.1894,0.1988,0.2059,0.2162,0.2254,0.2343,0.2418,0.2501,0.2597,0.267,0.2769,0.2884,0.2972,0.3085,0.319,0.3307,0.341,0.3523,0.3597,0.3696,0.3785,0.39,0.3995,0.4083,0.4485,0.4567,0.467,0.4797,0.4922,0.5057,0.5174,0.5271,0.5374,0.5513,0.5626,0.5729,0.5848,0.5961,0.6068,0.6199,0.633,0.6445,0.6546,0.664,0.6731,0.6838,0.6965,0.707,0.7183,0.7296,0.7387,0.7479,0.757,0.7663,0.776,0.7877,0.7969,0.8102,0.8203,0.8288,0.8387,0.8508,0.8603,0.8713,0.881,0.8901,0.8984,0.9105,0.9179,1.0]/*FRAC*/, ROJA = /*ROJA*/[0.68,1.12]/*ROJA*/, N = 10;
  const po = (m, k) => { let r = Math.exp(-m); for (let i = 1; i <= k; i++) r *= m / i; return r; };
  function tabla(mh, ma, h0 = 0, a0 = 0) {
    const T = []; let s = 0;
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
      let c = 1; if (!h0 && !a0 && x < 2 && y < 2) c = !x && !y ? 1 - mh * ma * RHO : !x ? 1 + mh * RHO : !y ? 1 + ma * RHO : 1 - RHO;
      const p = po(mh, x) * po(ma, y) * Math.max(0.1, c); T.push([h0 + x, a0 + y, p]); s += p;
    }
    T.forEach((t) => { t[2] /= s; }); return T;
  }
  const suma_ = (T, f) => T.reduce((s, t) => s + (f(t[0], t[1]) ? t[2] : 0), 0);
  const tres = (T) => [suma_(T, (h, a) => h > a), suma_(T, (h, a) => h === a), suma_(T, (h, a) => h < a)];
  const mas = (T, L) => { const q = suma_(T, (h, a) => h + a === L); return q < 1 ? suma_(T, (h, a) => h + a > L) / (1 - q) : 0.5; };
  const ambos = (T) => suma_(T, (h, a) => h > 0 && a > 0);
  const cual = (h, a) => (h > a ? 0 : h === a ? 1 : 2);
  const mejor = (q) => q.indexOf(Math.max(...q));
  function esperado(T, w, o, L, b) {
    for (const con of [true, false]) { const c = T.filter(([h, a]) => cual(h, a) === w && (L == null || h + a > L === o) && (!con || (Math.min(h, a) > 0) === b)); if (c.length) return c.reduce((x, y) => (y[2] > x[2] ? y : x)).slice(0, 2); }
    return T.filter(([h, a]) => cual(h, a) === w).reduce((x, y) => (y[2] > x[2] ? y : x)).slice(0, 2);
  }
  const quedan = (mn, rh = 0, ra = 0) => { const f = 1 - FRAC[Math.max(0, Math.min(90, Math.trunc(mn)))]; return [f * ROJA[0] ** rh * ROJA[1] ** ra, f * ROJA[0] ** ra * ROJA[1] ** rh]; };
  // Análisis al medio tiempo (fut_model.descanso): casi siempre llega hecho de la VPS; esto cubre los segundos antes de que llegue
  const VENT = { "-3": 1.03, "-2": 1.07, "-1": 1.13, 0: 1, 1: 1, 2: 0.96, 3: 0.98 };
  const porTiros = (g, n) => (n == null ? 1 : ((n + 4) / (g * 9.3 + 4)) ** 0.25);      // fut_model.por_tiros: los tiros del 1er tiempo
  function medio(m, sh, sa, ro, K, ti) {
    K = K || {}; ti = ti || []; const q = quedan(45, ro[0], ro[1]), d = Math.max(-3, Math.min(3, sh - sa)); let rh = Math.max(0.02, m.mh * q[0] * VENT[d] * porTiros(m.mh * FRAC[45], ti[0])), ra = Math.max(0.02, m.ma * q[1] * VENT[-d] * porTiros(m.ma * FRAC[45], ti[1])); const T = tabla(rh, ra, sh, sa), van = sh + sa, cerca = (l, f) => l.reduce((b, x) => (b == null || Math.abs(f(x) - 0.5) < Math.abs(f(b) - 0.5) ? x : b), null);
    const t = cerca((K.total || []).filter((r) => r[0] > van && Math.abs(r[1] - 0.5) < 0.35), (r) => r[1]), L = t ? t[0] : cerca([0, 1, 2, 3, 4].map((i) => van + 0.5 + i), (x) => mas(T, x)), w = K.win;
    if (w || t) {
      const p3 = tres(T).map((x, i) => (w ? 0.3 * x + 0.7 * w[i] : x)), pm = t ? 0.3 * mas(T, L) + 0.7 * t[1] : mas(T, L), f = (a, b) => { const Z = tabla(Math.exp(a), Math.exp(b), sh, sa), z = tres(Z); return [z[0] - p3[0], z[2] - p3[2], mas(Z, L) - pm]; }, S = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0), cl = (x, a, b) => Math.max(a, Math.min(b, x)); let a = Math.log(rh), b = Math.log(ra);
      for (let n = 0; n < 15; n++) { const r = f(a, b), h = 1e-3, ja = f(a + h, b).map((x, i) => (x - r[i]) / h), jb = f(a, b + h).map((x, i) => (x - r[i]) / h), A = S(ja, ja) + 1e-4, B = S(ja, jb), C = S(jb, jb) + 1e-4, u = S(ja, r), v = S(jb, r), Dt = A * C - B * B; a = cl(a - cl((C * u - B * v) / Dt, -0.4, 0.4), -4, 1.5); b = cl(b - cl((A * v - B * u) / Dt, -0.4, 0.4), -4, 1.5); }
      rh = Math.exp(a); ra = Math.exp(b);
    }
    return { n: 3, h: sh, a: sa, rh, ra, L, k: !!(w || t), kw: w || null, kt: t ? t[1] : null, tl: (K.total || []).filter((r) => r[0] > van) };
  }
  // De los goles que faltan sale todo: ganador (o empate), total, marcador esperado y un hándicap que nunca contradice al ganador
  // Desde la v249 (h.n = 2) escoge selecciones de 60% o más: antes tomaba la línea más pareja y un ganador aunque fueran empatados. Medido en 5,233 partidos: total 56% → 72%,
  // ganador de los empatados 44% → «gana o empata» 78%. Los análisis de antes se quedan con su regla para no cambiar lo ya calificado
  const SEG = 0.6, segura = (q, van, vale = () => true, min = SEG) => { let m = null; for (let i = 0; i < 7; i++) { const x = van + 0.5 + i, z = q(x); for (const o of [true, false]) { const p = o ? z : 1 - z; if (p >= min && vale(x, o) && (!m || p < m.p)) m = { x, o, p }; } } return m; };
  // Marcador entero más cercano a los goles que esperamos de cada equipo, del mismo lado que el ganador y el total (el marcador más repetido se quedaba corto: 1-0 cuando esperábamos 2.4 goles)
  const cerca = (T, w, o, L, mh, ma) => { let b = null; T.forEach(([a, c, p]) => { if (p < 0.002 || (a > c ? 0 : a === c ? 1 : 2) !== w || a + c > L !== o) return; const d = (a - mh) ** 2 + (c - ma) ** 2 + (a + c - mh - ma) ** 2; if (!b || d < b.d) b = { d, x: [a, c] }; }); return b ? b.x : esperado(T, w, o, L, ambos(T) >= 0.5); };
  function lee(h) {
    const T = tabla(h.rh, h.ra, h.h, h.a), p = tres(T), w = mejor(p), van = h.h + h.a;
    if (h.n >= 2) {
      // Desde la v254 (n 3): el total es la línea principal del descanso (Kalshi; si no hay, DraftKings) y el total de cada equipo la más pareja que cabe en el marcador esperado
      const prin = h.n >= 3, dt = ((h.dk || {}).tot || [])[0], Lp = h.kt == null && dt > van && dt % 1 === 0.5 ? dt : h.L, MIN = prin ? 0.5 : SEG;
      const t = prin ? { x: Lp, o: mas(T, Lp) >= 0.5 } : segura((l) => mas(T, l), van) || { x: van + 0.5, o: mas(T, van + 0.5) >= 0.5 }, x = prin ? cerca(T, w, t.o, t.x, h.h + h.rh, h.a + h.ra) : esperado(T, w, t.o, t.x, ambos(T) >= 0.5), s = w === 1 ? (p[0] >= p[2] ? 0 : 2) : w, dc = p[w] < SEG ? { s, p: p[s] + p[1] } : null; let hc = null;
      if (!dc) for (const s of [1, -1]) for (let l = -3.5; l <= 3.5; l++) { if (l === -0.5 && w === (s > 0 ? 0 : 2)) continue; if (s * (x[0] - x[1]) + l <= 0) continue; const q = suma_(T, (a, b) => s * (a - b) + l > 0); if (q >= MIN && (!hc || q < hc.p)) hc = { s, l, p: q }; }
      if (prin && hc && hc.p > 0.7) hc = null;       // paga muy poco: no hay un hándicap parejo que quepa en el marcador esperado
      const eq = [[h.rh, h.h], [h.ra, h.a]].map(([r, ya], i) => segura((l) => poMas(r, l - ya), ya, (l, o) => x[i] > l === o, MIN));
      return { T, p, w, o: t.o, L: t.x, pO: mas(T, t.x), x, hc, dc, eq };
    }
    const L = h.L, po_ = mas(T, h.L), o = po_ >= 0.5, x = esperado(T, w, o, h.L, ambos(T) >= 0.5); let hc = null;
    for (const s of [1, -1]) for (let l = -3.5; l <= 3.5; l++) { if (l === -0.5 && w === (s > 0 ? 0 : 2)) continue; if (s * (x[0] - x[1]) + l <= 0) continue; const q = suma_(T, (a, b) => s * (a - b) + l > 0); if (q >= 0.5 && (!hc || q < hc.p)) hc = { s, l, p: q }; }
    return { T, p, w, o, L, pO: po_, x, hc };
  }
  const poMas = (m, L) => { let s = 0; for (let k = 0; k <= Math.floor(L); k++) s += po(m, k); return 1 - s; };

  // ---------------------------------------------------------------- datos
  async function j(url, ms = 9000) { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); try { const r = await fetch(url, { cache: "no-store", signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (x) { return null; } finally { clearTimeout(tm); } }
  const mins = (g) => (Date.parse(g.utc) - Date.now()) / 6e4;
  const minuto = (g) => { const a = String(g.clock || "").match(/\d+/g); return a ? +a[0] : 0; };
  const extra = (g) => { const a = String(g.clock || "").match(/\d+/g); return a && a[1] ? +a[1] : 0; };
  const descansa = (g) => g.state === "in" && /HALFTIME$/i.test(g.tname || "");
  const avance = (g) => (g.state === "post" ? 1e6 : g.state === "in" ? (g.period || 1) * 1000 + minuto(g) + extra(g) / 60 + (descansa(g) ? 500 : 0) : 0);
  const EST = { totalShots: "s", shotsOnTarget: "t", wonCorners: "c", possessionPct: "pos" };
  function pon(g, x) {                                       // nunca retrocede
    if (avance(x) < avance(g) && Date.now() - (g.vT || 0) < 12e4) return; for (const k of ["state", "done", "sh", "sa", "period", "clock", "tname"]) if (x[k] != null) g[k] = x[k]; g.vT = Date.now();
    const c = ((x.ev || {}).competitions || [])[0]; if (!c || g.done) return; const b = {}, ids = {};
    (c.competitors || []).forEach((t) => { const k = t.homeAway === "home" ? "h" : "a", o = { am: 0, ro: 0 }; ids[(t.team || {}).id] = k; (t.statistics || []).forEach((q) => { if (EST[q.name]) o[EST[q.name]] = Math.round(parseFloat(q.displayValue) || 0); }); b[k] = o; });
    (c.details || []).forEach((d) => { const k = ids[(d.team || {}).id]; if (k && d.redCard) b[k].ro++; else if (k && d.yellowCard) b[k].am++; });
    if (b.h && b.a && b.h.s != null) g.box = b; else if (b.h && b.a) g.rojas = [b.h.ro, b.a.ro];
  }
  async function load() {
    let n = null;
    for (let i = 0; i < 3 && !n; i++) { n = await j("data/futbol.json?h=" + Math.floor(Date.now() / 12e4) + (i ? "&r=" + i : ""), 15000); if (!n) await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); }
    if (!n && !D && window.caches) { try { const c = await caches.match("data/futbol.json"); if (c) n = await c.json(); } catch (x) { /* sin copia */ } }
    if (!n) return !!D;
    const old = new Map((D ? D.games : []).map((g) => [g.id, g]));
    for (const g of n.games) { const o = old.get(g.id); if (o && avance(o) >= avance(g) && o.state !== "pre") for (const k of ["state", "done", "sh", "sa", "period", "clock", "tname", "vT", "box", "rojas", "kv", "kvT", "half", "dk"]) if (o[k] != null && !(k === "box" && g.box && g.done)) g[k] = o[k]; }
    D = n; cargado = Date.now(); return true;
  }
  // Marcadores de la liga que estás viendo: cada minuto si hay partidos cerca o en juego
  async function marcadores() {
    if (!on || !D || document.hidden) return; const L = D.games.filter((g) => g.lg === st.lg && !g.done && mins(g) < 1 && mins(g) > -200); if (!L.length) return;
    for (const d of new Set(L.map((g) => g.utc.slice(0, 10).replace(/-/g, "")))) {
      const x = await j(`https://site.api.espn.com/apis/site/v2/sports/soccer/${st.lg}/scoreboard?dates=${d}&_=${Date.now()}`); if (!x) continue;
      (x.events || []).forEach((ev) => { const g = D.games.find((q) => q.id === String(ev.id)), c = (ev.competitions || [])[0]; if (!g || !c) return; const s = c.status || ev.status || {}, ty = s.type || {}, S = {}; (c.competitors || []).forEach((k) => { S[k.homeAway] = k; }); if (ty.state && ty.state !== "pre" && S.home && S.away) pon(g, { ev, state: ty.state, done: !!ty.completed, sh: +S.home.score || 0, sa: +S.away.score || 0, period: +s.period || 0, clock: String(s.displayClock || ""), tname: ty.name || "" }); });
    }
    pantalla();
  }
  // Kalshi en vivo: lo manda la VPS dentro del archivo de Colegial
  async function kalshiVivo() {
    if (!on || !D || document.hidden || !D.games.some((g) => !g.done && mins(g) < 5 && mins(g) > -200)) return;
    const x = await j("https://api.cubehero.us/cbb_vivo.json?_=" + Date.now()), V = x && x.fut; if (!V) return; let ch = false;
    for (const g of D.games) { const h = (V.half || {})[g.id]; if (h && JSON.stringify(h) !== JSON.stringify(g.half)) { g.half = h; ch = true; } const q = (V.dk || {})[g.id] || null; if (!g.done && JSON.stringify(q) !== JSON.stringify(g.dk || null)) { g.dk = q; ch = true; } }
    if (!V.games || Date.now() - Date.parse(V.updated) > 3e5) { if (ch) pantalla(); return; }
    for (const g of D.games) { const k = V.games[g.id]; if (k && !g.done) { ch = ch || JSON.stringify(k) !== JSON.stringify(g.kv); g.kv = k; g.kvT = Date.parse(V.updated); } } if (ch) pantalla();
  }
  let R = null;
  const rp = () => R || (R = rapido({
    juego: () => { const g = on && D && st.tab === "live" ? game() : null; return g && (g.state === "in" || (g.state === "pre" && mins(g) < 0 && mins(g) > -200)) ? g : null; },
    async pide(g) { const foto = () => JSON.stringify([g.state, g.sh, g.sa, g.period, g.clock, g.tname, g.box]), a = foto(), x = await espnEvento("soccer/" + g.lg, g.id); if (!x) return false; pon(g, x); if (foto() !== a) pantalla(); return true; }
  }));
  const pantalla = () => { if (on && !escribiendo()) { const y = window.scrollY; render(); window.scrollTo(0, y); } };
  let rec = null; const recarga = () => (rec || (rec = recargador({ on: () => on && !!D, t: () => cargado, carga: load, pinta: () => pantalla() })))();
  async function start() {
    on = true; if (D) { render(); marcadores(); recarga(); return; } if (loading) return loading;
    try { const l = localStorage.getItem("pr_fut_lg"); if (LIG[l]) st.lg = l; } catch (x) { /* sin almacenamiento */ }
    $("#futView").innerHTML = '<div class="loading">Cargando Fútbol…</div>';
    loading = (async () => {
      if (!(await load())) { loading = null; $("#futView").innerHTML = '<div class="err"><b>Todavía no hay datos de Fútbol.</b><br>Se generan solos en unos minutos; vuelve a intentar.<br><button class="addbtn" id="ftRetry" style="margin-top:12px">Reintentar</button></div>'; $("#ftRetry").onclick = start; return; }
      if (!deLiga().length && D.games.length) st.lg = D.games[0].lg;
      if (deLiga().some((g) => g.state === "in")) st.tab = "live";
      elige(); if (on) render(); marcadores();
      if (!timers) {
        timers = true; document.addEventListener("click", (x) => { if (!on || !st.ligas || (x.target.closest && x.target.closest(".ftb, .ftpop"))) return; st.ligas = false; const q = $(".ftpop"), b = $(".ftb"); if (q) q.remove(); if (b) b.setAttribute("aria-expanded", "false"); }, true); setInterval(marcadores, 6e4); setInterval(kalshiVivo, 3e4); kalshiVivo(); setInterval(() => rp().pulso(), 2e3);
        recarga(); const wake = () => { if (on && document.visibilityState === "visible") { marcadores(); kalshiVivo(); rp().ya(); recarga(); } }; document.addEventListener("visibilitychange", wake); window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
      }
    })();
    return loading;
  }

  // ---------------------------------------------------------------- piezas
  const enCal = () => st.tab === "ia" && st.sec === "cal";
  const deLiga = (l = st.lg) => D.games.filter((g) => g.lg === l);
  const T = (a) => (enCal() && ((dia[st.cDay] || {}).teams || {})[a]) || D.teams[a] || {};
  const nm = (a) => T(a).short || "—";
  const crest = (a, cls = "") => `<img class="nf-crest ${cls}" src="${e(T(a).logo || `https://a.espncdn.com/i/teamlogos/soccer/500/${a}.png`)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const sum = '<span class="nf-crest" style="display:grid;place-items:center;background:#E9ECF1;border-radius:50%;font-weight:700;color:var(--txt2)" aria-hidden="true">Σ</span>';
  const when = (u) => { const d = new Date(u); return isNaN(d) ? "" : d.toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(/^(\S+?)\.?,? /, "$1 "); };
  const game = () => { const L = deLiga(); return L.find((g) => g.id === st.gid) || L[0]; };
  function elige() { const L = deLiga(), g = (st.tab === "live" && L.find((x) => x.state === "in")) || L.find((x) => x.state === "pre") || L.find((x) => x.state === "in") || L[L.length - 1]; st.gid = g ? g.id : null; st.pid = null; }
  const chip = (r) => (r == null ? "" : `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : r === "ko" ? "✕ Falló" : "Empate"}</span>`);
  const pct = (p) => `<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${pc(p)}%</b><i><s style="width:${pc(p)}%"></s></i></div>`;
  const row = (ic, k, v, sub, p, res) => `<div class="nf-row">${ic}<div class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${res || ""}${pct(p)}</div>`;
  const empty = (t) => `<div class="nf-empty">${t}</div>`;
  const cta = (o) => (o ? `cuota <b>${f2(o)}</b>` : "");
  const seg = (at, ops, sel) => `<div class="nf-seg" style="grid-template-columns:repeat(${ops.length},minmax(0,1fr))" role="group">${ops.map(([k, n]) => `<button data-${at}="${k}" aria-pressed="${k === sel}">${n}</button>`).join("")}</div>`;
  function colores(g) {
    const rgb = (h) => { const m = String(h || "").replace("#", ""); return m.length === 6 ? [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) : [128, 128, 128]; }, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), ok = (c) => lum(rgb(c)) >= 40 && lum(rgb(c)) <= 215;
    const h = [T(g.home).color, T(g.home).alt, "#2563EB"].find(ok), a = [T(g.away).color, T(g.away).alt, "#EA580C", "#0D9488"].find((c) => ok(c) && dist(rgb(c), rgb(h)) >= 110) || "#0D9488"; return [h, a];
  }
  const barra = (g, q) => { const c = colores(g); return `<div class="ft3b"><i style="flex:${pc(q[0])};background:${c[0]}"></i><i style="flex:${pc(q[1])};background:#8A93A1"></i><i style="flex:${pc(q[2])};background:${c[1]}"></i></div>`; };
  const tresHTML = (g, q, o, w, kw) => `<div class="ft3">${[nm(g.home), "Empate", nm(g.away)].map((n, i) => `<div class="${w == null ? "" : i === w ? "ok" : "no"}"><b>${pc(q[i])}%</b><span>${e(n)}</span>${o && o[i] ? `<span>${cta(o[i])}</span>` : ""}${kw ? `<span class="ftkl">Kalshi ${pc(kw[i])}%</span>` : ""}</div>`).join("")}</div>${barra(g, q)}`;

  // ---------------------------------------------------------------- Análisis IA · Partido
  const kTxt = (p, si) => (p == null ? "" : ` · <span class="ftkl">Kalshi ${pc(si ? p : 1 - p)}%</span>`), kTot = (K, L, o) => { const r = ((K || {}).total || []).find((x) => x[0] === L); return kTxt(r && r[1], o); };
  // Esquinas esperadas en entero, siempre del mismo lado que el pick
  const esq = (m) => { const x = Math.round(m.ce[0] + m.ce[1]); return m.pc >= 0.5 ? Math.max(x, Math.floor(m.cl) + 1) : Math.min(x, Math.ceil(m.cl) - 1); };
  function partido(g) {
    const m = g.model, L = g.lines || {}, fin = g.done, t = g.sh + g.sa, c = fin && g.box ? g.box.h.c + g.box.a.c : null, w = mejor(m.p), res = (x, L_, o) => (x == null ? null : x === L_ ? "push" : x > L_ === o ? "ok" : "ko");
    const team = (a, l) => `<div class="nf-team">${crest(a, "l")}<b>${e(nm(a))}</b><span>${e(T(a).rec || "")}${T(a).rec ? " · " : ""}${l}</span></div>`, score = fin ? `<b>${g.sh} – ${g.sa}</b><span>final · esperábamos ${m.marc.join("–")}</span>` : `<b>${m.marc.join(" – ")}</b><span>marcador esperado</span>`;
    const o = m.pOver >= 0.5, b = m.btts >= 0.5, k = m.pc >= 0.5, gano = w === 1 ? "Empate" : `${e(nm(w ? g.away : g.home))} gana`;
    return `<section class="nf-card"><div class="nf-match">${team(g.home, "local")}<div class="nf-score">${score}</div>${team(g.away, "visita")}</div>${tresHTML(g, m.p, [L.h, L.d, L.a], fin ? cual(g.sh, g.sa) : null, (g.kalshi || {}).win)}
      ${fin ? row(w === 1 ? sum : crest(w ? g.away : g.home), "Ganador", gano, "", m.p[w], chip(w === cual(g.sh, g.sa) ? "ok" : "ko")) : ""}
      ${row(sum, `Total · esperamos ${m.marc[0] + m.marc[1]}`, `${o ? "Más" : "Menos"} de ${r1(m.total)} goles`, cta(o ? L.over : L.under) + kTot(g.kalshi, m.total, o), o ? m.pOver : 1 - m.pOver, fin ? chip(res(t, m.total, o)) : "")}
      ${row(sum, "Ambos anotan", b ? "Sí" : "No", cta(b ? L.si : L.no) + kTxt((g.kalshi || {}).si, b), b ? m.btts : 1 - m.btts, fin ? chip((g.sh > 0 && g.sa > 0) === b ? "ok" : "ko") : "")}
      ${row(sum, `Tiros de esquina · esperamos ${esq(m)}`, `${k ? "Más" : "Menos"} de ${r1(m.cl)}`, cta(k ? L.cmas : L.cmenos), k ? m.pc : 1 - m.pc, c == null ? "" : chip(res(c, m.cl, k)))}</section>
      <div class="nf-frozen">🔒 ${g.state === "pre" ? "Se congela al iniciar y al final se marca ✓ / ✕" : `Análisis de antes del partido: se congeló al iniciar${fin ? " · ✓ / ✕ ya calificados" : ""}.`}</div>`;
  }

  // ---------------------------------------------------------------- Análisis IA · Props
  const KS = { s: ["Tiros", "tiro", "tiros", 0, 1], t: ["A puerta", "tiro a puerta", "tiros a puerta", 1, 2], g: ["Gol", "gol", "goles", 2, 3] };
  // Fotos y número de camiseta: data/fut_fotos/<liga>.json (ESPN o Wikimedia, con su crédito)
  const FT = {};
  async function fotos(l) { const f = FT[l] || (FT[l] = { t: 0, d: null }); if (Date.now() - f.t < 36e5) return; f.t = Date.now(); const x = await j(`data/fut_fotos/${l}.json`); if (x) { f.d = x; pantalla(); } else f.t = Date.now() - 33e5; }
  const ficha = (lg, t, i) => (((((FT[lg] || {}).d || {})[t] || {}).p || {})[i]) || {};
  function foto(lg, t, p, n) {                                  // la camiseta del equipo con su número y, encima, la foto si la hay
    const x = ficha(lg, t, p.i), u = x.f && /^https:\/\//.test(x.f[0]) ? x.f[0] : "", h = String(T(t).color || "").replace("#", ""), c = /^[0-9a-f]{6}$/i.test(h) ? "#" + h : "#5B6472", v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), cl = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 150;
    return `<span class="ftf" style="width:${n}px;height:${n}px" aria-hidden="true"><svg viewBox="0 0 86 86"><path d="M31 20l-19 9 7 17 8-3v27h32V43l8 3 7-17-19-9c-3 6-21 6-24 0z" fill="${c}" stroke="#8A93A1" stroke-width="${cl ? 1.5 : 0}"/><text x="43" y="56" text-anchor="middle" font-size="19" font-weight="700" fill="${cl ? "#0E1116" : "#FFFFFF"}">${e(x.j || "")}</text></svg>${u ? `<img src="${e(u)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
  }
  const POS = { A: "Mediocampista ofensivo", D: "Defensa", M: "Mediocampista", F: "Delantero" };
  function props(g) {
    const P = g.pl || {}, lado = (P[st.lado] || []).length ? st.lado : "h", L = P[lado] || []; if (!L.length) return empty("<b>Todavía no hay jugadores para este partido.</b><br>Aparecen solos dos días antes.");
    fotos(g.lg);
    const eq = lado === "h" ? g.home : g.away; st.fo = [g.lg, eq];
    const p = L.find((x) => x.i === st.pid) || L[0], k = st.k, [tit, , var_, ix, iu] = KS[k], fin = g.done, llego = fin && [...(P.h || []), ...(P.a || [])].some((x) => x.r), real = fin && p.r ? p.r[ix + 1] : null, qs = k === "g" ? [p.g] : p[k], dk = (p.o || {})[k], O = k === "g" ? (dk ? { 1: dk } : {}) : Array.isArray(dk) ? { [dk[0]]: dk[1] } : dk || {}, F = ficha(g.lg, eq, p.i);
    const eqs = `<div class="nf-seg two" role="group" aria-label="Equipo">${[["h", g.home], ["a", g.away]].map(([x, t]) => `<button data-fl="${x}" aria-pressed="${x === lado}">${crest(t, "s")}${e(nm(t))}</button>`).join("")}</div>`;
    const op = (f, t) => { const a = L.filter(f); return a.length ? `<optgroup label="${t}">${a.map((x) => `<option value="${x.i}" data-t="${r1(x.mu[0])} tiros" data-s="${POS[x.q] || ""}"${x === p ? " selected" : ""}>${e(x.n)}</option>`).join("")}</optgroup>` : ""; };
    const est = fin && !llego ? ["Terminó · falta calificar", "no"] : fin ? (p.r ? [`Jugó ${p.r[0]} min`, "ok"] : ["No jugó", "no"]) : p.st === 2 ? ["Titular ✓", "ok"] : p.st === 1 ? ["Titular probable", "pr"] : ["Suplente", "no"];
    const quien = `<label class="sr" for="ftP">Jugador</label><div class="nf-gsel ftquien">${foto(g.lg, eq, p, 112)}<b>${e(p.n)} <i aria-hidden="true">▾</i></b><small>${[POS[p.q], F.j ? "#" + F.j : "", fin ? "" : `≈ ${p.mn} min`].filter(Boolean).map(e).join(" · ")}</small><select id="ftP">${op((x) => x.st, g.ali ? "Titulares" : "Titulares probables")}${op((x) => !x.st, g.ali ? "Suplentes" : "Suelen entrar de cambio")}</select></div>`;
    const chips = `<div class="ftk3" role="group" aria-label="Estadística">${Object.entries(KS).map(([x, v]) => `<button data-fk="${x}" aria-pressed="${x === k}">${v[0]}</button>`).join("")}</div>`;
    const van = qs.map((q, i) => [i + 1, q]).filter(([n, q]) => n === 1 || q >= 0.1).slice(0, 4), aros = van.map(([n, q]) => {
      const o = O[n], bien = o && q >= 0.3 && o * q >= 1.05, c = q >= 0.55 ? "#22C55E" : q >= 0.4 ? "#F59E0B" : "#94A3B8", r = real == null ? "" : `<em class="${real >= n ? "up" : "dn"}">${real >= n ? "✓" : "✕"}</em>`;
      return `<div class="${bien ? "bien" : ""}"><svg viewBox="0 0 64 64" role="img" aria-label="${pc(q)}%"><circle cx="32" cy="32" r="27" fill="none" stroke="#343B47" stroke-width="6"/><circle cx="32" cy="32" r="27" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(q * 169.6).toFixed(1)} 170" transform="rotate(-90 32 32)"/><text x="32" y="37.5" text-anchor="middle">${pc(q)}%</text></svg><b>${k === "g" ? "Anota" : `${n} o más`}${r}</b><span>${o ? `DK <b>${f2(o)}</b>` : `mín. <b>${minima(q)}</b>`}</span></div>`;
    }).join("");
    const cred = F.f && F.f[1] ? `<p class="nf-note ftcred">Foto de ${e(p.n)}: ${e(String(F.f[1]).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))} · ${e(F.f[2])} · Wikimedia Commons</p>` : "", esp = k === "g" ? "" : `<div class="ftesp">${fin ? "Esperábamos" : "Esperamos"} <b>${r1(p.mu[ix])} ${var_}</b>${real != null ? ` · hizo <b>${real}</b>` : ""}</div>`, gol = k === "g" && real != null ? `<div class="ftesp">Metió <b>${real} ${real === 1 ? "gol" : "goles"}</b></div>` : "";
    const hero = `<section class="nf-card fthero">${quien}<div class="ftest"><span class="${est[1]}">${est[0]}</span></div>${chips}${esp}${gol}<div class="ftaros" style="grid-template-columns:repeat(${Math.max(van.length, 3)},minmax(0,1fr))">${van.length === 1 ? "<i></i>" : ""}${aros}</div></section>`;
    // Últimos partidos: cada barra con los minutos que jugó; en gris los que jugó poco, porque no se comparan con hoy
    const U = p.u || [], ln = k === "g" ? 1 : qs.reduce((m, x, i) => (Math.abs(x - 0.5) < Math.abs(qs[m - 1] - 0.5) ? i + 1 : m), 1), mx = Math.max(ln, ...U.map((u) => u[iu]), 1), B = U.filter((u) => u[4] >= 45), si = B.filter((u) => u[iu] >= ln).length, prom = U.length ? Math.round(U.reduce((s, u) => s + u[4], 0) / U.length) : 0;
    const nota = !fin && p.st && prom < 45 ? `<div class="ftnota"><b>Venía entrando de cambio.</b> Jugó ${prom} min en promedio y ${p.st === 2 ? "hoy es titular" : "esta vez puede ser titular"}, por eso esperamos más.</div>` : "";
    const graf = U.length ? `<section class="nf-card"><div class="nf-h"><b>Últimos ${U.length} partidos</b>${B.length >= 3 ? `<small>${k === "g" ? "anotó" : `${ln} o más`} en <b class="${si * 2 >= B.length ? "up" : "dn"}">${si} de ${B.length}</b></small>` : ""}</div><div class="ftg3" style="grid-template-columns:repeat(${U.length},minmax(0,1fr))">${U.map((u) => `<div class="${u[4] < 45 ? "p" : u[iu] >= ln ? "s" : "n"}"><b>${u[iu]}</b><i style="height:${Math.max(3, Math.round(u[iu] / mx * 72))}px"></i><small>${u[4]}'</small></div>`).join("")}</div>${nota || (U.some((u) => u[4] < 45) ? '<div class="nf-note" style="text-align:left">En gris, los partidos en que jugó menos de 45 min.</div>' : "")}</section>` : "";
    return `${eqs}${hero}${graf}
      <div class="nf-frozen">🔒 ${g.state === "pre" ? (g.ali ? "Con la alineación confirmada · se congela al iniciar" : "Cambia cuando sale la alineación, cerca de 1 hora antes") : "Análisis de antes del partido: se congeló al iniciar."}${van.some(([n]) => !O[n]) ? "<br><b>Mín.</b> es la cuota desde la que ya paga lo justo." : ""}</div>${cred}`;
  }

  // ---- Partidos anteriores por día (data/registro/fut_dias/), con el calendario de las otras ligas
  const dia = {}, pide = {}; let ind = null;
  async function trae(k) {
    if (Date.now() - (pide[k] || 0) < 3e5) return; pide[k] = Date.now(); const x = await j(`data/registro/fut_dias/${k}.json?h=${Math.floor(Date.now() / 3e5)}`);
    if (x) { if (k === "indice") ind = x; else dia[k] = x; } else { pide[k] = Date.now() - 27e4; if (k === "indice") ind = ind || {}; } if (enCal() && on) render();
  }
  const cuenta = (g) => { const m = g.model, t = g.sh + g.sa, r = [mejor(m.p) === cual(g.sh, g.sa), m.btts >= 0.5 === (g.sh > 0 && g.sa > 0)]; if (t !== m.total) r.push(t > m.total === m.pOver >= 0.5); if (g.box) { const c = g.box.h.c + g.box.a.c; if (c !== m.cl) r.push(c > m.cl === m.pc >= 0.5); } return [r.filter(Boolean).length, r.length]; };
  function calView() {
    trae("indice"); if (!ind) return empty("Cargando los partidos anteriores…"); const dias = Object.keys(ind).filter((d) => ind[d][st.lg]).map(Number).sort(); if (!dias.length) return empty("<b>Todavía no hay partidos guardados de esta liga.</b><br>Cada partido se guarda solo al terminar, con su análisis de antes.");
    if (!dias.includes(st.cDay)) { st.cDay = dias[dias.length - 1]; st.cGid = null; } const hoyD = st.cDay; trae(hoyD);
    const DD = dia[hoyD], larga = (k) => { const x = rdFmt(k, "long"); return x.charAt(0).toUpperCase() + x.slice(1); }, cls = (a) => (a && a[1] ? (a[0] / a[1] >= 0.5 ? "up" : "dn") : ""), g = DD && st.cGid && DD.games[st.cGid];
    if (g) {
      const op = [["partido", "Partido", cuenta(g)], ["mt", "Medio tiempo", null], ["props", "Props", null]].filter((o) => o[0] === "partido" || (o[0] === "mt" ? g.half : (g.pl && (g.pl.h.length || g.pl.a.length)))), sel = op.some((o) => o[0] === st.cSec) ? st.cSec : "partido";
      return `<button class="pback" data-cback="1">‹ Volver a ${e(larga(hoyD))}</button>${op.length > 1 ? seg("csec", op.map((o) => [o[0], o[1]]), sel) : ""}${sel === "partido" ? partido(g) + caja(g) : sel === "mt" ? medioHTML(g) : props(g)}`;
    }
    const rows = dias.flatMap((k) => { const [a, n] = ind[k][st.lg]; return Array.from({ length: n }, (_, i) => ({ day: k, ok: i < a })); }), S = st.cS || (st.cS = {});
    const html = `<section class="nf-card">${rdCal(rows, dias.slice().reverse(), hoyD, S)}<div class="nf-note">% de ganador, total, ambos anotan y esquinas acertados</div></section>`; if (!DD) return html + empty("Cargando los partidos de ese día…");
    const L = Object.values(DD.games).filter((x) => x.lg === st.lg).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), tot = L.reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1]]; }, [0, 0]);
    return html + `<div class="pdh"><b>${e(larga(hoyD))}</b><span>${L.length} partido${L.length > 1 ? "s" : ""} · IA <b class="${cls(tot)}">${tot[0]} de ${tot[1]}</b></span></div><div class="plist2">${L.map((x) => { const c = cuenta(x); return `<button class="pgm" data-cgid="${x.id}"><div class="pgt">${[[x.home, x.sh, x.sh > x.sa], [x.away, x.sa, x.sa > x.sh]].map(([a, p, w]) => `<div>${crest(a, "s")}<b>${e(nm(a))}</b><em class="${w ? "w" : ""}">${p}</em></div>`).join("")}</div><div class="pgs"><b class="${cls(c)}">${c[0]}/${c[1]}</b><small>aciertos IA</small></div><i aria-hidden="true">›</i></button>`; }).join("")}</div>`;
  }

  // ---------------------------------------------------------------- En vivo
  function caja(g) {
    const B = g.box; if (!B || !B.h || B.h.s == null) return ""; const col = colores(g);
    const f = (k, h, a, u = "") => { const w = h + a > 0 ? h / (h + a) * 100 : 50; return `<div class="nhs"><div><b>${h}${u}</b><span>${k}</span><b>${a}${u}</b></div><i><s style="width:${Math.max(3, Math.min(97, w)).toFixed(1)}%;background:${col[0]}"></s><s style="flex:1;background:${col[1]}"></s></i></div>`; };
    return `<section class="nf-card"><div class="nf-h"><b>Estadísticas</b></div>${f("Tiros", B.h.s, B.a.s)}${f("Tiros a puerta", B.h.t, B.a.t)}${f("Tiros de esquina", B.h.c, B.a.c)}${f("Posesión", B.h.pos, B.a.pos, "%")}${B.h.am + B.a.am ? f("Tarjetas amarillas", B.h.am, B.a.am) : ""}${B.h.ro + B.a.ro ? f("Tarjetas rojas", B.h.ro, B.a.ro) : ""}</section>`;
  }
  function ahora(g) {
    const m = g.model, B = g.box, ro = B && B.h ? [B.h.ro || 0, B.a.ro || 0] : g.rojas || [0, 0], mn = descansa(g) ? 45 : Math.min(90, minuto(g)), q = quedan(mn, ro[0], ro[1]), rh = m.mh * q[0], ra = m.ma * q[1], Z = tabla(rh, ra, g.sh, g.sa), van = g.sh + g.sa;
    let L = van + 0.5; for (let x = van + 0.5; x < van + 5; x++) if (Math.abs(mas(Z, x) - 0.5) < Math.abs(mas(Z, L) - 0.5)) L = x;
    const r = rh + ra, no = Math.exp(-r), sig = [(1 - no) * rh / (r || 1), (1 - no) * ra / (r || 1), no];
    // En juego manda Kalshi (70%) y lo nuestro pesa 30%, igual que en las otras ligas
    const K = g.kv && Date.now() - (g.kvT || 0) < 3e5 ? g.kv : {}, mz = (a, b) => 0.3 * a + 0.7 * b, tot = (K.total || []).filter((x) => x[0] > van && Math.abs(x[1] - 0.5) < 0.35).sort((a, b) => Math.abs(a[1] - 0.5) - Math.abs(b[1] - 0.5))[0]; if (tot) L = tot[0];
    const p = tres(Z).map((x, i) => (K.win ? mz(x, K.win[i]) : x)), pO = tot ? mz(mas(Z, L), tot[1]) : mas(Z, L), b = K.si != null && !(g.sh && g.sa) ? mz(ambos(Z), K.si) : ambos(Z);
    return { mn, K, kt: tot && tot[1], T: Z, p, L, pO, b, sig, ro, fr: Math.max(0, 1 - mn / 93) };
  }
  // Lo que pagan en este momento: DraftKings en vivo; si no tiene ese mercado, el precio de Kalshi (1 / %). null si nadie lo da
  const fresco = (g) => (g.dk && Date.now() - Date.parse(g.dk.t) < 18e4 ? g.dk : null);
  function pagan(d, K) {
    d = d || {}; K = K || {}; const inv = (p) => (p > 0 && p < 1 ? Math.max(1.01, 1 / p) : null), W = K.win, k1 = (l) => String(+l);
    const o = {
      gana: (i) => (d.g && d.g[i]) || (W ? inv(W[i]) : null),
      total: (L, m) => { if (d.tot && d.tot[0] === L) return d.tot[m ? 1 : 2]; const r = (K.total || []).find((x) => x[0] === L); return r ? inv(m ? r[1] : 1 - r[1]) : null; },
      hand: (s, l) => {                                                                     // s: 1 local, -1 visita · l: su hándicap
        const h = s > 0 ? l : -l; if (d.sp && d.sp[0] === h) return d.sp[s > 0 ? 1 : 2]; if (l === -0.5) return o.gana(s > 0 ? 0 : 2); if (l === 0.5 && d.dc && d.dc[s > 0 ? 0 : 1]) return d.dc[s > 0 ? 0 : 1];
        const r = (K.sp || []).find((x) => x[0] === -h); if (r) return inv(s > 0 ? r[1] : 1 - r[1]); return l === 0.5 && W ? inv(1 - W[s > 0 ? 2 : 0]) : null;
      },
      equipo: (i, L, m) => { const r = ((d.eq || {})[i ? "a" : "h"] || {})[k1(L)]; return r ? r[m ? 0 : 1] : null; },
      ambos: (b) => (d.si ? d.si[b ? 0 : 1] : K.si != null ? inv(b ? K.si : 1 - K.si) : null),
      esquinas: (L, m) => { const r = (d.c || {})[k1(L)]; return r ? r[m ? 0 : 1] : null; },
    };
    return o;
  }
  const pg = (o, p) => (o ? cta(o) : `mínima <b>${minima(p)}</b>`);
  const deMedio = (g) => g.half || (descansa(g) && g.model ? medio(g.model, g.sh, g.sa, g.box && g.box.h ? [g.box.h.ro || 0, g.box.a.ro || 0] : g.rojas || [0, 0], g.kv && Date.now() - (g.kvT || 0) < 3e5 ? g.kv : null, g.box && g.box.h && g.box.h.s + g.box.a.s ? [g.box.h.s, g.box.a.s] : null) : null);
  const eqMT = (g, h, v, res) => totEquipo({ a: { ic: crest(g.home), nm: e(nm(g.home)) }, h: { ic: crest(g.away), nm: e(nm(g.away)) }, ya: [h.h, h.a], fin: v.x, b: [h.h + h.rh, h.a + h.ra], mas: (l, z) => poMas(l ? h.ra : h.rh, z - (l ? h.a : h.h)), K: v.eq && v.eq.map((q) => q && { x: q.x, p: null }), res });
  function medioHTML(g) {
    const h = deMedio(g); if (!h) return ""; const v = lee(h), fin = !!g.done, M = g.sh - g.sa, T = g.sh + g.sa, ok = (b) => (fin ? (b ? "ok" : "ko") : null), nw = (x) => `<span class="nw">${x}</span>`, t = (i) => (i ? g.away : g.home), P = [], dk = h.t ? h.dk : fresco(g), O = pagan(dk, { win: h.kw, total: h.tl || (h.kt == null ? [] : [[h.L, h.kt]]), sp: h.t ? h.sp : (g.kv || {}).sp });
    if (v.dc) P.push({ k: "GANA O EMPATA", v: `${e(nm(t(v.dc.s)))} ${nw("o empate")}`, p: v.dc.p, od: O.hand(v.dc.s ? -1 : 1, 0.5), r: ok(v.dc.s ? M <= 0 : M >= 0) });
    else P.push({ k: "GANADOR", v: v.w === 1 ? "Empate" : e(nm(t(v.w))), p: v.p[v.w], od: O.gana(v.w), r: ok(v.w === cual(g.sh, g.sa)) });
    if (v.hc) P.push({ k: "HÁNDICAP", v: `${e(nm(v.hc.s > 0 ? g.home : g.away))} ${nw((v.hc.l > 0 ? "+" : "−") + r1(Math.abs(v.hc.l)))}`, p: v.hc.p, od: O.hand(v.hc.s, v.hc.l), r: ok(v.hc.s * M + v.hc.l > 0) });
    P.push({ k: "TOTAL", v: `${v.o ? "Más" : "Menos"} de ${nw(r1(v.L))}`, p: v.o ? v.pO : 1 - v.pO, od: O.total(v.L, v.o), r: ok(T > v.L === v.o) });
    const K0 = g.kalshi || {}, L = g.lines || {}, t0 = (K0.total || []).reduce((b, x) => (!b || Math.abs(x[1] - 0.5) < Math.abs(b[1] - 0.5) ? x : b), null), te = v.x[0] + v.x[1], dt = ((dk || {}).tot || [])[0];
    return mtCard({ uni: "goles", tab: "Tiempos", a: { ic: crest(g.home), nm: e(nm(g.home)) }, h: { ic: crest(g.away), nm: e(nm(g.away)) }, as: h.h, hs: h.a, fin: fin ? [g.sh, g.sa] : null, fijo: h.fijo, win: fin ? (M > 0 ? "a" : M < 0 ? "h" : "") : ["a", "", "h"][v.w],
      C: [["1º", [h.h], [h.a]], ["2º", [fin ? g.sh - h.h : null, v.x[0] - h.h], [fin ? g.sa - h.a : null, v.x[1] - h.a]], ["Final", [fin ? g.sh : null, v.x[0]], [fin ? g.sa : null, v.x[1]]]],
      P, E: eqMT(g, h, v, fin ? [g.sh, g.sa] : null).map((x, i) => Object.assign(x, { od: O.equipo(i, x.x, x.o) })), te, nota: dk ? `Cuotas de DraftKings y Kalshi ${h.fijo ? "al descanso" : "en vivo"}` : "",
      lin: [t0 ? t0[0] : L.total, h.kt != null ? h.L : dt != null ? dt : null] });
  }
  function liveView(g) {
    if (g.state === "pre") { const n = deLiga().filter((x) => x.state === "in").length; return empty(`${n ? `Hay ${n} partido${n > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${e(nm(g.home))} vs ${e(nm(g.away))}</b> empieza ${e(when(g.utc))}.<br>El análisis en vivo aparece al empezar.`); }
    const fin = g.done || g.state === "post", ds = descansa(g), v = fin || !g.model ? null : ahora(g), mt = String(g.clock || "").replace(/'\+/, "+"), q = fin ? "Final" : ds ? "Medio tiempo" : `${g.period === 1 ? "1er" : "2º"} tiempo · ${e(mt)}`, old = Date.now() - (g.vT || Date.parse(D.updated)) > 9e4;
    const tm = (a) => `<div class="nftm">${crest(a, "l")}<span>${e(nm(a))}</span></div>`, roj = v && (v.ro[0] || v.ro[1]) ? `<div class="nhpp" style="background:#3B0A0A;border-color:#DC2626;color:#FECACA"><b>Tarjeta roja</b> · ${v.ro[0] ? e(nm(g.home)) : ""}${v.ro[0] && v.ro[1] ? " y " : ""}${v.ro[1] ? e(nm(g.away)) : ""} con ${v.ro[0] + v.ro[1] > 1 && !(v.ro[0] && v.ro[1]) ? "menos jugadores" : "uno menos"}</div>` : "";
    const board = `<section class="nf-live"><div class="nfst">${fin ? "" : ds ? '<em style="background:#D97706">⏸ DESCANSO</em>' : "<em>EN VIVO</em>"}<span>${q}</span><span style="flex-grow:1"></span><span>${fin ? "" : old ? "⟳ actualizando…" : rp().txt()}</span></div><div class="nfsc">${tm(g.home)}<div class="nfbig">${g.sh}<span>–</span>${g.sa}</div>${tm(g.away)}</div>${roj}${v ? `<div class="ftd">${tresHTML(g, v.p, [0, 1, 2].map(pagan(fresco(g), v.K).gana), null, v.K.win)}</div>` : ""}</section>`;
    const hd = g.model ? medioHTML(g) : ""; if (hd && ds && v) { const h = deMedio(g), z = lee(h); Object.assign(v, { T: z.T, p: z.p, L: z.L, pO: z.pO, b: ambos(z.T) }); }      // en el descanso manda el análisis de medio tiempo
    if (fin) return board + (g.model ? partido(g) : "") + hd + caja(g); if (!v) return board + caja(g);
    const o = v.pO >= 0.5, x = esperado(v.T, mejor(v.p), o, v.L, v.b >= 0.5); if ((Math.min(...x) > 0) !== v.b >= 0.5 && Math.abs(v.b - 0.5) < 0.08) v.b = v.b >= 0.5 ? 0.499 : 0.501;      // casi parejo: del lado del final esperado
    const b = v.b >= 0.5, s = mejor(v.sig), van = g.sh + g.sa, O = pagan(fresco(g), v.K); let rows = ds && hd ? "" : row(sum, "Total", `${o ? "Más" : "Menos"} de ${r1(v.L)} goles`, `van ${van} · ${pg(O.total(v.L, o), o ? v.pO : 1 - v.pO)}${kTxt(v.kt, o)}`, o ? v.pO : 1 - v.pO);
    rows += row(s === 2 ? sum : crest(s ? g.away : g.home), "Próximo gol", s === 2 ? "Ya no caen goles" : e(nm(s ? g.away : g.home)), s === 2 ? "" : `ninguno más: ${pc(v.sig[2])}%`, v.sig[s]);
    if (!(g.sh && g.sa)) rows += row(sum, "Ambos anotan", b ? "Sí" : "No", `${pg(O.ambos(b), b ? v.b : 1 - v.b)}${kTxt(v.K.si, b)}`, b ? v.b : 1 - v.b);
    if (g.box && g.box.h) { const c = g.box.h.c + g.box.a.c, r = (g.model.ce[0] + g.model.ce[1]) * v.fr, f = (l) => poMas(r, l - c); let l = c + 0.5; for (let y = c + 0.5; y < c + 14; y++) if (Math.abs(f(y) - 0.5) < Math.abs(f(l) - 0.5)) l = y; const lc = Object.keys((fresco(g) || {}).c || {}).map(Number).filter((y) => y > c && y % 1); if (lc.length) l = lc.reduce((a, y) => (Math.abs(f(y) - 0.5) < Math.abs(f(a) - 0.5) ? y : a)); const p = f(l), k = p >= 0.5; rows += row(sum, "Tiros de esquina", `${k ? "Más" : "Menos"} de ${r1(l)}`, `van ${c} · ${pg(O.esquinas(l, k), k ? p : 1 - p)}`, k ? p : 1 - p); }
    return board + (ds ? hd : "") + `<section class="nf-card"><div class="nf-h"><b>Análisis IA en vivo</b><small style="white-space:nowrap">final esperado <b style="color:var(--txt);font-size:inherit">${x.join(" – ")}</b></small></div>${rows}</section>` + (ds ? caja(g) : caja(g) + hd);
  }

  // ---------------------------------------------------------------- Odds
  function chart(pts) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1 - y0) * 0.25 || 1, W = 340, H = 140, X = (x) => 34 + (x - x0) / Math.max(1, x1 - x0) * (W - 46), Y = (y) => 10 + (1 - (y - y0 + pad) / (y1 - y0 + 2 * pad)) * (H - 30); let d = `M${X(xs[0]).toFixed(1)} ${Y(ys[0]).toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += ` L${X(xs[i]).toFixed(1)} ${Y(ys[i - 1]).toFixed(1)} L${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`; const col = ys[ys.length - 1] < ys[0] ? "#15803D" : ys[ys.length - 1] > ys[0] ? "#B91C1C" : "#5B6472";
    return `<svg class="nf-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Movimiento de la cuota"><path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(xs[xs.length - 1])}" cy="${Y(ys[ys.length - 1])}" r="4" fill="${col}"/><text x="2" y="${Y(y1) + 4}" font-size="10" fill="#5B6472">${f2(y1)}</text>${y1 !== y0 ? `<text x="2" y="${Y(y0) + 4}" font-size="10" fill="#5B6472">${f2(y0)}</text>` : ""}<text x="34" y="${H - 4}" font-size="10" fill="#5B6472">abrió</text><text x="${W - 8}" y="${H - 4}" font-size="10" fill="#5B6472" text-anchor="end">ahora</text></svg>`;
  }
  function oddsView(g) {
    const H = (D.hist || {})[g.id] || [], m = g.model, L = g.lines || {}; if (!H.length) return empty("DraftKings todavía no publica cuotas de este partido."); const A = H[0], Z = H[H.length - 1], N3 = [nm(g.home), "Empate", nm(g.away)], pr = (r) => { const q = [1, 2, 3].map((i) => 1 / r[i]), s = q[0] + q[1] + q[2]; return q.map((x) => x / s); }, pa = pr(A), pz = pr(Z), dif = pz.map((x, i) => x - pa[i]), mv = dif.indexOf(Math.max(...dif));
    const f = (n, a, b, i) => `<div class="fto"><span>${e(n)}</span><span>${a ? f2(a) : "—"} → <b>${b ? f2(b) : "—"}</b></span><b class="${dif[i] >= 0.01 ? "up" : dif[i] <= -0.01 ? "dn" : ""}">${Math.round(pa[i] * 100)}% → ${Math.round(pz[i] * 100)}%</b></div>`;
    const txt = dif[mv] < 0.01 ? "Casi no se ha movido: la casa no ha cambiado de opinión." : `La casa ahora ve mejor ${mv === 1 ? "el <b>empate</b>" : `a <b>${e(N3[mv])}</b>`}: su cuota bajó porque entró dinero ahí.`, tot = A[4] && Z[4] && A[4] !== Z[4] ? ` También ${Z[4] > A[4] ? "subió" : "bajó"} el total, de ${r1(A[4])} a ${r1(Z[4])}: espera <b>${Z[4] > A[4] ? "más" : "menos"} goles</b>.` : "";
    const K = [["h", N3[0]], ["d", "Empate"], ["a", N3[2]], ["o", "Más"], ["u", "Menos"]], ix = { h: 1, d: 2, a: 3, o: 5, u: 6 }[st.oK], fin = g.state === "pre" ? Date.now() : Date.parse(g.utc); let s = H.map((r) => [r[0] === "open" ? null : Date.parse(r[0]), r[ix]]).filter((x) => x[1]); const t0 = (s.find((x) => x[0]) || [fin])[0] - 36e5; s = s.map((x) => [x[0] || t0, x[1]]); if (s.length) s.push([fin, s[s.length - 1][1]]);
    const w = mejor(m.p), v = (n, p, o) => `<div class="fto"><span>${n}</span><span>paga <b>${o ? f2(o) : "—"}</b> · mínima <b>${minima(p)}</b></span><b>${pc(p)}%</b></div>`, o = m.pOver >= 0.5, b = m.btts >= 0.5, k = m.pc >= 0.5;
    return `<section class="nf-card"><div class="nf-h"><b>Lectura de líneas</b><small>abrió → ahora</small></div>${f(N3[0], A[1], Z[1], 0)}${f("Empate", A[2], Z[2], 1)}${f(N3[2], A[3], Z[3], 2)}<div class="nf-note" style="text-align:left">${txt}${tot}</div></section>
      <section class="nf-card"><div class="nf-h"><b>IA contra DraftKings</b><small>nuestro %</small></div>${v(w === 1 ? "Empate" : e(N3[w]) + " gana", m.p[w], [L.h, L.d, L.a][w])}${v(`${o ? "Más" : "Menos"} de ${r1(m.total)}`, o ? m.pOver : 1 - m.pOver, o ? L.over : L.under)}${v(`Ambos anotan: ${b ? "sí" : "no"}`, b ? m.btts : 1 - m.btts, b ? L.si : L.no)}${v(`${k ? "Más" : "Menos"} de ${r1(m.cl)} esquinas`, k ? m.pc : 1 - m.pc, k ? L.cmas : L.cmenos)}</section>
      <section class="nf-card"><div class="nf-h"><b>Movimiento de la cuota</b></div><div class="ftm">${K.map(([x, n]) => `<button data-fo="${x}" aria-pressed="${x === st.oK}">${e(n)}</button>`).join("")}</div>${s.length > 1 ? chart(s) : empty("Sin datos de esta cuota.")}</section>`;
  }

  // ---------------------------------------------------------------- pantalla
  function render() {
    const el = $("#futView"); if (!el || !D) return; const g = game(), L = deLiga(), vivos = (l) => D.games.filter((x) => x.lg === l && x.state === "in").length;
    $("#updatedFut").textContent = `${LIG[st.lg][0]} · ${L.length} partido${L.length === 1 ? "" : "s"}${vivos(st.lg) ? ` · ${vivos(st.lg)} en vivo` : ""}`;
    const nav = `<div class="nf-nav" role="group" aria-label="Secciones Fútbol">${[["live", `${L.some((x) => x.state === "in") ? '<i class="nf-dot"></i>' : ""}En vivo`], ["ia", "Análisis IA"], ["odds", "Odds"]].map(([k, l]) => `<button data-nt="${k}" aria-pressed="${st.tab === k}">${l}</button>`).join("")}</div>`;
    const tag = (x) => (x.state === "in" ? `${descansa(x) ? "Desc." : "Vivo"} ${x.sh}–${x.sa}` : x.state === "post" ? (x.done && x.model ? `${x.sh}–${x.sa}` : "Aplazado") : when(x.utc)), grp = (t, f) => { const a = L.filter(f); return a.length ? `<optgroup label="${t}">${a.map((x) => `<option value="${x.id}" data-t="${e(tag(x))}"${g && x.id === g.id ? " selected" : ""}>${e(nm(x.home))} vs ${e(nm(x.away))}${g && x.id === g.id ? "" : ` · ${e(tag(x))}`}</option>`).join("")}</optgroup>` : ""; };
    const fila = `<div class="ftsel"><button class="ftb" data-flg="1" aria-expanded="${st.ligas}" aria-label="Liga: ${LIG[st.lg][0]}">${flag(st.lg, 32)}</button>${enCal() ? `<div class="ftn">${LIG[st.lg][0]}</div>` : `<label class="sr" for="ftG">Partido</label><div class="nf-gsel">${g ? `<select id="ftG">${grp("En vivo", (x) => x.state === "in")}${grp("Próximos", (x) => x.state === "pre")}${grp("Terminados", (x) => x.state === "post")}</select>` : `<select disabled><option>Sin partidos</option></select>`}</div>`}
      ${st.ligas ? `<div class="ftpop" role="menu">${Object.entries(LIG).map(([k, v]) => `<button role="menuitem" data-fli="${k}" class="${k === st.lg ? "on" : ""}">${flag(k, 28)}<b>${v[0]}</b><small class="${vivos(k) ? "vv" : ""}">${vivos(k) ? "en vivo" : `${deLiga(k).filter((x) => x.state === "pre").length || ""}`}</small></button>`).join("")}</div>` : ""}</div>`;
    const sub = st.tab === "ia" ? seg("fs", [["partido", "Partido"], ["props", "Props"], ["cal", "Calendario"]], st.sec) : "";
    const body = enCal() ? calView() : !g ? empty("<b>No hay partidos de esta liga en los próximos días.</b><br>Aparecen solos cuando se acercan.") : st.tab === "ia" ? (st.sec === "props" ? props(g) : partido(g)) : st.tab === "live" ? liveView(g) : oddsView(g);
    el.innerHTML = `<div class="nf"><div class="srcs">${franja([["ESPN", D.updated], ["DraftKings", D.updated], ["Kalshi", D.kalshiUpdated], ["SX Bet", D.sxUpdated]])}</div>${nav}${fila}${sub}${body}<p class="nf-note">Son estimaciones, no garantías. Apuesta con responsabilidad.</p></div>`;
    const each = (q, f) => el.querySelectorAll(q).forEach((b) => b.addEventListener("click", () => { f(b.dataset); render(); })), arr = () => setTimeout(() => window.scrollTo(0, 0));
    each("[data-nt]", (d) => { st.tab = d.nt; st.ligas = false; const x = game(); if (d.nt === "live" && x && !st.manual && x.state !== "in") elige(); }); each("[data-fs]", (d) => { st.sec = d.fs; st.cGid = null; st.pid = null; });
    each("[data-flg]", () => { st.ligas = !st.ligas; }); each("[data-fli]", (d) => { st.lg = d.fli; st.ligas = false; st.manual = false; st.cDay = st.cGid = null; try { localStorage.setItem("pr_fut_lg", d.fli); } catch (x) { /* sin almacenamiento */ } elige(); setTimeout(marcadores); });
    each("[data-fl]", (d) => { st.lado = d.fl; st.pid = null; }); each("[data-fk]", (d) => { st.k = d.fk; }); each("[data-fo]", (d) => { st.oK = d.fo; });
    each("[data-cgid]", (d) => { st.cGid = d.cgid; st.cSec = "partido"; st.pid = null; arr(); }); each("[data-cback]", () => { st.cGid = null; arr(); }); each("[data-csec]", (d) => { st.cSec = d.csec; });
    each("[data-rdd]", (d) => { st.cDay = +d.rdd; }); each("[data-rdm]", (d) => { const S = st.cS; let y = Math.floor(S.rdYm / 100), q = S.rdYm % 100 + +d.rdm; if (q < 1) { q = 12; y--; } if (q > 12) { q = 1; y++; } S.rdMes = y * 100 + q; });
    const s = $("#ftG", el); if (s) s.addEventListener("change", () => { st.gid = s.value; st.manual = true; st.pid = null; st.ligas = false; s.blur(); render(); }); const p = $("#ftP", el); if (p) { p._foto = (i) => foto(st.fo[0], st.fo[1], { i }, 44); } if (p) p.addEventListener("change", () => { st.pid = p.value; p.blur(); render(); });
  }
  const FUT = { start, stop: () => { on = false; }, logo: LOGO, _tabla: tabla, _tres: tres, _mas: mas, _ambos: ambos, _esperado: esperado, _quedan: quedan, _medio: medio, _lee: lee, _pagan: pagan };
  if (typeof window !== "undefined") window.FUT = FUT; if (typeof module !== "undefined" && module.exports) module.exports = FUT;
})();
