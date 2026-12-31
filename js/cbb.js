/* Pick&Roll · Básquet colegial (hombres), independiente de NBA y NFL.
 * Lee data/cbb.json (scripts/cbb/update_cbb.py) y, durante los partidos, la VPS (cbb_vivo.json) o ESPN.
 * Pestañas: En vivo | Análisis IA (antes del partido) | Odds. Sin props.
 */
"use strict";
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const pc = (p) => Math.max(1, Math.min(99, Math.round(p * 100)));      // nada es 100% seguro
  // Marcador esperado en enteros que coincide con el ganador, el hándicap y el total que se marcan (el mismo cálculo de la NBA)
  const marc = (T, M, pH, xS, pS, xT, pT, sa = 0, sh = 0) => PNCore.nbaLive.esperado({ T, M, sa, sh, hw: pH >= 0.5, xS, s: pS >= 0.5, xT, o: pT >= 0.5 });
  const erf = (x) => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const sg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + r1(Math.abs(v));
  const VPS = "https://api.cubehero.us/cbb_vivo.json";
  const SDT = 16.623, SDM = 11.232;
  // Curva en vivo, la misma de scripts/cbb/cbb_params.json (18,693 partidos): [segundos que faltan, 6 pesos del total, desviación, 2 pesos de la ventaja, desviación]
  const LIVE = [[2340,0.9567,0.0497,0.0623,2.7995,-2.7427,5.7,15.355,1.0161,-0.3561,10.961],[2280,0.9568,0.064,0.0603,1.4846,-1.4113,5.6631,15.251,1.0184,-0.3546,10.908],[2220,0.9568,0.064,0.0603,1.4846,-1.4113,5.6631,15.251,1.0184,-0.3546,10.908],[2160,0.9554,0.079,0.0562,0.4919,-0.4203,5.9241,15.049,1.0233,-0.3551,10.802],[2100,0.9509,0.0985,0.0523,0.2606,-0.1743,6.4803,14.832,1.0278,-0.3522,10.688],[2040,0.9474,0.1174,0.0486,0.0548,0.0289,6.9844,14.607,1.0333,-0.3512,10.574],[1980,0.9459,0.1281,0.0457,-0.0189,0.099,7.2788,14.389,1.0385,-0.3482,10.452],[1920,0.9432,0.14,0.0433,-0.0505,0.1252,7.7278,14.164,1.0438,-0.3461,10.326],[1860,0.9422,0.1542,0.0403,-0.0473,0.1203,7.9631,13.929,1.0499,-0.3465,10.197],[1800,0.9449,0.1695,0.0372,-0.0589,0.1222,7.8225,13.688,1.0556,-0.3472,10.067],[1740,0.9488,0.1817,0.0331,-0.0318,0.0979,7.5391,13.447,1.0614,-0.3499,9.934],[1680,0.9513,0.1953,0.0271,-0.0123,0.0797,7.4,13.195,1.0678,-0.3554,9.801],[1620,0.9544,0.2077,0.0214,-0.0021,0.0681,7.1858,12.937,1.0732,-0.3603,9.663],[1560,0.9606,0.2202,0.0158,0.0052,0.0594,6.6612,12.669,1.0779,-0.364,9.518],[1500,0.9668,0.2301,0.0096,0.0273,0.0439,6.1193,12.398,1.0834,-0.3705,9.372],[1440,0.9594,0.2381,0.0049,0.0304,0.0423,6.7231,12.122,1.0884,-0.3753,9.219],[1380,0.9549,0.2423,0.0015,0.0548,0.0234,6.9892,11.849,1.0941,-0.382,9.058],[1320,0.9579,0.2428,-0.0031,0.0736,0.0065,6.6666,11.585,1.1016,-0.3903,8.895],[1260,0.9616,0.2455,-0.0068,0.0875,-0.009,6.2902,11.305,1.1105,-0.398,8.714],[1200,0.9369,0.2442,-0.0109,0.083,-0.0057,8.0981,11.053,1.1227,-0.4089,8.547],[1140,0.9383,0.2419,-0.0156,0.0774,-0.0052,8.0107,10.811,1.1322,-0.4206,8.377],[1080,0.9723,0.2352,-0.0202,0.0776,-0.0099,5.8302,10.588,1.1428,-0.4381,8.216],[1020,0.9772,0.2298,-0.0235,0.0836,-0.0192,5.3532,10.337,1.1443,-0.4507,8.028],[960,0.9703,0.2228,-0.027,0.0908,-0.0284,5.5843,10.084,1.1467,-0.4622,7.83],[900,0.9603,0.216,-0.031,0.1008,-0.0365,5.9616,9.818,1.1458,-0.4675,7.605],[840,0.9615,0.2103,-0.0363,0.1151,-0.0447,5.7411,9.547,1.1508,-0.4799,7.381],[780,0.9682,0.2079,-0.0403,0.1445,-0.0592,5.1945,9.252,1.1556,-0.4947,7.144],[720,0.9114,0.2047,-0.0432,0.172,-0.0711,7.3307,8.948,1.1622,-0.5149,6.905],[660,0.9142,0.2097,-0.0443,0.1703,-0.0745,7.0659,8.619,1.1712,-0.5277,6.66],[600,0.8994,0.2109,-0.0455,0.1769,-0.0798,7.3263,8.291,1.1717,-0.5486,6.395],[540,0.8896,0.204,-0.0485,0.2163,-0.1065,7.1758,7.957,1.1776,-0.5701,6.104],[480,0.858,0.2082,-0.056,0.2376,-0.1195,7.5943,7.617,1.1788,-0.6057,5.786],[420,0.8403,0.2032,-0.0529,0.2563,-0.1397,7.542,7.233,1.2075,-0.6495,5.506],[360,0.8298,0.1991,-0.0531,0.2467,-0.1487,7.3032,6.832,1.2105,-0.6938,5.148],[300,0.8368,0.1907,-0.0531,0.2628,-0.1658,6.4899,6.398,1.1967,-0.729,4.766],[240,0.7862,0.1909,-0.0521,0.2675,-0.1822,6.5907,5.938,1.2331,-0.8395,4.346],[210,0.8001,0.1926,-0.0538,0.2628,-0.1888,6.1068,5.693,1.2646,-0.888,4.111],[180,0.829,0.1929,-0.0484,0.2644,-0.196,5.4579,5.457,1.2934,-0.9324,3.855],[150,0.821,0.1874,-0.043,0.2496,-0.1984,5.2928,5.187,1.2911,-1.005,3.602],[120,0.8027,0.1713,-0.0408,0.2247,-0.1956,5.1642,4.885,1.3294,-1.0871,3.313],[90,0.8003,0.1866,-0.0344,0.174,-0.1855,4.8837,4.501,1.4138,-1.1955,2.954],[60,0.8672,0.2746,-0.023,0.0585,-0.1515,4.4155,3.949,1.5611,-1.4961,2.529],[45,0.7614,0.3459,-0.0166,-0.0301,-0.1183,4.4666,3.504,1.7335,-1.7366,2.257],[30,0.5153,0.5097,-0.0101,-0.119,-0.0747,4.2769,2.873,1.8518,-2.1671,1.896]];
  const LOGO = '<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><circle cx="20" cy="22" r="10" fill="none" stroke="#FF6A1A" stroke-width="2.2"/><path d="M10 22h20M20 12v20M13.2 15.2c3.6 3.6 3.6 10 0 13.6M26.8 15.2c-3.6 3.6-3.6 10 0 13.6" fill="none" stroke="#FF6A1A" stroke-width="1.6"/><path d="M20 4l11 4.4L20 12.8 9 8.4z" fill="#FFFFFF"/></svg>';
  let D = null, loading = null, on = false, vivoT = 0, espT = 0, timers = false;
  const st = { tab: "ia", gid: null, big: true, book: "dk", oKind: "total", oSide: null, oBook: "dk", manual: false };

  // ---------------------------------------------------------------- datos
  async function j(url, ms = 9000) { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); try { const r = await fetch(url, { cache: "no-store", signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (x) { return null; } finally { clearTimeout(tm); } }
  const LK = ["state", "done", "sh", "sa", "period", "clock", "tname", "detail", "lq"];
  const mins = (g) => (Date.parse(g.utc) - Date.now()) / 6e4;
  const reloj = (c) => { const t = String(c == null ? "" : c).trim(); if (!t) return null; if (t.includes(":")) { const [a, b] = t.split(":"); return (parseFloat(a) || 0) * 60 + (parseFloat(b) || 0); } return parseFloat(t) || 0; };
  const avance = (x) => (x.state === "post" ? 1e6 : x.state === "in" ? (x.period || 1) * 2000 - (reloj(x.clock) ?? 1200) : 0);
  // Nunca retrocede: solo se acepta un dato que va igual o más adelante en el partido
  function pon(g, v, t) { if (avance(v) < avance(g) && Date.now() - (g.vT || 0) < 12e4) return; const ck0 = g.clock, p0 = g.period; for (const k of LK) if (v[k] != null) g[k] = v[k]; g.vT = t || Date.now(); if (g.clock !== ck0 || g.period !== p0) g.ckT = Date.now(); }
  const relojTxt = (g) => { const b = reloj(g.clock) || 0; return minSeg(g.state !== "in" || pausa(g) ? b : relojCorre(g, g.period, b, g.period >= 2 && b < 60)); };
  function pinta() { const g = on && D && !document.hidden && st.tab === "live" && game(); if (g) { ponTxt("cbCk", relojTxt(g)); ponTxt("cbAct", rp().txt()); } }
  async function load() {
    let n = null;
    for (let i = 0; i < 3 && !n; i++) { n = await j("data/cbb.json?h=" + Math.floor(Date.now() / 12e4) + (i ? "&r=" + i : "")); if (!n) await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); }
    if (!n && !D && window.caches) { try { const c = await caches.match("data/cbb.json"); if (c) n = await c.json(); } catch (x) { /* sin copia */ } }
    if (!n) return !!D;
    const old = new Map((D ? D.games : []).map((g) => [g.id, g]));
    for (const g of n.games) { const o = old.get(g.id); if (o && (avance(o) > avance(g) || (o.state === "in" && avance(o) === avance(g)))) { for (const k of LK.concat("vT", "dT", "ckT", "ckM", "lp", "corria")) g[k] = o[k]; } if (o && o.kalshiLive) g.kalshiLive = o.kalshiLive; }
    if (D && D.half) n.half = Object.assign({}, n.half, D.half);
    D = n; return true;
  }
  async function vivo() {
    const V = await j(VPS + "?_=" + Date.now()); if (!V || !V.games) return false;
    if (Date.now() - Date.parse(V.updated) > 12e5) return false;                 // la VPS se quedó atrás: se usa ESPN
    vivoT = Date.now();
    for (const g of D.games) { const v = V.games[g.id]; if (!v) continue;
      if (v.state === "pre" && g.state === "pre") { if (v.lines) g.lines = v.lines; if (v.kalshi) g.kalshi = v.kalshi; }
      if (v.state && v.state !== "pre" && !(Date.now() - (g.dT || 0) < 15e3)) pon(g, v, Date.parse(v.t));      // el directo de ESPN es más nuevo que la VPS
      if (v.kalshiLive) g.kalshiLive = v.kalshiLive; }
    D.half = Object.assign(D.half || {}, V.half || {});
    if (Date.parse(V.kalshiUpdated) > (Date.parse(D.kalshiUpdated) || 0)) D.kalshiUpdated = V.kalshiUpdated;
    D.vivoUpdated = V.updated; return true;
  }
  // Directo de ESPN, solo el partido elegido: marcador rápido (cada 2 s mientras ves En vivo), y respaldo si no responde la VPS
  async function espn(g) {
    const x = await espnEvento("basketball/mens-college-basketball", g.id); if (!x) return false; espT = Date.now();
    g.lp = x.lp; pon(g, x, Date.now()); g.dT = Date.now(); return true;
  }
  let R = null;
  const rp = () => R || (R = rapido({
    juego: () => { const g = on && D && st.tab === "live" ? game() : null; return g && (g.state === "in" || (g.state === "pre" && mins(g) < 0 && mins(g) > -240)) ? g : null; },
    async pide(g) { const foto = () => JSON.stringify([LK.map((k) => g[k]), !!g.dT]), a = foto(), ok = await espn(g); if (ok && foto() !== a && on && !typing()) { const y = window.scrollY; render(); window.scrollTo(0, y); } return ok; }
  }));
  const typing = () => escribiendo();      // está en base.js (en GitHub este archivo corre solo, sin pantalla)
  async function tick(force) {
    if (!on || !D) return;
    if (document.hidden && (!D.games.some((g) => g.state === "in") || Date.now() - vivoT < 55000)) return;   // segundo plano: una vez por minuto y solo con partido en juego
    const act = D.games.some((g) => g.state === "in" || (g.state === "pre" && mins(g) < 20));
    if (!force && !act && Date.now() - vivoT < 24e4) return;
    const ok = await vivo(), g = game();
    if (g && (g.state === "in" || (g.state === "pre" && mins(g) < 0)) && (!ok || Date.now() - (g.vT || 0) > 6e4)) await espn(g);
    if (on && !typing()) { const y = window.scrollY; render(); window.scrollTo(0, y); }
  }
  async function start() {
    on = true;
    if (D) { render(); tick(true); return; }
    if (loading) return loading;
    $("#cbbView").innerHTML = '<div class="loading">Cargando básquet colegial…</div>';
    loading = (async () => {
      if (!(await load())) { loading = null; $("#cbbView").innerHTML = '<div class="err"><b>Todavía no hay datos de básquet colegial.</b><br>Se generan solos en unos minutos; vuelve a intentar.<br><button class="addbtn" id="cbRetry" style="margin-top:12px">Reintentar</button></div>'; $("#cbRetry").onclick = start; return; }
      await vivo();
      if (D.games.some((x) => x.state === "in")) st.tab = "live";
      if (!lista().length) st.big = false;
      elige(); if (on) render(); tick(true); rp().pulso();
      if (!timers) {
        timers = true; setInterval(tick, 2e4); setInterval(() => rp().pulso(), 2e3); setInterval(pinta, 1e3);
        setInterval(async () => { if (on && !typing() && document.visibilityState === "visible") { const y = window.scrollY; await load(); await vivo(); render(); window.scrollTo(0, y); } }, 3e5);
        const wake = () => { if (on && document.visibilityState === "visible") { tick(true); rp().ya(); } };      // al volver a la app se empieza de cero
        document.addEventListener("visibilitychange", wake); window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
      }
    })();
    return loading;
  }

  // ---------------------------------------------------------------- piezas
  const enCal = () => st.tab === "ia" && st.gm === "cal";
  const T = (a) => (enCal() && ((dia[st.cDay] || {}).teams || {})[a]) || D.teams[a] || {};
  const nm = (a) => T(a).short || "—", rk = (a) => (T(a).rank ? `<i class="cb-rk">${T(a).rank}</i>` : "");
  const nmR = (a) => rk(a) + e(nm(a));
  const crest = (a, cls = "") => `<img class="nf-crest ${cls}" src="https://a.espncdn.com/i/teamlogos/ncaa/500/${e(a)}.png" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const sum = '<span class="nf-crest" style="display:grid;place-items:center;background:#E9ECF1;border-radius:50%;font-weight:700;color:var(--txt2)" aria-hidden="true">Σ</span>';
  const when = (u) => { const d = new Date(u); return isNaN(d) ? "" : d.toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(".", ""); };
  const lista = () => D.games.filter((g) => !st.big || g.big);
  const game = () => D.games.find((g) => g.id === st.gid) || lista()[0] || D.games[0];
  function elige() { const L = lista(), pick = (f) => L.find(f) || D.games.find(f); const g = (st.tab === "live" && pick((x) => x.state === "in")) || pick((x) => x.state === "pre") || pick((x) => x.state === "in") || L[L.length - 1] || D.games[0]; st.gid = g ? g.id : null; }
  const chip = (r) => (r ? `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : r === "ko" ? "✕ Falló" : "Empate"}</span>` : "");
  const pct = (p) => `<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${pc(p)}%</b><i><s style="width:${pc(p)}%"></s></i></div>`;
  const row = (ic, k, v, sub, p, res) => `<div class="nf-row">${ic}<div class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${res || ""}${pct(p)}</div>`;
  const empty = (t) => `<div class="nf-empty">${t}</div>`;
  // Descanso, fin de la primera mitad o prórroga por empezar
  function pausa(g) { if (g.state !== "in") return null; const n = String(g.tname || "").toUpperCase(), c = reloj(g.clock); if (c > 2 && c < (g.period > 2 ? 300 : 1200)) return null; if (/HALFTIME/.test(n) || (g.period === 1 && c === 0)) return "Medio tiempo"; if ((/END_PERIOD/.test(n) || c === 0) && g.period >= 2) return g.sh === g.sa ? `Empate · viene ${g.period > 2 ? `el ${g.period - 1}º ` : ""}tiempo extra` : "Fin del tiempo"; return null; }

  // ---------------------------------------------------------------- cálculo en vivo (igual que cbb_model.py)
  function kv(t) { const K = LIVE; t = Math.max(K[K.length - 1][0], Math.min(K[0][0], t)); for (let i = 1; i < K.length; i++) if (t >= K[i][0]) { const a = K[i], b = K[i - 1], w = (t - a[0]) / ((b[0] - a[0]) || 1); return a.slice(1).map((x, n) => x + w * (b[n + 1] - x)); } return K[K.length - 1].slice(1); }
  function calc(seg, sh, sa, L, S) {
    const c = kv(seg), f = seg / 2400, tot = sh + sa, m = sh - sa;
    const r = c[0] * f * L + c[1] * (tot - L * (1 - f)) * f + c[2] * Math.abs(S) + c[3] * Math.min(Math.abs(m), 12) + c[4] * Math.abs(m) + c[5], g = Math.min(1, seg / 30);
    return { T: tot + Math.max(r, 0) * g, sdT: Math.max(c[6] * Math.sqrt(g), 0.6), M: m + (c[7] * -S * f + c[8] * m * f) * g, sdM: Math.max(c[9] * Math.sqrt(g), 0.5) };
  }
  // Tiempo extra, medido con 1,300 prórrogas (2019-2022): [segundos que faltan, parte del total de antes que falta por anotar, desviación del total, desviación de la ventaja]
  const OT = [[300, 0.139, 5.91, 4.83], [240, 0.118, 5.5, 4.5], [180, 0.0946, 5.03, 3.97], [120, 0.0713, 4.57, 3.47], [60, 0.0477, 3.84, 2.71], [30, 0.0307, 3, 2.14], [10, 0.0122, 1.92, 1.45], [0, 0, 0.3, 0.3]];
  function kot(t) { for (let i = 1; i < OT.length; i++) if (t >= OT[i][0]) { const a = OT[i], b = OT[i - 1], w = (Math.min(t, 300) - a[0]) / (b[0] - a[0]); return a.slice(1).map((x, n) => x + w * (b[n + 1] - x)); } return OT[OT.length - 1].slice(1); }
  const emp0 = (v) => Phi((0.5 - v.M) / v.sdM) - Phi((-0.5 - v.M) / v.sdM);
  const emp = (v) => Phi((0.5 - v.M) / v.sdM) - Phi((-0.5 - v.M) / v.sdM);
  const gana = (v) => 1 - Phi((0.5 - v.M) / v.sdM) + emp(v) * (0.5 + 0.02 * Math.max(-10, Math.min(10, v.M)));
  const mas = (v, x) => { const p0 = v.ot ? v.p0 || 0 : emp(v); return (1 - Phi((x - v.T) / v.sdT)) * (1 - p0) + p0 * (1 - Phi((x - v.T - 19) / Math.hypot(v.sdT, 8))); };
  const por = (v, x) => 1 - Phi((x - v.M) / v.sdM);
  // Puntos finales de un equipo (prórroga incluida). Medido con 18,693 partidos (2019-2022): dice 62.5% y acierta 62.4% en la 1ª mitad; 66.3% y 66.3% en la 2ª
  const eqE = (v, h) => (v.T + (h ? v.M : -v.M)) / 2;
  const eqMas = (v, h, x) => { const m = eqE(v, h), s = Math.hypot(v.sdT, v.sdM) / 2, p0 = v.ot ? v.p0 || 0 : emp(v); return (1 - Phi((x - m) / s)) * (1 - p0) + p0 * (1 - Phi((x - m - 9.5) / Math.hypot(s, 4))); };
  // Lo mismo, pero con el centro que dicen el total (más de L: pL) y el hándicap (local por más de x: pX) de Kalshi
  const kalEq = (v, L, pL, x, pX) => Object.assign({}, v, { T: L + v.sdT * invPhi(pL), M: x + v.sdM * invPhi(pX) });
  const base = (m) => [m.total != null ? m.total : m.exp, m.spreadHome != null ? m.spreadHome : -m.margin];
  function ahora(g) {
    const m = g.model; if (!m) return null; const [L, S] = base(m), c = reloj(g.clock), emp = g.period >= 2 && c === 0 && g.sh === g.sa;      // terminó empatado: faltan los 5 minutos del tiempo extra
    if (g.period > 2 || emp) { const s = emp ? 300 : Math.min(300, c ?? 300), k = kot(s), v = { ot: true, seg: s, T: g.sh + g.sa + L * k[0], sdT: k[1], M: g.sh - g.sa - S * s / 2400, sdM: k[2] }; v.p0 = Math.min(0.6, 1.6 * emp0(v)); return v; }
    const seg = g.period === 2 ? Math.min(1200, c ?? 1200) : 1200 + Math.min(1200, c ?? 1200);
    return Object.assign(calc(seg, g.sh, g.sa, L, S), { seg });
  }
  // Líneas principales de Kalshi (las más cercanas al 50%)
  function kMain(g, K) {
    K = K || {}; const o = { spAll: [], totAll: [] }; if (K.win && K.win[g.home] != null) o.winH = K.win[g.home];
    o.spAll = (K.spread || []).map((r) => (r[0] === g.home ? { x: r[1], p: r[2], v: r[3] } : { x: -r[1], p: 1 - r[2], v: r[3] })); o.totAll = (K.total || []).map((r) => ({ L: r[0], p: r[1], v: r[2] }));
    const near = (z) => { const q = z.filter((r) => r.v == null || r.v >= 100), a = q.length ? q : z; return a.reduce((x, y) => (Math.abs(y.p - 0.5) < Math.abs(x.p - 0.5) ? y : x)); }; if (o.spAll.length) o.sp = near(o.spAll); if (o.totAll.length) o.tot = near(o.totAll); return o;
  }
  // En juego manda Kalshi (70%) y lo nuestro pesa 30%, igual que en la NBA: el mercado ve faltas, lesiones y quién está en la cancha
  const inv = (p) => { let a = -4, b = 4; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (Phi(m) < p) a = m; else b = m; } return (a + b) / 2; };
  const sirve = (r) => r && Math.abs(r.p - 0.5) < 0.25 && (r.v == null || r.v >= 100);      // sin casi dinero, ese precio no dice nada
  function mezcla(g, c, KM) {
    const v = Object.assign({}, c), mz = (a, b) => 0.3 * a + 0.7 * b;
    if ((c.seg == null || c.seg > 5) && sirve(KM.tot)) v.T = Math.max(g.sh + g.sa, mz(c.T, KM.tot.L + inv(KM.tot.p) * c.sdT));
    if ((c.seg == null || c.seg > 5) && sirve(KM.sp)) v.M = mz(c.M, KM.sp.x + inv(KM.sp.p) * c.sdM);
    v.pH = KM.winH != null ? mz(gana(c), KM.winH) : gana(v); return v;
  }
  const cuo = (p, ap = "") => { const o = p > 0 ? 1 / p : 0; return o > 1 && o < 100 ? `<span class="nf-cuo"><small>Cuota</small><b>${ap}${o.toFixed(2)}</b></span>` : ""; };
  const pre = (m) => ({ T: m.exp, sdT: SDT, M: m.margin, sdM: SDM, ot: true });
  // ★ Valor: cuota de 1.7 o más donde la IA da al menos 4 puntos más que la casa
  function valor(g, v, pH, KM, L, titulo) {
    // Solo del mismo lado que el análisis de arriba (nunca "Más" arriba y "Menos" aquí). En vivo se muestra una línea; antes del partido, la de Kalshi y la de DraftKings
    const G = g.lines || {}, ls = (a, x) => { const r = [a, x].filter((y) => y != null); return L ? r : r.slice(0, 1); };
    const xs = ls(KM.sp && KM.sp.x, G.spreadHome != null ? -G.spreadHome : null), xt = ls(KM.tot && KM.tot.L, G.total), mismo = (tm, txt) => (/ gana$/.test(txt) ? (pH >= 0.5) === (tm === g.home) : tm ? xs.every((x) => (por(v, x) >= 0.5) === (tm === g.home)) : xt.every((x) => (mas(v, x) >= 0.5) === txt.startsWith("Más")));
    let b = null; const add = (tm, txt, p, kp, bk, vol) => { const o = 1 / kp; if (!mismo(tm, txt) || (vol != null && vol < 1000) || !(o >= 1.7 && o <= 3) || p - kp < 0.04 || p - kp > 0.12) return; if (!b || p - kp > b.ev) b = { tm, txt, p, kp, bk, o, ev: p - kp }; };
    if (KM.winH != null) { add(g.home, `${nm(g.home)} gana`, pH, KM.winH, "Kalshi"); add(g.away, `${nm(g.away)} gana`, 1 - pH, 1 - KM.winH, "Kalshi"); }
    KM.spAll.forEach((r) => { const q = por(v, r.x); add(g.home, `${nm(g.home)} ${sg(-r.x)}`, q, r.p, "Kalshi", r.v); add(g.away, `${nm(g.away)} ${sg(r.x)}`, 1 - q, 1 - r.p, "Kalshi", r.v); });
    KM.totAll.forEach((r) => { const q = mas(v, r.L); add(null, `Más de ${r1(r.L)}`, q, r.p, "Kalshi", r.v); add(null, `Menos de ${r1(r.L)}`, 1 - q, 1 - r.p, "Kalshi", r.v); });
    if (L) {
      if (L.mlHome) add(g.home, `${nm(g.home)} gana`, pH, 1 / L.mlHome, "DK"); if (L.mlAway) add(g.away, `${nm(g.away)} gana`, 1 - pH, 1 / L.mlAway, "DK");
      if (L.spreadHome != null) { const q = por(v, -L.spreadHome); if (L.spreadHomeOdds) add(g.home, `${nm(g.home)} ${sg(L.spreadHome)}`, q, 1 / L.spreadHomeOdds, "DK"); if (L.spreadAwayOdds) add(g.away, `${nm(g.away)} ${sg(-L.spreadHome)}`, 1 - q, 1 / L.spreadAwayOdds, "DK"); }
      if (L.total != null) { const q = mas(v, L.total); if (L.over) add(null, `Más de ${r1(L.total)}`, q, 1 / L.over, "DK"); if (L.under) add(null, `Menos de ${r1(L.total)}`, 1 - q, 1 / L.under, "DK"); }
    }
    return b ? `<section class="nf-val">${b.tm ? crest(b.tm) : sum}<div style="flex-grow:1"><div class="t">★ ${titulo} · CUOTA 1.7+</div><b class="v">${e(b.txt)}</b></div><div class="o"><b>${b.o.toFixed(2)}</b><div>IA ${pc(b.p)}% · ${b.bk} ${pc(b.kp)}%</div></div></section>` : "";
  }
  const fMar = (g, x) => (g.done ? (g.sh - g.sa === x ? "push" : g.sh - g.sa > x ? "H" : "A") : null);
  const rMar = (g, x, home) => { const f = fMar(g, x); return chip(!f ? null : f === "push" ? f : (f === "H") === home ? "ok" : "ko"); };
  const rTot = (g, L, ov) => chip(!g.done ? null : g.sh + g.sa === L ? "push" : (g.sh + g.sa > L) === ov ? "ok" : "ko");
  const filaG = (g, pH, sub, tit = "Ganador", q) => { const h = pH >= 0.5; return row(crest(h ? g.home : g.away), tit, `${e(nm(h ? g.home : g.away))} gana`, sub ? sub(h) : "", h ? pH : 1 - pH, rMar(g, 0, h) || (q ? cuo(q(h)) : "")); };
  const filaH = (g, q, x, tit, sub, k) => { const h = q >= 0.5; return row(crest(h ? g.home : g.away), tit, `${e(nm(h ? g.home : g.away))} ${sg(h ? -x : x)}`, sub ? sub(h) : "", h ? q : 1 - q, rMar(g, x, h) || (k ? cuo(k(h)) : "")); };
  const filaT = (g, q, L, tit, sub, k) => { const o = q >= 0.5; return row(sum, tit, `${o ? "Más" : "Menos"} de ${r1(L)}`, sub ? sub(o) : "", o ? q : 1 - q, rTot(g, L, o) || (k ? cuo(k(o)) : "")); };

  const cta = (o, x) => (o ? `cuota <b>${(+o).toFixed(2)}</b>${x ? " · " + x : ""}` : ""), cK = (p) => `cuota <b>${Math.max(1.01, 1 / Math.max(.01, p)).toFixed(2)}</b> · Kalshi ${pc(p)}%`;
  // ---------------------------------------------------------------- Análisis IA
  function mitades(g, m) {
    const R = [0, 1].map((i) => { const q = g.lq || {}; return q.h && q.a && q.h.length > i && q.a.length > i && (g.done || g.period > i + 1 || (i === 0 && pausa(g) === "Medio tiempo")) ? [q.a[i], q.h[i]] : null; });
    const lado = (a, h) => (h > a ? 0 : h < a ? 2 : 1), ab = (k) => (k === 1 ? "Empate" : e(T(k ? g.away : g.home).ab));
    const box = (i) => { const x = m.mit[i], w = x.w, k = w[2] > w[0] ? 2 : 0, r = R[i], ok = r && lado(...r) === k; return `<div>${i + 1}ª mitad<b>${ab(k)} ${pc(w[k])}%</b><small>${x.a}–${x.h}</small>${r ? `<i class="${ok ? "ok" : "ko"}">${ok ? "✓" : "✕"} ${r[0]}–${r[1]}</i>` : ""}</div>`; };
    return `<div class="nf-qh"><b>¿Quién gana cada mitad?</b></div><div class="nf-qs cb-mit">${box(0)}${box(1)}</div>`;
  }
  function iaView(g) {
    const m = g.model, L = g.lines || {}, fin = g.done, KM = kMain(g, g.kalshi), hasK = KM.winH != null || KM.sp || KM.tot, k = hasK && st.book === "k";
    const v = pre(m), xS = k && KM.sp ? KM.sp.x : m.spreadHome != null ? -m.spreadHome : null, xT = k && KM.tot ? KM.tot.L : m.total;
    const mc = marc(m.exp, m.margin, m.pWinHome, xS, xS == null ? 0 : k && KM.sp ? por(v, xS) : m.pCoverHome, xT, xT == null ? 0 : k && KM.tot ? mas(v, xT) : m.pOver);
    const score = fin ? `<b>${g.sa} – ${g.sh}</b><span>final · esperábamos ${mc.a}–${mc.h}</span>` : `<b>${mc.a} – ${mc.h}</b><span>marcador esperado</span>`;
    const team = (a, l) => `<div class="nf-team">${crest(a, "l")}<b>${nmR(a)}</b><span>${e(T(a).rec || "")} · ${l}</span></div>`;
    const seg = hasK ? `<div class="nf-seg two" role="group" aria-label="Casa"><button data-book="dk" aria-pressed="${!k}">DraftKings</button><button data-book="k" aria-pressed="${!!k}">Kalshi</button></div>` : "";
    const pH = m.pWinHome, esp = `esperamos ${mc.a + mc.h}`; let rows = "";
    if (!k) {
      rows = filaG(g, pH, (h) => cta(h ? L.mlHome : L.mlAway, sxq(L, "gana")));
      if (m.pCoverHome != null) rows += filaH(g, m.pCoverHome, -m.spreadHome, "Hándicap", (h) => cta(h ? L.spreadHomeOdds : L.spreadAwayOdds, sxq(L, "hand")));
      if (m.pOver != null) rows += filaT(g, m.pOver, m.total, `Total · ${esp}`, (o) => cta(o ? L.over : L.under, sxq(L, "total")));
    } else {
      if (KM.winH != null) rows += filaG(g, pH, (h) => cK(h ? KM.winH : 1 - KM.winH), "Ganador");
      if (KM.sp) rows += filaH(g, por(v, KM.sp.x), KM.sp.x, "Hándicap", (h) => cK(h ? KM.sp.p : 1 - KM.sp.p));
      if (KM.tot) rows += filaT(g, mas(v, KM.tot.L), KM.tot.L, `Total · ${esp}`, (o) => cK(o ? KM.tot.p : 1 - KM.tot.p));
    }
    const ritmo = m.pace >= 72 ? "ritmo rápido" : m.pace <= 65 ? "ritmo lento" : "ritmo normal";
    return `<section class="nf-card"><div class="nf-match">${team(g.away, "visita")}<div class="nf-score">${score}</div>${team(g.home, g.neutral ? "sede neutral" : "local")}</div>${seg}${rows}${mitades(g, m)}
      <div class="nf-note">${ritmo} · ${Math.round(m.pace)} posesiones por equipo${g.venue ? " · " + e(g.venue) : ""}</div></section>${g.state === "pre" ? valor(g, v, pH, KM, L, "VALOR") : ""}
      <div class="nf-frozen">🔒 ${g.state === "pre" ? "Antes del partido · se congela al iniciar y al final se marca ✓ / ✕" : `Análisis de antes del partido: se congeló al iniciar${fin ? " · ✓ / ✕ ya calificados" : " · se califica al terminar"}.`}</div>${g.state !== "pre" && !enCal() ? descanso(g) : ""}`;
  }

  // ---- Partidos anteriores por día (data/registro/cbb_dias/), con el mismo calendario de la NBA y la NFL
  const dia = {}, pide = {}; let ind = null;
  async function trae(k) {                                         // k: "indice" o el día
    if (Date.now() - (pide[k] || 0) < 3e5) return; pide[k] = Date.now();
    const x = await j(`data/registro/cbb_dias/${k}.json?h=${Math.floor(Date.now() / 3e5)}`);
    if (x) { if (k === "indice") ind = x; else dia[k] = x; } else { pide[k] = Date.now() - 27e4; if (k === "indice") ind = ind || {}; }
    if (enCal() && on) render();
  }
  const modo = () => `<div class="bmode gmode" role="group" aria-label="Ver">${[["hoy", "Próximos"], ["cal", '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendario']].map(([k, l]) => `<button data-gm="${k}" aria-pressed="${(st.gm || "hoy") === k}">${l}</button>`).join("")}</div>`;
  // Ganador, hándicap y total: [acertados, calificados]; los empates no cuentan
  const suma = (r) => { r = r.filter(([x]) => x); return [r.filter(([x, p]) => (x > 0) === (p >= 0.5)).length, r.length]; };
  const cuenta = (g) => { const m = g.model, M = g.sh - g.sa, r = [[M, m.pWinHome]]; if (m.pCoverHome != null && m.spreadHome != null) r.push([M + m.spreadHome, m.pCoverHome]); if (m.pOver != null && m.total != null) r.push([g.sh + g.sa - m.total, m.pOver]); return suma(r); };
  const cuentaMT = (g) => { const h = g.half; if (!h) return null; const M = g.sh - g.sa, hm = (t) => t === g.home; const c = suma([[M, hm(h.win[0]) ? 1 : 0], [(hm(h.sp[0]) ? M : -M) + h.sp[1], 1], [(h.tot[1] === "o" ? 1 : -1) * (g.sh + g.sa - h.tot[0]), 1]]), E = sumaE(eqMT(g, h, [g.sa, g.sh])); return [c[0] + E.filter(Boolean).length, c[1] + E.length]; };
  // Los que acaban de terminar entran al calendario en ese momento; GitHub los guarda en su siguiente vuelta (cada 20 min)
  function alDia() {
    const H = {}; D.games.forEach((g) => { if (g.done && g.model) (H[+new Date(Date.parse(g.utc) - 288e5).toISOString().slice(0, 10).replace(/-/g, "")] ||= []).push(g); });
    for (const k in H) {
      if (!dia[k]) { if (ind[k]) { trae(k); continue; } dia[k] = { teams: {}, games: {} }; }
      const Z = dia[k].games, falta = H[k].filter((g) => !Z[g.id]); if (!falta.length) continue;
      falta.forEach((g) => { Z[g.id] = Object.assign({}, g, { date: +k, half: (D.half || {})[g.id] }); });
      ind[k] = Object.values(Z).reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1], t[2] + 1]; }, [0, 0, 0]);
    }
  }
  function calView() {
    trae("indice"); if (!ind) return empty("Cargando los partidos anteriores…");
    alDia();
    const dias = Object.keys(ind).map(Number).sort(); if (!dias.length) return empty("<b>Todavía no hay partidos guardados.</b><br>Cada partido se guarda solo al terminar, con su análisis de antes y el del medio tiempo.");
    if (!dias.includes(st.cDay)) { st.cDay = dias[dias.length - 1]; st.cGid = null; } const hoyD = st.cDay; trae(hoyD);
    const DD = dia[hoyD], larga = (k) => { const x = rdFmt(k, "long"); return x.charAt(0).toUpperCase() + x.slice(1); }, cls = (a) => (a && a[1] ? (a[0] / a[1] >= 0.5 ? "up" : "dn") : "");
    const g = DD && st.cGid && DD.games[st.cGid];
    if (g) {
      const cu = cuotasPasado(g, nm, (t) => crest(t, "s")), op = [["ia", "Análisis IA", cuenta(g)], ["cu", "Cuotas", cu.n], ["mt", "Medio tiempo", cuentaMT(g)]], sel = op.some((x) => x[0] === st.cSec) ? st.cSec : "ia";
      return `<button class="pback" data-cback="1">‹ Volver a ${e(larga(hoyD))}</button>${pasadoHTML({ utc: g.utc, extra: (g.period || 2) > 2, away: [crest(g.away, "l"), nmR(g.away)], home: [crest(g.home, "l"), nmR(g.home)], sa: g.sa, sh: g.sh, secs: op, sel })}${sel === "ia" ? iaView(g) : sel === "cu" ? cu.html : descanso(g) || empty("De este partido no quedó guardado el medio tiempo.")}`;
    }
    const rows = dias.flatMap((k) => Array.from({ length: ind[k][1] }, (_, i) => ({ day: k, ok: i < ind[k][0] }))), S = st.cS || (st.cS = {});
    let html = `<section class="nf-card">${rdCal(rows, dias.slice().reverse(), hoyD, S)}<div class="nf-note">% de ganador, hándicap y total acertados</div></section>`;
    if (!DD) return html + empty("Cargando los partidos de ese día…");
    const all = Object.values(DD.games).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), big = all.filter((x) => x.big), dos = big.length && big.length < all.length, L = dos && st.big ? big : all;
    const tot = L.reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1]]; }, [0, 0]);
    if (dos) html += `<div class="nf-seg two" role="group" aria-label="Partidos"><button data-big="1" aria-pressed="${st.big}">Destacados ${big.length}</button><button data-big="0" aria-pressed="${!st.big}">Todos ${all.length}</button></div>`;
    return html + `<div class="pdh"><b>${e(larga(hoyD))}</b><span>${L.length} partido${L.length > 1 ? "s" : ""} · IA <b class="${cls(tot)}">${tot[0]} de ${tot[1]}</b></span></div>
      <div class="plist2">${L.map((x) => { const c = cuenta(x); return `<button class="pgm" data-cgid="${x.id}"><div class="pgt">${[[x.away, x.sa, x.sa > x.sh], [x.home, x.sh, x.sh > x.sa]].map(([a, p, w]) => `<div>${crest(a, "s")}<b>${nmR(a)}</b><em class="${w ? "w" : ""}">${p}</em></div>`).join("")}</div><div class="pgs"><b class="${cls(c)}">${c[0]}/${c[1]}</b><small>aciertos IA</small></div><i aria-hidden="true">›</i></button>`; }).join("")}</div>`;
  }

  // ---------------------------------------------------------------- En vivo
  function colores(g) {
    const rgb = (h) => { const m = String(h || "").replace("#", ""); return m.length === 6 ? [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) : [128, 128, 128]; };
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let a = T(g.away).color, h = T(g.home).color; if (lum(rgb(a)) < 40) a = T(g.away).alt; if (lum(rgb(a)) > 235) a = "#5B6472";
    if (dist(rgb(a), rgb(h)) < 120 || lum(rgb(h)) < 40 || lum(rgb(h)) > 235) { const x = T(g.home).alt; h = x && dist(rgb(a), rgb(x)) >= 120 && lum(rgb(x)) < 235 ? x : "#C9CED6"; } return [a, h];
  }
  // Total por equipo al medio tiempo, con la misma fórmula de "Puntos por equipo"
  const finMT = (h) => finalMT(h.T, h.M, h.tot[1] === "o", h.tot[0]);
  function eqMT(g, h, res) {
    const [L, S] = g.model ? base(g.model) : [h.T, -h.M], v = Object.assign(calc(1200, h.h, h.a, L, S), { T: h.T, M: h.M }), x = h.sp[0] === g.home ? -h.sp[1] : h.sp[1], s = (t) => ({ ic: crest(t), nm: e(nm(t)) });
    const [, pS, pT] = h.kp || [], vk = pS > 0 && pT > 0 ? kalEq(v, h.tot[0], h.tot[1] === "o" ? pT : 1 - pT, x, h.sp[0] === g.home ? pS : 1 - pS) : null;
    return totEquipo({ a: s(g.away), h: s(g.home), km: vk && ((l, z) => eqMas(vk, l, z)), ya: [h.a, h.h], fin: finMT(h), b: [(h.tot[0] - x) / 2, (h.tot[0] + x) / 2], Ks: lineasEq(h.eq, [g.away, g.home]), mas: (l, z) => eqMas(v, l, z), res, par: Date.parse(h.t) > MT_PAR });
  }
  function descanso(g) {
    const h = g.half || (D.half || {})[g.id]; if (!h) return "";
    const fin = !!g.done, M = g.sh - g.sa, T0 = g.sh + g.sa, r = (d) => (!fin ? null : d === 0 ? "push" : d > 0 ? "ok" : "ko"), nw = (x) => `<span class="nw">${x}</span>`, hm = (t) => t === g.home, lado = (t) => (hm(t) ? M : -M);
    const [FA, FH] = finMT(h), q = g.lq || {}, R = (k) => (fin && (q[k] || []).length > 1 ? q[k][1] : null), ov = h.tot[1] === "o", x = hm(h.sp[0]) ? -h.sp[1] : h.sp[1];      // x: el local por más de x
    const L = g.lines || {}, A = kMain(g, g.kalshi), t0 = A.tot ? A.tot.L : L.total, x0 = A.sp ? A.sp.x : L.spreadHome != null ? -L.spreadHome : null, v = h.val;
    return mtCard({ a: { ic: crest(g.away), nm: e(nm(g.away)) }, h: { ic: crest(g.home), nm: e(nm(g.home)) }, tab: "Mitades", as: h.a, hs: h.h, fin: fin ? [g.sa, g.sh] : null, fijo: h.fijo, win: (fin ? M : h.M) >= 0 ? "h" : "a",
      C: [["1ª", [h.a], [h.h]], ["2ª", [R("a"), FA - h.a], [R("h"), FH - h.h]], ["Final", [fin ? g.sa : null, FA], [fin ? g.sh : null, FH]]],
      P: [{ k: "GANADOR", v: e(nm(h.win[0])), p: h.win[1], kp: (h.kp || [])[0], r: r(lado(h.win[0])) }, { k: "HÁNDICAP", v: `${e(nm(h.sp[0]))} ${nw(sg(h.sp[1]))}`, p: h.sp[2], kp: (h.kp || [])[1], an: x0 == null || x0 === x ? "" : sg(hm(h.sp[0]) ? -x0 : x0), r: r(lado(h.sp[0]) + h.sp[1]) }, { k: "TOTAL", v: `${ov ? "Más" : "Menos"} de ${nw(r1(h.tot[0]))}`, p: h.tot[2], kp: (h.kp || [])[2], r: r(ov ? T0 - h.tot[0] : h.tot[0] - T0) }],
      E: eqMT(g, h, fin ? [g.sa, g.sh] : null), te: FA + FH, nota: h.k ? "" : "Con la línea de antes del partido", lin: [t0, h.k ? h.tot[0] : null],
      val: v ? { ic: v.tm ? crest(v.tm) : '<i class="sg">Σ</i>', v: v.k === "T" ? `${v.o ? "Más" : "Menos"} de ${r1(v.x)}` : v.k === "G" ? `${e(nm(v.tm))} gana` : `${e(nm(v.tm))} ${sg(v.x)}`, p: v.p, kp: v.kp, odds: v.odds, r: r(v.k === "T" ? (v.o ? T0 - v.x : v.x - T0) : lado(v.tm) + (v.k === "G" ? 0 : v.x)), lim: "1.7 A 2.2" } : !fin && h.k && "val" in h ? "no" : null });
  }
  // Puntos de cada equipo: lo que lleva, lo que esperamos al final y el % para la línea de tu casa (− / + la cambian), igual que en la NBA
  function equipos(g, v, KL, mc) {
    const my = (st.eq = st.eq || {})[g.id] || {}, L = g.lines || {}, col = colores(g), k = KL.sp && KL.tot, T0 = k ? KL.tot.L : L.total != null ? L.total : g.model.total, S0 = k ? KL.sp.x : L.spreadHome != null ? -L.spreadHome : g.model.spreadHome != null ? -g.model.spreadHome : null;
    const fila = (t, h, ya) => {
      const ex = Math.max(ya, eqE(v, h)), fin = Math.max(ya, h ? mc.h : mc.a); let base = Math.max(ya, Math.floor(T0 != null && S0 != null ? (T0 + (h ? S0 : -S0)) / 2 : ex)) + 0.5;
      if (mc.eq) base = mc.eq[h ? 1 : 0];      // en el descanso, la misma línea de la tarjeta
      // La línea de inicio se acomoda para que "Esperamos" sea el mismo número que el final esperado de arriba
      for (let i = 0; i < 4; i++) { const o = eqMas(v, h, base) >= 0.5; if (o && fin <= base && base - 1 > ya) base--; else if (!o && fin >= base) base++; else break; }
      const kE = g.kalshiLive && Date.now() - Date.parse(g.kalshiLive.t) < 18e4 ? lineasEq(g.kalshiLive.team, [t])[0] : [], pa = mc.eq ? null : parejaEq(kE, ya, fin, (z) => eqMas(v, h, z)); if (pa) base = pa.x;
      const x = my[t] != null ? my[t] : base, mio = my[t] != null && my[t] !== base;
      const q = ya > x ? 1 : Math.min(0.99, Math.max(0.01, eqMas(v, h, x))), o = q >= 0.5, p = o ? q : 1 - q, falta = Math.max(0, Math.floor(x) + 1 - ya);
      const kp = kE.find((r) => r.x === x), ka = !kp && k && ya <= x ? eqMas(kalEq(v, KL.tot.L, KL.tot.p, KL.sp.x, KL.sp.p), h, x) : null; let esp = fin; if (o && esp <= x) esp = Math.floor(x) + 1; else if (!o && esp >= x) esp = Math.max(ya, Math.ceil(x) - 1);
      return `<div class="vveq"><div class="vveh">${crest(t)}<div class="grow"><b>${e(nm(t))}</b><small>lleva ${ya} · ${falta ? `le faltan ${falta} para el Más` : "ya pasó la línea"}</small></div><div class="vvee"><small>Esperamos</small><b>${esp}</b></div></div>
        <div class="vvel"><div class="vvst"><button data-eq="${t}" data-d="-1" data-x="${x}" aria-label="Bajar la línea de ${e(nm(t))}">−</button><b>${r1(x)}</b><button data-eq="${t}" data-d="1" data-x="${x}" aria-label="Subir la línea de ${e(nm(t))}">+</button></div><span class="grow">${ya > x ? "✓ Ya se dio" : o ? "Más" : "Menos"}</span>${kp && ya <= x ? cuo(o ? kp.p : 1 - kp.p) : ka ? cuo(o ? ka : 1 - ka, "≈ ") : ""}<b class="vvep${p < 0.55 ? " mid" : ""}">${pc(p)}%</b></div>
        <small class="vvor">${mio ? `tu línea · <button class="vvre" data-eqr="${t}">usar ${r1(base)}</button>` : kp ? "línea de Kalshi en vivo" : k ? "línea y cuota calculadas con Kalshi en vivo" : "línea calculada de antes del partido"}</small>
        <i class="vveb"><s style="width:${Math.min(100, ya / Math.max(ex, x) * 100).toFixed(1)}%;background:${col[h ? 1 : 0]}"></s></i></div>`;
    };
    return `<section class="nf-card"><div class="nf-h"><b>Puntos por equipo</b><small>− / + para tu casa</small></div>${fila(g.away, false, g.sa || 0)}${fila(g.home, true, g.sh || 0)}</section>`;
  }
  // ¿Quién gana la mitad en juego? [segundos que le faltan, peso del hándicap de antes, cuánto recupera el que va abajo, desviación de la ventaja]
  // Medido con 18,693 partidos (2019-2022) y probado en una temporada que no vio: dice 55%, 75% y 85% y acierta 55%, 75% y 85%; empates 3.8% y 3.8%
  const MIT = [[1200, 1.146, -0.467, 9.1], [900, 1.162, -0.381, 8.16], [600, 1.211, -0.347, 6.84], [300, 1.202, -0.294, 4.95], [120, 1.196, -0.259, 3.19], [60, 1.33, -0.375, 2.33], [0, 1.33, -0.375, 2.33]];
  function kmit(s) { for (let i = 1; i < MIT.length; i++) if (s >= MIT[i][0]) { const a = MIT[i], b = MIT[i - 1], w = (Math.min(s, 1200) - a[0]) / (b[0] - a[0]), k = [1, 2, 3].map((n) => a[n] + w * (b[n] - a[n])); if (s < 60) k[2] = 2.33 * Math.sqrt(Math.max(s, 1) / 60); return k; } }
  const lados = (mu, sd) => { const a = Phi((-0.5 - mu) / sd), h = 1 - Phi((0.5 - mu) / sd); return { a, h, e: Math.max(0, 1 - a - h) }; };
  // Marcador de una mitad: P puntos entre los dos y mu de ventaja del local; ya: lo que llevan. El que tiene más % nunca sale abajo
  function marcMit(P, mu, x, ya) { let h = Math.max(ya[1], Math.round((P + mu) / 2)), a = Math.max(ya[0], Math.round(P) - h); const s = x.h > x.a; if (s ? h < a : a < h) { const t = h + a; h = Math.max(ya[1], s ? Math.ceil(t / 2) : Math.floor(t / 2)); a = Math.max(ya[0], t - h); } return [a, h]; }
  // T, M: final esperado (ya con Kalshi) · c0: lo nuestro sin Kalshi · → [1ª, 2ª] con est: "fin", "vivo" o "prox"
  function porMitad({ seg, sa, sh, q, T, M, sdM, M0, S, des, dicho }) {
    const m = sh - sa, falta = Math.max(0, T - sh - sa), una = { dicho, est: "vivo" }, dos = {};
    if (seg > 1200 && !des) {
      const s = seg - 1200, k = kmit(s), f = s / 2400, r1_ = k[0] * -S * f + k[1] * m * f + (M - M0) * s / seg, mu1 = m + r1_, x = lados(mu1, k[2]), P1 = sa + sh + Math.round(falta * s * 0.473 / (s * 0.473 + 1200 * 0.527));
      const mu2 = M - mu1, y = lados(mu2, 9.35); Object.assign(una, { x, ya: [sa, sh], p: marcMit(P1, mu1, x, [sa, sh]) }); Object.assign(dos, { est: "prox", x: y, p: marcMit(Math.round(T) - P1, mu2, y, [0, 0]) }); return [una, dos];
    }
    const h1 = des ? [sa, sh] : q; if (!h1) return null; const w = h1[1] - h1[0], ya = [sa - h1[0], sh - h1[1]], mu = M - w, x = lados(mu, Math.max(0.3, sdM));
    Object.assign(una, { est: "fin", real: h1 }); Object.assign(dos, { est: des ? "prox" : "vivo", x, ya: des ? null : ya, p: marcMit(Math.round(T) - h1[0] - h1[1], mu, x, ya) }); return [una, dos];
  }
  function mitadVivo(g, c0, v, des) {
    const m = g.model, d = m && m.mit; if (!d || v.ot || v.seg == null) return ""; const q = g.lq || {}, h1 = (q.h || []).length && (q.a || []).length ? [q.a[0], q.h[0]] : null, R = porMitad({ seg: v.seg, sa: g.sa || 0, sh: g.sh || 0, q: h1, T: v.T, M: v.M, sdM: v.sdM, M0: c0.M, S: base(m)[1], des, dicho: d[0].w });
    if (!R) return ""; const i = R[0].est === "vivo" ? 0 : 1, r = R[i], col = colores(g).map((c) => (c === "#C9CED6" ? "#0E1116" : c)), ab = (h) => e(T(h ? g.home : g.away).ab), n = ["1ª", "2ª"], P = r.p;
    const ya = r.ya && r.ya[0] + r.ya[1] > 0 ? `${r.ya[0] === r.ya[1] ? `Van empatados ${r.ya[0]}–${r.ya[1]}` : `Va ${e(nm(r.ya[0] > r.ya[1] ? g.away : g.home))} ${Math.max(...r.ya)}–${Math.min(...r.ya)}`} · faltan ${relojTxt(g)}` : r.est === "vivo" ? "Apenas empieza" : "Empieza después del descanso";
    const bar = (t, p, cc) => `<div class="nf-drvr"><div><span>${e(nm(t))}</span><b class="pp">${pc(p)}%</b></div><i><s style="width:${pc(p)}%;background:${cc}"></s></i></div>`;
    const tile = (z, k) => { let t, w; if (z.est === "fin") { const [ph, , pa] = z.dicho, s = ph >= pa, dif = z.real[1] - z.real[0], o = dif === 0 ? "=" : (dif > 0) === s ? "✓" : "✕"; t = `${ab(s)} ${pc(s ? ph : pa)}%`; w = `<i class="${o === "✓" ? "ok" : o === "✕" ? "ko" : ""}">${o} ${z.real[0]}–${z.real[1]}</i>`; } else { const s = z.x.h > z.x.a; t = `${ab(s)} ${pc(s ? z.x.h : z.x.a)}%`; w = z.est === "vivo" ? '<i class="vvon">en juego</i>' : `<small>${z.p[0]}–${z.p[1]}</small>`; } return `<div class="${k === i ? "nffin" : ""}">${n[k]} mitad<b>${t}</b>${w}</div>`; };
    return `<section class="nf-card"><div class="nf-drvh" style="display:block;text-align:center"><b style="font-size:15.5px">¿Quién gana la ${n[i]} mitad?</b><small>${ya}</small></div><div class="nf-drv" style="margin-top:0">${bar(g.away, r.x.a, col[0])}${bar(g.home, r.x.h, col[1])}<div class="nf-note">Empate ${pc(r.x.e)}% · marcador probable <b style="color:var(--txt);white-space:nowrap">${P[0]}–${P[1]} = ${P[0] + P[1]}</b></div></div><div class="nf-qs cb-mit">${R.map(tile).join("")}</div></section>`;
  }
  function liveView(g) {
    if (g.state === "pre") { const n = D.games.filter((x) => x.state === "in").length; return empty(`${n ? `Hay ${n} partido${n > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${e(nm(g.away))} @ ${e(nm(g.home))}</b> empieza ${e(when(g.utc))}.<br>El análisis en vivo aparece al empezar.`); }
    const fin = g.done || g.state === "post", ps = pausa(g), KL = g.kalshiLive && !fin && Date.now() - Date.parse(g.kalshiLive.t) < 18e4 ? kMain(g, g.kalshiLive) : kMain(g, null), _ = ["sp", "tot"].forEach((k) => { if (!sirve(KL[k])) delete KL[k]; }), c0 = fin ? null : ahora(g), c = c0 && mezcla(g, c0, KL), hf = ps === "Medio tiempo" ? (D.half || {})[g.id] : null, pH = c && (hf ? (hf.win[0] === g.home ? hf.win[1] : 1 - hf.win[1]) : c.pH), col = colores(g), ck = `<span id="cbCk">${relojTxt(g)}</span>`;
    const q = fin ? "Final" : ps || (g.period > 2 ? `${g.period > 3 ? `${g.period - 2}º tiempo` : "Tiempo"} extra · ` + ck : `${g.period || 1}ª mitad · ${ck}`), old = Date.now() - (g.vT || Date.parse(D.updated)) > 9e4;
    const tm = (a) => `<div class="nftm">${crest(a, "l")}<span>${nmR(a)}</span></div>`;
    const board = `<section class="nf-live"><div class="nfst">${fin ? "" : ps ? '<em style="background:#D97706">⏸ DESCANSO</em>' : "<em>EN VIVO</em>"}<span>${q}</span><span style="flex-grow:1"></span><span>${fin ? "" : old ? "⟳ actualizando…" : `<span id="cbAct">${rp().txt()}</span>`}</span></div>
      <div class="nfsc">${tm(g.away)}<div class="nfbig">${g.sa}<span>–</span>${g.sh}</div>${tm(g.home)}</div>
      ${c ? `<div class="nfwp"><div><span>Probabilidad de ganar</span><b>${e(T(g.away).ab)} ${pc(1 - pH)}% · ${e(T(g.home).ab)} ${pc(pH)}%</b></div><i style="background:${col[1]}"><s style="width:${pc(1 - pH)}%;background:${col[0]}"></s></i></div>` : ""}</section>`;
    if (fin) { const m = g.model; return board + `<section class="nf-card"><div class="nf-h"><b>¿Se cumplió el análisis de antes?</b></div>${filaG(g, m.pWinHome)}${m.pCoverHome != null ? filaH(g, m.pCoverHome, -m.spreadHome, "Hándicap") : ""}${m.pOver != null ? filaT(g, m.pOver, m.total, "Total") : ""}${m.mit ? mitades(g, m) : ""}</section>` + descanso(g); }
    if (!c) return board;
    const L = g.lines || {};
    const xS = KL.sp ? KL.sp.x : L.spreadHome != null ? -L.spreadHome : null, xT = KL.tot ? KL.tot.L : L.total != null ? L.total : null;
    const mc = marc(c.T, c.M, pH, xS, xS == null ? 0 : por(c, xS), xT, xT == null ? 0 : mas(c, xT), g.sa || 0, g.sh || 0);
    let rows = filaG(g, pH, (h) => `Final esperado ${mc.a} – ${mc.h}${KL.winH != null ? ` · Kalshi ${pc(h ? KL.winH : 1 - KL.winH)}%` : ""}`, "Ganador", KL.winH != null ? (h) => (h ? KL.winH : 1 - KL.winH) : null);
    if (KL.sp) rows += filaH(g, por(c, KL.sp.x), KL.sp.x, "Hándicap · Kalshi", (h) => `Kalshi ${pc(h ? KL.sp.p : 1 - KL.sp.p)}%`, (h) => (h ? KL.sp.p : 1 - KL.sp.p));
    else if (L.spreadHome != null) rows += filaH(g, por(c, -L.spreadHome), -L.spreadHome, "Hándicap · línea de antes");
    if (KL.tot) rows += filaT(g, mas(c, KL.tot.L), KL.tot.L, "Total · Kalshi", (o) => `Esperamos ${mc.a + mc.h} · Kalshi ${pc(o ? KL.tot.p : 1 - KL.tot.p)}%`, (o) => (o ? KL.tot.p : 1 - KL.tot.p));
    else if (L.total != null) rows += filaT(g, mas(c, L.total), L.total, "Total · línea de antes", () => `Esperamos ${mc.a + mc.h} puntos`);
    const falta = c.T - g.sh - g.sa, two = (a, b, x, y) => `<div class="nf-qs" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div>${a}<b>${x}</b></div><div>${b}<b>${y}</b></div></div>`;
    let cajas = ""; if (!c.ot && g.period <= 1 && !ps) { const s1 = c.seg - 1200, h1 = falta * s1 * 0.473 / (s1 * 0.473 + 1200 * 0.527); const van = (g.sh || 0) + (g.sa || 0), m1 = van + Math.round(h1); cajas = two("1ª mitad termina con", "2ª mitad", `${m1} pts`, `${mc.a + mc.h - m1} pts`); } else if (!c.ot && !ps) cajas = `<div class="nf-qs" style="grid-template-columns:1fr"><div>Total esperado<b>${mc.a + mc.h} pts</b></div></div>`;
    const ana = `<section class="nf-card"><div class="nf-h"><b>Análisis IA en vivo</b><small style="white-space:nowrap">van ${g.sa || 0} + ${g.sh || 0} = <b style="color:var(--txt);font-size:inherit">${(g.sa || 0) + (g.sh || 0)}</b></small></div>${rows}${cajas}</section>`, hd = descanso(g), md = ps === "Medio tiempo" && hd;
    // En el descanso manda el análisis de medio tiempo
    const eq = md ? equipos(g, Object.assign({}, c, { T: hf.T, M: hf.M }), KL, { a: finMT(hf)[0], h: finMT(hf)[1], eq: eqMT(g, hf).map((z) => z.x) }) : equipos(g, c, KL, mc);
    const mv = md ? mitadVivo(g, c0, Object.assign({}, c, { T: finMT(hf)[0] + finMT(hf)[1], M: hf.M }), true) : ps ? "" : mitadVivo(g, c0, Object.assign({}, c, { T: mc.a + mc.h }), false);
    return board + (md ? hd + eq + mv : ana + eq + mv + valor(g, c, pH, KL, null, "VALOR EN VIVO") + hd);
  }

  // ---------------------------------------------------------------- Odds
  function chart(pts, fmt, col, end) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1 - y0) * 0.25 || 1, W = 340, H = 140;
    const X = (x) => 34 + ((x - x0) / Math.max(1, x1 - x0)) * (W - 46), Y = (y) => 10 + (1 - (y - y0 + pad) / (y1 - y0 + 2 * pad)) * (H - 30); let d = `M${X(xs[0]).toFixed(1)} ${Y(ys[0]).toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += ` L${X(xs[i]).toFixed(1)} ${Y(ys[i - 1]).toFixed(1)} L${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`;
    return `<svg class="nf-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Movimiento de la línea"><line x1="34" x2="${W - 8}" y1="${Y(ys[0])}" y2="${Y(ys[0])}" stroke="#E3E6EB" stroke-dasharray="4 4"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(xs[xs.length - 1])}" cy="${Y(ys[ys.length - 1])}" r="4" fill="${col}"/><text x="2" y="${Y(y1) + 4}" font-size="10" fill="#5B6472">${fmt(y1)}</text>${y1 !== y0 ? `<text x="2" y="${Y(y0) + 4}" font-size="10" fill="#5B6472">${fmt(y0)}</text>` : ""}<text x="34" y="${H - 4}" font-size="10" fill="#5B6472">abrió</text><text x="${W - 8}" y="${H - 4}" font-size="10" fill="#5B6472" text-anchor="end">${end}</text></svg>`;
  }
  function serie(rows, f, fin) {
    let p = rows.map((r) => [r[0] === "open" ? null : Date.parse(r[0]), f(r)]).filter((x) => x[1] != null && isFinite(x[1])); if (!p.length) return null;
    const t0 = (p.find((x) => x[0]) || [Date.now()])[0] - 36e5; p = p.map((x) => [x[0] || t0, x[1]]); if (p.length === 1 || p[p.length - 1][0] < fin) p.push([fin, p[p.length - 1][1]]); return p;
  }
  function oddsView(g) {
    const kind = st.oKind, seg = `<div class="nf-seg" style="grid-template-columns:repeat(3,minmax(0,1fr))" role="group">${[["total", "Total"], ["sp", "Hándicap"], ["ml", "Ganador"]].map(([k, n]) => `<button data-ok="${k}" aria-pressed="${kind === k}">${n}</button>`).join("")}</div>`;
    const lados = kind === "total" ? [["o", "Más"], ["u", "Menos"]] : [["a", nm(g.away), g.away], ["h", nm(g.home), g.home]], side = lados.some((x) => x[0] === st.oSide) ? st.oSide : lados[0][0];
    const sideS = `<div class="nf-seg two" role="group" aria-label="Lado">${lados.map(([k, n, t]) => `<button data-os="${k}" aria-pressed="${k === side}">${t ? crest(t, "s") : ""}${e(n)}</button>`).join("")}</div>`;
    const H = D.hist || {}, HK = H["k:" + g.id] || [], k = HK.length && st.oBook === "k", rows = k ? HK : H[g.id] || [];
    const book = HK.length ? `<div class="nf-seg two" role="group" aria-label="Casa"><button data-ob="dk" aria-pressed="${!k}">DraftKings</button><button data-ob="k" aria-pressed="${!!k}">Kalshi</button></div>` : "";
    const lect = LECT.html({ lg: "cbb", filas: H[g.id] || [], home: nm(g.home), away: nm(g.away), crest: (z) => crest(z === "h" ? g.home : g.away, "s"), pT: g.model && g.model.pOver, pH: g.model && g.model.pCoverHome, pre: g.state === "pre" });
    if (!rows.length) return lect + seg + sideS + empty("Todavía no hay movimiento guardado para este partido.");
    const isPre = g.state === "pre", fin = isPre ? Date.now() : Math.max(...rows.filter((r) => r[0] !== "open").map((r) => Date.parse(r[0])), 0) || Date.now(), inv = (x) => (x ? 1 / x : null), h = side === "h";
    let main, odd = null, fmt = r1, tit, up;                                    // up: subir le conviene a quien apuesta este lado
    if (kind === "total") { main = serie(rows, (r) => r[1], fin); odd = serie(rows, k ? (r) => (r[2] == null ? null : inv(side === "o" ? r[2] : 1 - r[2])) : (r) => r[side === "o" ? 5 : 6], fin); tit = side === "o" ? "Más de" : "Menos de"; up = side === "u"; }
    else if (kind === "sp") { const i = k ? 3 : 2; main = serie(rows, (r) => (r[i] == null ? null : h ? r[i] : -r[i]), fin); if (!k) odd = serie(rows, (r) => r[h ? 7 : 8], fin); fmt = sg; tit = nm(h ? g.home : g.away); up = true; }
    else { main = serie(rows, k ? (r) => inv(r[h ? 4 : 5]) : (r) => r[h ? 3 : 4], fin); fmt = (v) => v.toFixed(2); tit = `${nm(h ? g.home : g.away)} gana`; up = true; }
    if (!main) return lect + seg + book + sideS + empty("Sin datos de esta línea.");
    const a = main[0][1], b = main[main.length - 1][1], df = b - a, easy = up ? df > 0 : df < 0, E = e(tit); let txt = "Sin movimiento desde que abrió.";
    if (df) txt = kind === "total" ? `La línea ${df < 0 ? "bajó" : "subió"}: el dinero entró al <b>${df < 0 ? "Menos" : "Más"}</b>, y este lado quedó más ${easy ? "fácil" : "difícil"}.` : kind === "sp" ? `<b>${E}</b> recibe ${df > 0 ? "más puntos: el dinero está entrando al rival" : "menos puntos: el dinero está entrando a este equipo"}.` : `La cuota de <b>${E}</b> ${df > 0 ? "subió: el dinero va al rival" : "bajó: el dinero entra a este equipo"}.`;
    let res = ""; if (g.done) { const M = g.sh - g.sa, tt = g.sh + g.sa, z = kind === "total" ? (side === "o" ? tt - b : b - tt) : kind === "sp" ? (h ? M : -M) + b : h ? M : -M; res = `<div class="nf-mv">Terminó ${g.sa}–${g.sh} ${z === 0 ? '<span class="nf-res push">Empate</span>' : z > 0 ? '<span class="nf-res ok">✓ Se dio</span>' : '<span class="nf-res ko">✕ No se dio</span>'}</div>`; }
    return lect + seg + book + sideS + `<section class="nf-card"><div class="nf-h">${crest(g.away, "s")}${crest(g.home, "s")}<b>${e(nm(g.away))} @ ${e(nm(g.home))}</b><small>${k ? "Kalshi" : "DraftKings"}</small></div>
      <div class="nf-mv"><span>${E}</span><span style="flex-grow:1"></span><span>Abrió <b>${fmt(a)}</b></span><span>→</span><span>${isPre ? "Ahora" : "Cierre"} <b class="${df ? (easy ? "up" : "dn") : ""}">${fmt(b)}</b></span></div>${chart(main, fmt, !df ? "#5B6472" : easy ? "#15803D" : "#B91C1C", isPre ? "ahora" : "cierre")}
      ${odd ? `<div class="nf-mv"><span>Cuota</span><span style="flex-grow:1"></span><b>${odd[0][1].toFixed(2)}</b><span>→</span><b>${odd[odd.length - 1][1].toFixed(2)}</b></div>` : ""}<div class="nf-note" style="text-align:left">${txt}</div>${res}</section>`;
  }

  // ---------------------------------------------------------------- pantalla
  function render() {
    const el = $("#cbbView"); if (!el || !D) return; const L = lista(), g = game(), nl = D.games.filter((x) => x.state === "in").length;
    $("#updatedCbb").textContent = `Básquet · ${D.games.length} partidos${nl ? ` · ${nl} en vivo` : ""}`;
    const nav = `<div class="nf-nav" role="group" aria-label="Secciones colegial"><button data-nt="live" aria-pressed="${st.tab === "live"}">${nl ? '<i class="nf-dot"></i>' : ""}En vivo</button><button data-nt="ia" aria-pressed="${st.tab === "ia"}">Análisis IA</button><button data-nt="odds" aria-pressed="${st.tab === "odds"}">Odds</button></div>`;
    const nBig = D.games.filter((x) => x.big).length;
    const fil = nBig && nBig < D.games.length ? `<div class="nf-seg two" role="group" aria-label="Partidos"><button data-big="1" aria-pressed="${st.big}">Destacados ${nBig}</button><button data-big="0" aria-pressed="${!st.big}">Todos ${D.games.length}</button></div>` : "";
    const tag = (x) => (x.state === "in" ? `${pausa(x) === "Medio tiempo" ? "Desc." : "Vivo"} ${x.sa}–${x.sh}` : x.state === "post" ? `${x.sa}–${x.sh}` : when(x.utc)), n2 = (a) => (T(a).rank ? `(${T(a).rank}) ` : "") + nm(a);
    const grp = (t, f) => { const a = L.filter(f); return a.length ? `<optgroup label="${t}">${a.map((x) => `<option value="${x.id}" data-t="${e(tag(x))}"${g && x.id === g.id ? " selected" : ""}>${e(n2(x.away))} @ ${e(n2(x.home))}${g && x.id === g.id ? "" : ` · ${e(tag(x))}`}</option>`).join("")}</optgroup>` : ""; };
    const extra = g && !L.includes(g) ? `<option value="${g.id}" selected>${e(n2(g.away))} @ ${e(n2(g.home))} · ${e(tag(g))}</option>` : "";
    const sel = g ? `<label class="sr" for="cbG">Partido</label><div class="nf-gsel"><select id="cbG">${extra}${grp("En vivo", (x) => x.state === "in")}${grp("Próximos", (x) => x.state === "pre")}${grp("Terminados", (x) => x.state === "post")}</select></div>` : "";
    const hm = (t) => (t ? new Date(t).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "—"), src = (n, t) => { const m = t ? (Date.now() - t) / 6e4 : null; return `<div class="src"><span><i class="${m == null ? "na" : m > 60 ? "lo" : m > 30 ? "md" : "ok"}"></i>${n}</span><b>${hm(t)}</b></div>`; };
    const tD = Math.max(Date.parse(D.updated) || 0, Date.parse(D.vivoUpdated) || 0) || null;
    const body = enCal() ? modo() + calView() : (st.tab === "ia" ? modo() : "") + (!g ? empty("<b>No hay partidos con línea por ahora.</b><br>Aparecen solos cuando DraftKings publica sus cuotas, casi siempre un día antes.") : st.tab === "ia" ? iaView(g) : st.tab === "live" ? liveView(g) : oddsView(g));
    el.innerHTML = `<div class="nf"><div class="srcs"><div class="srow">${src("Datos ESPN", tD)}${src("DraftKings", tD)}${src("Kalshi", Date.parse(D.kalshiUpdated) || null)}</div></div>${nav}${enCal() ? "" : fil + sel}${body}<p class="nf-note">Básquet colegial de hombres (EE. UU.). Son estimaciones, no garantías. Apuesta con responsabilidad.</p></div>`;
    const each = (q, f) => el.querySelectorAll(q).forEach((b) => b.addEventListener("click", () => { f(b.dataset); render(); }));
    each("[data-nt]", (d) => { st.tab = d.nt; const g = game(); if (d.nt === "live" && g && !st.manual && g.state !== "in") elige(); });
    const arr = () => setTimeout(() => window.scrollTo(0, 0));
    each("[data-gm]", (d) => { st.gm = d.gm; st.cGid = null; }); each("[data-cgid]", (d) => { st.cGid = d.cgid; st.cSec = "ia"; arr(); }); each("[data-cback]", () => { st.cGid = null; arr(); }); each("[data-csec]", (d) => { st.cSec = d.csec; });
    each("[data-rdd]", (d) => { st.cDay = +d.rdd; }); each("[data-rdm]", (d) => { const S = st.cS; let y = Math.floor(S.rdYm / 100), m = S.rdYm % 100 + +d.rdm; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.rdMes = y * 100 + m; });
    each("[data-big]", (d) => { st.big = d.big === "1"; if (!enCal() && !lista().includes(game())) elige(); }); each("[data-book]", (d) => { st.book = d.book; });
    each("[data-eq]", (d) => { const E = st.eq || (st.eq = {}); (E[game().id] = E[game().id] || {})[d.eq] = +d.x + +d.d; }); each("[data-eqr]", (d) => { delete ((st.eq || {})[game().id] || {})[d.eqr]; });
    each("[data-ok]", (d) => { st.oKind = d.ok; st.oSide = null; }); each("[data-os]", (d) => { st.oSide = d.os; }); each("[data-ob]", (d) => { st.oBook = d.ob; });
    const s = $("#cbG", el); if (s) s.addEventListener("change", () => { st.gid = s.value; st.manual = true; s.blur(); render(); tick(true); });
  }
  window.CBB = { start, stop: () => { on = false; }, logo: LOGO, _mezcla: mezcla, _por: por, _calc: calc, _gana: gana, _mas: mas, _mitad: porMitad };
})();
