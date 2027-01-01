/* Pick&Roll · NHL, independiente de NBA, NFL y Colegial.
 * Lee data/nhl.json (scripts/nhl/update_nhl.py) y, durante los partidos, la VPS o ESPN.
 * Pestañas: En vivo | Análisis IA (antes del partido) | Odds. Sin props.
 */
"use strict";
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const pc = (p) => Math.max(1, Math.min(99, Math.round(p * 100)));      // nada es 100% seguro
  const sg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + r1(Math.abs(v));
  const gol = (n) => `${n} gol${n === 1 ? "" : "es"}`;
  const VPS = "https://api.cubehero.us/cbb_vivo.json";                   // la NHL viaja dentro del archivo de Colegial
  const LOGO = '<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><path d="M27 8L18.5 25.5q-1 2.5-3.5 2.5H8" fill="none" stroke="#FF6A1A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 28.5v3c0 1.4 2.7 2.5 6 2.500s6-1.100 6-2.500v-3" fill="#FF6A1A"/><ellipse cx="26" cy="28.5" rx="6" ry="2.5" fill="#FFB38A"/></svg>';
  let D = null, loading = null, on = false, vivoT = 0, timers = false, cargado = 0;
  const st = { tab: "ia", gid: null, book: "dk", oKind: "total", oSide: null, oBook: "dk", manual: false };

  // ---------------------------------------------------------------- la fórmula (la misma cuenta de scripts/nhl/nhl_model.py)
  // Goles por tramo del partido (filas) según la ventaja de −3 a 3 (columnas), medido con 5 temporadas: al final quien pierde saca al portero
  const BK = [0, 1200, 2400, 3000, 3300, 3420, 3480, 3540, 3600];
  const F = [[0.917,0.964,1.002,0.93,0.945,0.898,0.978],[1.082,1.16,1.148,1.099,1.126,1.059,1.042],[1.037,1.109,1.003,0.927,0.944,0.931,0.897],[0.988,1.131,1.005,0.877,0.82,0.828,1.063],[1.192,1.223,0.994,0.831,0.818,1.862,1.52],[0.954,1.828,1.033,0.741,1.277,4.534,1.339],[0.955,1.793,1.673,0.689,4.563,5.705,1.175],[0.85,1.887,2.779,0.675,7.37,6.225,0.894]], OT = [-0.006,0.442];
  const N = 13, ix = (h, a) => h * N + a;
  function marcador(lh, la, h0 = 0, a0 = 0, t0 = 0, t1 = 3600) {
    let P = new Float64Array(N * N), t = t0; P[ix(Math.min(h0, N - 1), Math.min(a0, N - 1))] = 1;
    while (t < t1 - 1e-9) {
      const dt = Math.min(t < 3300 ? 60 : 20, t1 - t); let k = 0; while (t >= BK[k + 1]) k++; const f = F[k], Q = new Float64Array(N * N);
      for (let h = 0; h < N; h++) for (let a = 0; a < N; a++) {
        const p = P[ix(h, a)]; if (!p) continue; const i = Math.max(-3, Math.min(3, h - a)) + 3, x = p * lh * f[i] * dt / 3600, y = p * la * f[6 - i] * dt / 3600;
        Q[ix(h, a)] += p - x - y; Q[ix(Math.min(h + 1, N - 1), a)] += x; Q[ix(h, Math.min(a + 1, N - 1))] += y;
      }
      P = Q; t += dt;
    }
    return P;
  }
  const ganaOT = (lh, la) => Math.max(0.2, Math.min(0.8, 0.5 + OT[0] + OT[1] * (lh - la) / (lh + la)));
  function final(lh, la, h0, a0, t0) {                             // { q: [[local, visita, probabilidad]], e: que haya prórroga }
    const P = marcador(lh, la, h0, a0, t0), w = ganaOT(lh, la), q = []; let em = 0;
    for (let h = 0; h < N; h++) for (let a = 0; a < N; a++) { const p = P[ix(h, a)]; if (!p) continue; if (h !== a) q.push([h, a, p]); else { em += p; q.push([h + 1, a, p * w], [h, a + 1, p * (1 - w)]); } }
    return { q, e: em };
  }
  const suma_ = (v, f) => v.q.reduce((s, x) => s + (f(x[0], x[1]) ? x[2] : 0), 0);
  const gana = (v) => suma_(v, (h, a) => h > a);
  const mas = (v, x) => { const k = suma_(v, (h, a) => h + a === x); return k < 1 ? suma_(v, (h, a) => h + a > x) / (1 - k) : 0.5; };
  const por = (v, x) => suma_(v, (h, a) => h - a > x);
  const medias = (v) => v.q.reduce((s, x) => [s[0] + x[2] * (x[0] + x[1]), s[1] + x[2] * (x[0] - x[1])], [0, 0]);
  const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - d : d; };
  const inv = (p) => { p = Math.max(0.02, Math.min(0.98, p)); let a = -3, b = 3; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (Phi(m) < p) a = m; else b = m; } return (a + b) / 2; };
  // Marcador esperado en enteros que coincide con el ganador, el hándicap y el total que se marcan
  const marc = (T, M, pH, xS, pS, xT, pT, sa = 0, sh = 0) => PNCore.nbaLive.esperado({ T, M, sa, sh, hw: pH >= 0.5, xS, s: pS >= 0.5, xT, o: pT >= 0.5 });
  const memo = new Map();
  const antes = (m) => { const k = m.lh + "|" + m.la; if (!memo.has(k)) memo.set(k, final(m.lh, m.la)); return memo.get(k); };

  // ---------------------------------------------------------------- datos
  async function j(url, ms = 9000) { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); try { const r = await fetch(url, { cache: "no-store", signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (x) { return null; } finally { clearTimeout(tm); } }
  const LK = ["state", "done", "sh", "sa", "period", "clock", "tname", "detail", "lq"];
  const mins = (g) => (Date.parse(g.utc) - Date.now()) / 6e4;
  const reloj = (c) => { const t = String(c == null ? "" : c).trim(); if (!t) return null; if (t.includes(":")) { const [a, b] = t.split(":"); return (parseFloat(a) || 0) * 60 + (parseFloat(b) || 0); } return parseFloat(t) || 0; };
  // El reloj de ESPN puede contar hacia arriba o hacia abajo: se decide comparando dos lecturas del mismo periodo (sb: + sube, − baja)
  const largo = (p) => (p > 3 ? 300 : 1200);
  const quedan = (g) => { const L = largo(g.period), c = Math.min(L, reloj(g.clock) ?? L); return (g.sb || 0) > 0 ? L - c : c; };
  const descansa = (g) => g.state === "in" && /END_PERIOD|INTERMISSION|HALFTIME/i.test(g.tname || "");
  const avance = (x) => (x.state === "post" ? 1e6 : x.state === "in" ? (x.period || 1) * 2000 + (descansa(x) ? 1300 : largo(x.period) - quedan(x)) : 0);
  // Nunca retrocede: solo se acepta un dato que va igual o más adelante en el partido
  function pon(g, v, t) {
    if (v.sb) g.sb = v.sb;
    const c0 = reloj(g.clock), c1 = reloj(v.clock);
    if (!v.sb && g.state === "in" && v.state === "in" && g.period === v.period && c0 != null && c1 != null) { const d = c1 - c0; if (Math.abs(d) >= 2 && Math.abs(d) <= 240) g.sb = Math.max(-3, Math.min(3, (g.sb || 0) + (d > 0 ? 1 : -1))); }
    if (avance(Object.assign({}, v, { sb: g.sb })) < avance(g) && Date.now() - (g.vT || 0) < 12e4) return;
    for (const k of LK) if (v[k] != null) g[k] = v[k]; g.vT = t || Date.now();
  }
  const relojTxt = (g) => minSeg(quedan(g));
  function pinta() { const g = on && D && !document.hidden && st.tab === "live" && game(); if (g) { ponTxt("nhCk", relojTxt(g)); ponTxt("nhAct", rp().txt()); } }
  async function load() {
    let n = null;
    for (let i = 0; i < 3 && !n; i++) { n = await j("data/nhl.json?h=" + Math.floor(Date.now() / 12e4) + (i ? "&r=" + i : "")); if (!n) await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); }
    if (!n && !D && window.caches) { try { const c = await caches.match("data/nhl.json"); if (c) n = await c.json(); } catch (x) { /* sin copia */ } }
    if (!n) return !!D;
    const old = new Map((D ? D.games : []).map((g) => [g.id, g]));
    for (const g of n.games) { const o = old.get(g.id); if (!o) continue; g.sb = o.sb; if (avance(o) > avance(g) || (o.state === "in" && avance(o) === avance(g))) for (const k of LK.concat("vT", "dT")) g[k] = o[k]; for (const k of ["kalshiLive", "ppl"]) if (o[k]) g[k] = o[k]; if (o.box && !g.box) g.box = o.box; }
    if (D && D.half) n.half = Object.assign({}, n.half, D.half);
    D = n; cargado = Date.now(); return true;
  }
  async function vivo() {
    const X = await j(VPS + "?_=" + Date.now()), V = X && X.nhl; if (!V || !V.games) return false;
    if (Date.now() - Date.parse(V.updated) > 12e5) return false;                 // la VPS se quedó atrás: se usa ESPN
    vivoT = Date.now();
    for (const g of D.games) { const v = V.games[g.id]; if (!v) continue;
      if (v.state === "pre" && g.state === "pre") { for (const k of ["lines", "kalshi", "gk"]) if (v[k]) g[k] = v[k]; }
      if (v.state && v.state !== "pre") { if (!(Date.now() - (g.dT || 0) < 15e3)) pon(g, v, Date.parse(v.t)); else if (v.sb) g.sb = v.sb; }      // el directo de ESPN es más nuevo que la VPS
      if (v.kalshiLive) g.kalshiLive = v.kalshiLive; if (v.box) g.box = v.box; g.ppl = v.ppl || null; g.pplT = Date.parse(v.t); }
    D.half = Object.assign(D.half || {}, V.half || {});
    if (Date.parse(V.kalshiUpdated) > (Date.parse(D.kalshiUpdated) || 0)) D.kalshiUpdated = V.kalshiUpdated;
    D.vivoUpdated = V.updated; return true;
  }
  // Directo de ESPN, solo el partido elegido: cada 2 s mientras ves En vivo
  async function espn(g) { const x = await espnEvento("hockey/nhl", g.id); if (!x) return false; pon(g, x, Date.now()); g.dT = Date.now(); return true; }
  let R = null;
  const rp = () => R || (R = rapido({
    juego: () => { const g = on && D && st.tab === "live" ? game() : null; return g && (g.state === "in" || (g.state === "pre" && mins(g) < 0 && mins(g) > -240)) ? g : null; },
    async pide(g) { const foto = () => JSON.stringify([LK.map((k) => g[k]), !!g.dT]), a = foto(), ok = await espn(g); if (ok && foto() !== a) pantalla(); return ok; }
  }));
  const pantalla = () => { if (on && !escribiendo()) { const y = window.scrollY; render(); window.scrollTo(0, y); } };
  async function tick(force) {
    if (!on || !D) return;
    if (document.hidden && (!D.games.some((g) => g.state === "in") || Date.now() - vivoT < 55000)) return;
    const act = D.games.some((g) => g.state === "in" || (g.state === "pre" && mins(g) < 20));
    if (!force && !act && Date.now() - vivoT < 24e4) return;
    const ok = await vivo(), g = game();
    if (g && (g.state === "in" || (g.state === "pre" && mins(g) < 0)) && (!ok || Date.now() - (g.vT || 0) > 6e4)) await espn(g);
    pantalla();
  }
  let rec = null; const fresco = () => (rec || (rec = recargador({ on: () => on && !!D, t: () => cargado, carga: async () => { await load(); await vivo(); }, pinta: () => { const y = window.scrollY; render(); window.scrollTo(0, y); } })))();
  async function start() {
    on = true;
    if (D) { render(); tick(true); fresco(); return; }
    if (loading) return loading;
    $("#nhlView").innerHTML = '<div class="loading">Cargando NHL…</div>';
    loading = (async () => {
      if (!(await load())) { loading = null; $("#nhlView").innerHTML = '<div class="err"><b>Todavía no hay datos de la NHL.</b><br>Se generan solos en unos minutos; vuelve a intentar.<br><button class="addbtn" id="nhRetry" style="margin-top:12px">Reintentar</button></div>'; $("#nhRetry").onclick = start; return; }
      await vivo();
      if (D.games.some((x) => x.state === "in")) st.tab = "live";
      elige(); if (on) render(); tick(true); rp().pulso();
      if (!timers) {
        timers = true; setInterval(tick, 2e4); setInterval(() => rp().pulso(), 2e3); setInterval(pinta, 1e3);
        fresco(); const wake = () => { if (on && document.visibilityState === "visible") { tick(true); rp().ya(); fresco(); } };
        document.addEventListener("visibilitychange", wake); window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
      }
    })();
    return loading;
  }

  // ---------------------------------------------------------------- piezas
  const enCal = () => st.tab === "ia" && st.gm === "cal";
  const T = (a) => (enCal() && ((dia[st.cDay] || {}).teams || {})[a]) || D.teams[a] || {};
  const nm = (a) => T(a).short || a || "—";
  const crest = (a, cls = "") => `<img class="nf-crest ${cls}" src="${e(T(a).logo || `https://a.espncdn.com/i/teamlogos/nhl/500/${String(a).toLowerCase()}.png`)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const sum = '<span class="nf-crest" style="display:grid;place-items:center;background:#E9ECF1;border-radius:50%;font-weight:700;color:var(--txt2)" aria-hidden="true">Σ</span>';
  const when = (u) => { const d = new Date(u); return isNaN(d) ? "" : d.toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(".", ""); };
  const game = () => D.games.find((g) => g.id === st.gid) || D.games[0];
  function elige() { const L = D.games, g = (st.tab === "live" && L.find((x) => x.state === "in")) || L.find((x) => x.state === "pre") || L.find((x) => x.state === "in") || L[L.length - 1]; st.gid = g ? g.id : null; }
  const chip = (r) => (r ? `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : r === "ko" ? "✕ Falló" : "Empate"}</span>` : "");
  const pct = (p) => `<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${pc(p)}%</b><i><s style="width:${pc(p)}%"></s></i></div>`;
  const row = (ic, k, v, sub, p, res) => `<div class="nf-row">${ic}<div class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${res || ""}${pct(p)}</div>`;
  const empty = (t) => `<div class="nf-empty">${t}</div>`;
  function pausa(g) {
    if (!descansa(g)) return null;
    if (g.period === 1) return "1er descanso"; if (g.period === 2) return "2º descanso";
    return g.sh === g.sa ? "Empate · viene el tiempo extra" : "Fin del partido";
  }
  function ahora(g) {
    const m = g.model; if (!m) return null; const ps = descansa(g), sh = g.sh || 0, sa = g.sa || 0;
    if (g.period > 3 || (g.period === 3 && ps)) { const w = ganaOT(m.lh, m.la), v = { q: sh === sa ? [[sh + 1, sa, w], [sh, sa + 1, 1 - w]] : [[sh, sa, 1]], e: sh === sa ? 1 : 0, ot: true, rem: 0 }; [v.T, v.M] = medias(v); return v; }
    const rem = (3 - Math.max(1, g.period)) * 1200 + (ps ? 0 : quedan(g)), v = final(m.lh, m.la, sh, sa, 3600 - rem); [v.T, v.M] = medias(v); v.rem = rem; return v;
  }
  // Líneas principales de Kalshi (las más parejas)
  function kMain(g, K) {
    K = K || {}; const o = { spAll: [], totAll: [] }; if (K.win && K.win[g.home] != null) o.winH = K.win[g.home];
    o.spAll = (K.spread || []).map((r) => (r[0] === g.home ? { x: r[1], p: r[2], v: r[3] } : { x: -r[1], p: 1 - r[2], v: r[3] })); o.totAll = (K.total || []).map((r) => ({ L: r[0], p: r[1], v: r[2] }));
    const near = (z) => { const q = z.filter((r) => r.v == null || r.v >= 50), a = q.length ? q : z; return a.reduce((x, y) => (Math.abs(y.p - 0.5) < Math.abs(x.p - 0.5) ? y : x)); }; if (o.spAll.length) o.sp = near(o.spAll); if (o.totAll.length) o.tot = near(o.totAll); return o;
  }
  // En juego manda Kalshi (70%) y lo nuestro pesa 30%, igual que en las otras ligas
  const mz = (a, b) => 0.3 * a + 0.7 * b, W3 = (v) => Math.sqrt(Math.max(0, v.rem) / 3600);
  const sirve = (r) => r && Math.abs(r.p - 0.5) < 0.3 && (r.v == null || r.v >= 50);
  function mezcla(g, c, KM) {
    const v = Object.assign({}, c), si = c.rem > 5;
    if (si && sirve(KM.tot)) v.T = Math.max(g.sh + g.sa, mz(c.T, KM.tot.L + inv(KM.tot.p) * 2.35 * W3(c)));
    if (si && sirve(KM.sp)) v.M = mz(c.M, KM.sp.x + inv(KM.sp.p) * 2.6 * W3(c));
    v.pH = KM.winH != null ? mz(gana(c), KM.winH) : gana(c); return v;
  }
  const kDe = (L, k, x) => (L || []).find((r) => r[k] === x);
  const masV = (v, KM, x) => { const r = kDe(KM.totAll, "L", x); return r ? mz(mas(v, x), r.p) : mas(v, x); };
  const porV = (v, KM, x, pH) => { const r = kDe(KM.spAll, "x", x), p = r ? mz(por(v, x), r.p) : por(v, x); return pH == null ? p : x > 0 ? Math.min(p, pH) : x < 0 ? Math.max(p, pH) : p; };      // pasar por más de 1 nunca es más fácil que ganar
  const cuo = (p) => { const o = p > 0 ? 1 / p : 0; return o > 1 && o < 100 ? `<span class="nf-cuo"><small>Cuota</small><b>${o.toFixed(2)}</b></span>` : ""; };
  // ★ Valor: cuota de 1.7 a 3 donde la IA da al menos 4 puntos más que la casa, siempre del mismo lado que el análisis
  function valor(g, pH, pS, pT, KM, L, titulo) {
    const G = g.lines || {}, lS = KM.sp ? KM.sp.x : G.spreadHome != null ? -G.spreadHome : null, lT = KM.tot ? KM.tot.L : G.total;
    const mismo = (tm, tipo) => (tipo === "g" ? (pH >= 0.5) === (tm === g.home) : tipo === "h" ? lS == null || (pS(lS) >= 0.5) === (tm === g.home) : lT == null || (pT(lT) >= 0.5) === (tm === "o"));
    let b = null; const add = (tm, tipo, txt, p, kp, bk, vol) => { const o = 1 / kp; if (!mismo(tm, tipo) || (vol != null && vol < 1000) || !(o >= 1.7 && o <= 3) || p - kp < 0.04 || p - kp > 0.12) return; if (!b || p - kp > b.ev) b = { tm: tipo === "t" ? null : tm, txt, p, kp, bk, o, ev: p - kp }; };
    if (KM.winH != null) { add(g.home, "g", `${nm(g.home)} gana`, pH, KM.winH, "Kalshi"); add(g.away, "g", `${nm(g.away)} gana`, 1 - pH, 1 - KM.winH, "Kalshi"); }
    KM.spAll.forEach((r) => { const q = pS(r.x); add(g.home, "h", `${nm(g.home)} ${sg(-r.x)}`, q, r.p, "Kalshi", r.v); add(g.away, "h", `${nm(g.away)} ${sg(r.x)}`, 1 - q, 1 - r.p, "Kalshi", r.v); });
    KM.totAll.forEach((r) => { const q = pT(r.L); add("o", "t", `Más de ${r1(r.L)}`, q, r.p, "Kalshi", r.v); add("u", "t", `Menos de ${r1(r.L)}`, 1 - q, 1 - r.p, "Kalshi", r.v); });
    if (L) {
      if (L.mlHome) add(g.home, "g", `${nm(g.home)} gana`, pH, 1 / L.mlHome, "DK"); if (L.mlAway) add(g.away, "g", `${nm(g.away)} gana`, 1 - pH, 1 / L.mlAway, "DK");
      if (L.spreadHome != null) { const q = pS(-L.spreadHome); if (L.spreadHomeOdds) add(g.home, "h", `${nm(g.home)} ${sg(L.spreadHome)}`, q, 1 / L.spreadHomeOdds, "DK"); if (L.spreadAwayOdds) add(g.away, "h", `${nm(g.away)} ${sg(-L.spreadHome)}`, 1 - q, 1 / L.spreadAwayOdds, "DK"); }
      if (L.total != null) { const q = pT(L.total); if (L.over) add("o", "t", `Más de ${r1(L.total)}`, q, 1 / L.over, "DK"); if (L.under) add("u", "t", `Menos de ${r1(L.total)}`, 1 - q, 1 / L.under, "DK"); }
    }
    return b ? `<section class="nf-val">${b.tm ? crest(b.tm) : sum}<div style="flex-grow:1"><div class="t">★ ${titulo} · CUOTA 1.7+</div><b class="v">${e(b.txt)}</b></div><div class="o"><b>${b.o.toFixed(2)}</b><div>IA ${pc(b.p)}% · ${b.bk} ${pc(b.kp)}%</div></div></section>` : "";
  }
  const rMar = (g, x, home) => { if (!g.done) return ""; const d = g.sh - g.sa - x; return chip(d === 0 ? "push" : d > 0 === home ? "ok" : "ko"); };
  const rTot = (g, L, ov) => (!g.done ? "" : chip(g.sh + g.sa === L ? "push" : g.sh + g.sa > L === ov ? "ok" : "ko"));
  const filaG = (g, pH, sub, tit = "Ganador", q) => { const h = pH >= 0.5; return row(crest(h ? g.home : g.away), tit, `${e(nm(h ? g.home : g.away))} gana`, sub ? sub(h) : "", h ? pH : 1 - pH, rMar(g, 0, h) || (q ? cuo(q(h)) : "")); };
  const filaH = (g, q, x, tit, sub, k) => { const h = q >= 0.5; return row(crest(h ? g.home : g.away), tit, `${e(nm(h ? g.home : g.away))} ${sg(h ? -x : x)}`, sub ? sub(h) : "", h ? q : 1 - q, rMar(g, x, h) || (k ? cuo(k(h)) : "")); };
  const filaT = (g, q, L, tit, sub, k) => { const o = q >= 0.5; return row(sum, tit, `${o ? "Más" : "Menos"} de ${r1(L)}`, sub ? sub(o) : "", o ? q : 1 - q, rTot(g, L, o) || (k ? cuo(k(o)) : "")); };
  const cta = (o, x) => (o ? `cuota <b>${(+o).toFixed(2)}</b>${x ? " · " + x : ""}` : ""), cK = (p) => `cuota <b>${Math.max(1.01, 1 / Math.max(.01, p)).toFixed(2)}</b> · Kalshi ${pc(p)}%`;
  // Reparte goles enteros según lo que se espera en cada periodo
  function reparte(n, w) { const s = w.reduce((a, b) => a + b, 0) || 1, x = w.map((v) => v / s * n), r = x.map(Math.floor); let f = n - r.reduce((a, b) => a + b, 0); x.map((v, i) => [v - r[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (f-- > 0) r[i]++; }); return r; }

  // ---------------------------------------------------------------- Análisis IA
  const real3 = (g, i) => { const q = g.lq || {}; return q.h && q.a && q.h.length > i && q.a.length > i && (g.done || g.period > i + 1 || (g.period === i + 1 && descansa(g))) ? [q.a[i], q.h[i]] : null; };
  function periodos(g, m, mc) {
    if (!m.per) return ""; const A = reparte(mc.a, m.per.map((x) => x.g[1])), H = reparte(mc.h, m.per.map((x) => x.g[0])), R3 = [0, 1, 2].map((i) => real3(g, i));
    // Tiempo extra: el gol de la victoria no es de ningún periodo
    const cel = (v, r, w) => `<span class="${r == null ? "p" : "r"}${w ? " w" : ""}">${r == null ? v : r}${r != null ? `<small>IA ${v}</small>` : ""}</span>`, hw = g.done ? g.sh > g.sa : mc.h > mc.a, fin = g.done;
    const fila = (t, X, k, V, rf, w) => `<b>${crest(t)}</b>${X.map((v, i) => cel(v, R3[i] ? R3[i][k] : null)).join("")}${cel(V, rf, w)}`;
    const pie = (i) => { const w = m.per[i].w, d = H[i] - A[i], k = d > 0 ? 0 : d < 0 ? 2 : 1, r = R3[i], ok = r && Math.sign(r[1] - r[0]) === Math.sign(d); return `<span>${k === 1 ? "Empate" : `${e(T(k ? g.away : g.home).ab || "")} gana`}<b class="${r ? (ok ? "up" : "dn") : ""}">${pc(w[k])}%${r ? (ok ? " ✓" : " ✕") : ""}</b></span>`; };
    const h = m.pWinHome >= 0.5;
    return `<section class="nf-card"><div class="nf-h"><b>Por periodos</b></div><div class="mtq nhq" style="grid-template-columns:30px repeat(4,minmax(0,1fr))"><i></i>${["P1", "P2", "P3"].map((x, i) => `<small class="${R3[i] ? "" : "pp"}">${x}</small>`).join("")}<small class="${fin ? "" : "pp"}">Final</small>${fila(g.away, A, 0, mc.a, fin ? g.sa : null, !hw)}${fila(g.home, H, 1, mc.h, fin ? g.sh : null, hw)}</div>
      <div class="nhp"><i></i>${[0, 1, 2].map(pie).join("")}<span>${e(T(h ? g.home : g.away).ab || "")} gana<b class="${fin ? ((g.sh > g.sa) === h ? "up" : "dn") : ""}">${pc(h ? m.pWinHome : 1 - m.pWinHome)}%${fin ? ((g.sh > g.sa) === h ? " ✓" : " ✕") : ""}</b></span></div></section>`;
  }
  function porteros(g) {
    const k = g.gk || {}; if (!k.a && !k.h) return ""; const conf = [k.a, k.h].every((x) => x && /confirm/i.test(x[1]));
    const una = (t, x) => { const sv = parseFloat(T(t).sv); return `<div>${crest(t, "s")}<b>${x ? e(x[0]) : "Por confirmar"}</b>${sv ? `<em>${(sv * 100).toFixed(1)}%</em><small>tiros parados por su equipo</small>` : ""}</div>`; };
    return `<section class="nf-card"><div class="nf-h"><b>Porteros</b><small>${conf ? "confirmados" : g.state === "pre" ? "probables" : ""}</small></div><div class="nhgk">${una(g.away, k.a)}${una(g.home, k.h)}</div></section>`;
  }
  function esperadoPre(g, k, KM) {
    const m = g.model, v = antes(m), xS = k && KM.sp ? KM.sp.x : m.spreadHome != null ? -m.spreadHome : null, xT = k && KM.tot ? KM.tot.L : m.total;
    return marc(m.exp, m.margin, m.pWinHome, xS, xS == null ? 0 : por(v, xS), xT, xT == null ? 0 : mas(v, xT));
  }
  function iaView(g) {
    const m = g.model, L = g.lines || {}, fin = g.done, KM = kMain(g, g.kalshi), hasK = KM.winH != null || KM.sp || KM.tot, k = hasK && st.book === "k", v = antes(m), mc = esperadoPre(g, k, KM);
    const score = fin ? `<b>${g.sa} – ${g.sh}</b><span>final · esperábamos ${mc.a}–${mc.h}</span>` : `<b>${mc.a} – ${mc.h}</b><span>marcador esperado</span>`;
    const team = (a, l) => `<div class="nf-team">${crest(a, "l")}<b>${e(nm(a))}</b><span>${e(T(a).rec || "")} · ${l}</span></div>`;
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
    const ext = `<div class="nhx"><span>${fin ? "¿Se iba a tiempo extra?" : "¿Se va a tiempo extra?"}</span><b>${pc(m.ot)}%</b>${fin ? `<em>${g.period > 3 ? "sí hubo" : "no hubo"}</em>` : ""}</div>`;
    return `<section class="nf-card"><div class="nf-match">${team(g.away, "visita")}<div class="nf-score">${score}</div>${team(g.home, g.neutral ? "sede neutral" : "local")}</div>${seg}${rows}${ext}</section>${g.state === "pre" ? valor(g, pH, (x) => por(v, x), (x) => mas(v, x), KM, L, "VALOR") : ""}${porteros(g)}${periodos(g, m, mc)}
      <div class="nf-frozen">🔒 ${g.state === "pre" ? "Antes del partido · se congela al iniciar y al final se marca ✓ / ✕" : `Análisis de antes del partido: se congeló al iniciar${fin ? " · ✓ / ✕ ya calificados" : " · se califica al terminar"}.`}</div>${g.state !== "pre" && !enCal() ? descansos(g) : ""}`;
  }

  // ---- Partidos anteriores por día (data/registro/nhl_dias/), con el mismo calendario de las otras ligas
  const dia = {}, pide = {}; let ind = null;
  async function trae(k) {
    if (Date.now() - (pide[k] || 0) < 3e5) return; pide[k] = Date.now();
    const x = await j(`data/registro/nhl_dias/${k}.json?h=${Math.floor(Date.now() / 3e5)}`);
    if (x) { if (k === "indice") ind = x; else dia[k] = x; } else { pide[k] = Date.now() - 27e4; if (k === "indice") ind = ind || {}; }
    if (enCal() && on) render();
  }
  const modo = () => `<div class="bmode gmode" role="group" aria-label="Ver">${[["hoy", "Próximos"], ["cal", '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendario']].map(([k, l]) => `<button data-gm="${k}" aria-pressed="${(st.gm || "hoy") === k}">${l}</button>`).join("")}</div>`;
  const suma = (r) => { r = r.filter(([x]) => x); return [r.filter(([x, p]) => x > 0 === p >= 0.5).length, r.length]; };
  const cuenta = (g) => { const m = g.model, M = g.sh - g.sa, r = [[M, m.pWinHome]]; if (m.pCoverHome != null) r.push([M + m.spreadHome, m.pCoverHome]); if (m.pOver != null) r.push([g.sh + g.sa - m.total, m.pOver]); return suma(r); };
  const mitad = (g) => g.half || (D.half || {})[g.id] || {};
  const cuentaD = (g) => { const H = mitad(g), hm = (t) => t === g.home, M = g.sh - g.sa, r = ["1", "2"].filter((k) => H[k]).flatMap((k) => { const h = H[k]; return [[M, hm(h.win[0]) ? 1 : 0], [(hm(h.sp[0]) ? M : -M) + h.sp[1], 1], [(h.tot[1] === "o" ? 1 : -1) * (g.sh + g.sa - h.tot[0]), 1]]; }); if (!r.length) return null; const c = suma(r), E = ["1", "2"].filter((k) => H[k]).flatMap((k) => sumaE(eqMT(g, H[k], [g.sa, g.sh]))); return [c[0] + E.filter(Boolean).length, c[1] + E.length]; };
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
    const dias = Object.keys(ind).map(Number).sort(); if (!dias.length) return empty("<b>Todavía no hay partidos guardados.</b><br>Cada partido se guarda solo al terminar, con su análisis de antes y el de los descansos.");
    if (!dias.includes(st.cDay)) { st.cDay = dias[dias.length - 1]; st.cGid = null; } const hoyD = st.cDay; trae(hoyD);
    const DD = dia[hoyD], larga = (k) => { const x = rdFmt(k, "long"); return x.charAt(0).toUpperCase() + x.slice(1); }, cls = (a) => (a && a[1] ? (a[0] / a[1] >= 0.5 ? "up" : "dn") : "");
    const g = DD && st.cGid && DD.games[st.cGid];
    if (g) {
      const cu = cuotasPasado(g, nm, (t) => crest(t, "s")), op = [["ia", "Análisis IA", cuenta(g)], ["cu", "Cuotas", cu.n], ["mt", "Descansos", cuentaD(g)]], sel = op.some((o) => o[0] === st.cSec) ? st.cSec : "ia";
      return `<button class="pback" data-cback="1">‹ Volver a ${e(larga(hoyD))}</button>${pasadoHTML({ utc: g.utc, extra: (g.period || 3) > 3, away: [crest(g.away, "l"), e(nm(g.away))], home: [crest(g.home, "l"), e(nm(g.home))], sa: g.sa, sh: g.sh, secs: op, sel })}${sel === "ia" ? iaView(g) : sel === "cu" ? cu.html : descansos(g) || empty("De este partido no quedó guardado el análisis de los descansos.")}`;
    }
    const rows = dias.flatMap((k) => Array.from({ length: ind[k][1] }, (_, i) => ({ day: k, ok: i < ind[k][0] }))), S = st.cS || (st.cS = {});
    let html = `<section class="nf-card">${rdCal(rows, dias.slice().reverse(), hoyD, S)}<div class="nf-note">% de ganador, hándicap y total acertados</div></section>`;
    if (!DD) return html + empty("Cargando los partidos de ese día…");
    const L = Object.values(DD.games).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), tot = L.reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1]]; }, [0, 0]);
    return html + `<div class="pdh"><b>${e(larga(hoyD))}</b><span>${L.length} partido${L.length > 1 ? "s" : ""} · IA <b class="${cls(tot)}">${tot[0]} de ${tot[1]}</b></span></div>
      <div class="plist2">${L.map((x) => { const c = cuenta(x); return `<button class="pgm" data-cgid="${x.id}"><div class="pgt">${[[x.away, x.sa, x.sa > x.sh], [x.home, x.sh, x.sh > x.sa]].map(([a, p, w]) => `<div>${crest(a, "s")}<b>${e(nm(a))}</b><em class="${w ? "w" : ""}">${p}</em></div>`).join("")}</div><div class="pgs"><b class="${cls(c)}">${c[0]}/${c[1]}</b><small>aciertos IA</small></div><i aria-hidden="true">›</i></button>`; }).join("")}</div>`;
  }

  // ---------------------------------------------------------------- Descansos
  function descansos(g) {
    const H = mitad(g), hay = ["1", "2"].filter((k) => H[k]); if (!hay.length) return "";
    const k = hay.includes(st.des) ? st.des : hay[hay.length - 1];
    const seg = hay.length > 1 ? `<div class="nf-seg two" role="group" aria-label="Descanso">${hay.map((x) => `<button data-des="${x}" aria-pressed="${x === k}">${x === "1" ? "1er descanso" : "2º descanso"}</button>`).join("")}</div>` : "";
    return seg + tablero(g, H[k], +k);
  }
  const esperado = (g, h) => { const hm = (t) => t === g.home, hs = hm(h.sp[0]); return PNCore.nbaLive.esperado({ T: h.T, M: h.M, sa: h.a, sh: h.h, hw: hm(h.win[0]), xS: hs ? -h.sp[1] : h.sp[1], s: hs, xT: h.tot[0], o: h.tot[1] === "o" }); };
  // Goles por equipo: los que lleva + los que esperamos (Poisson). Medido con 1,500 partidos en los dos descansos: dice 75% y acierta 75-76%; dice 86% y acierta 84-86%
  function eqMT(g, h, res) {
    const mc = esperado(g, h), E = [(h.T - h.M) / 2, (h.T + h.M) / 2], ya = [h.a, h.h], s = (t) => ({ ic: crest(t), nm: e(nm(t)) });
    const mas = (l, x) => { const i = l ? 1 : 0, m = Math.max(0.02, E[i] - ya[i]); let p = Math.exp(-m), ac = 0; for (let k = 0; k <= Math.floor(x) - ya[i]; k++) { ac += p; p *= m / (k + 1); } return 1 - ac; };
    const pT = (h.kp || [])[2], po = (m, x) => { let p = Math.exp(-m), ac = 0; for (let k = 0; k <= Math.floor(x); k++) { ac += p; p *= m / (k + 1); } return 1 - ac; }; let km = null;
    if (pT > 0) {                                       // goles que faltan según el total de Kalshi, repartidos entre los dos como en nuestro análisis
      const R = E.map((m, i) => Math.max(0.02, m - ya[i])), q = h.tot[1] === "o" ? pT : 1 - pT, f = h.tot[0] - h.a - h.h; let lo = 0.02, hi = 12; for (let n = 0; n < 40; n++) { const m = (lo + hi) / 2; if (po(m, f) < q) lo = m; else hi = m; }
      km = (l, x) => { const i = l ? 1 : 0; return po(lo * R[i] / (R[0] + R[1]), x - ya[i]); };
    }
    return totEquipo({ a: s(g.away), h: s(g.home), km, ya, fin: [mc.a, mc.h], b: E, Ks: lineasEq(h.eq, [g.away, g.home]), mas, res });
  }
  function tablero(g, h, per) {
    const fin = !!g.done, M = g.sh - g.sa, T0 = g.sh + g.sa, r = (d) => (!fin ? null : d === 0 ? "push" : d > 0 ? "ok" : "ko"), nw = (x) => `<span class="nw">${x}</span>`, hm = (t) => t === g.home, lado = (t) => (hm(t) ? M : -M);
    const ov = h.tot[1] === "o", hw = hm(h.win[0]);
    const mc = esperado(g, h), P = (g.model && g.model.per) || [{ g: [1, 1] }, { g: [1, 1] }, { g: [1, 1] }];
    const q = g.lq || {}, ya = (s, i) => ((q[s] || [])[i] != null && (i < per || fin || g.period > i + 1) ? q[s][i] : null), rA = reparte(mc.a - h.a, P.slice(per).map((z) => z.g[1])), rH = reparte(mc.h - h.h, P.slice(per).map((z) => z.g[0]));
    const C = [0, 1, 2].map((i) => [`P${i + 1}`, i < per ? [ya("a", i) ?? "–"] : [ya("a", i), rA[i - per]], i < per ? [ya("h", i) ?? "–"] : [ya("h", i), rH[i - per]]]); C.push(["Final", [fin ? g.sa : null, mc.a], [fin ? g.sh : null, mc.h]]);
    const L = g.lines || {}, A = kMain(g, g.kalshi), t0 = A.tot ? A.tot.L : L.total, x0 = A.sp ? A.sp.x : L.spreadHome != null ? -L.spreadHome : null, xv = hm(h.sp[0]) ? -h.sp[1] : h.sp[1], v = h.val;
    return mtCard({ tit: `Análisis IA · ${per === 1 ? "1er" : "2º"} descanso`, uni: "goles", tab: "Periodos", a: { ic: crest(g.away), nm: e(nm(g.away)) }, h: { ic: crest(g.home), nm: e(nm(g.home)) }, as: h.a, hs: h.h, fin: fin ? [g.sa, g.sh] : null, fijo: h.fijo, win: (fin ? M > 0 : hw) ? "h" : "a", C,
      P: [{ k: "GANADOR", v: e(nm(h.win[0])), p: h.win[1], kp: (h.kp || [])[0], r: r(lado(h.win[0])) }, { k: "HÁNDICAP", v: `${e(nm(h.sp[0]))} ${nw(sg(h.sp[1]))}`, p: h.sp[2], kp: (h.kp || [])[1], an: x0 == null || x0 === xv ? "" : sg(hm(h.sp[0]) ? -x0 : x0), r: r(lado(h.sp[0]) + h.sp[1]) }, { k: "TOTAL", v: `${ov ? "Más" : "Menos"} de ${nw(r1(h.tot[0]))}`, p: h.tot[2], kp: (h.kp || [])[2], r: r(ov ? T0 - h.tot[0] : h.tot[0] - T0) }],
      E: eqMT(g, h, fin ? [g.sa, g.sh] : null), te: mc.a + mc.h, nota: h.k ? "" : "Con la línea de antes del partido", lin: [t0, h.k && h.kp && h.kp[2] != null ? h.tot[0] : null],
      val: v ? { ic: v.tm ? crest(v.tm) : '<i class="sg">Σ</i>', v: v.k === "T" ? `${v.o ? "Más" : "Menos"} de ${r1(v.x)}` : v.k === "G" ? `${e(nm(v.tm))} gana` : `${e(nm(v.tm))} ${sg(v.x)}`, p: v.p, kp: v.kp, odds: v.odds, r: r(v.k === "T" ? (v.o ? T0 - v.x : v.x - T0) : lado(v.tm) + (v.k === "G" ? 0 : v.x)), lim: "1.7 A 2.2" } : !fin && h.k ? "no" : null });
  }

  // ---------------------------------------------------------------- En vivo
  function colores(g) {
    const rgb = (h) => { const m = String(h || "").replace("#", ""); return m.length === 6 ? [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) : [128, 128, 128]; };
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let a = T(g.away).color, h = T(g.home).color; if (lum(rgb(a)) < 40) a = T(g.away).alt; if (lum(rgb(a)) > 235) a = "#5B6472";
    if (dist(rgb(a), rgb(h)) < 120 || lum(rgb(h)) < 40 || lum(rgb(h)) > 235) { const x = T(g.home).alt; h = x && dist(rgb(a), rgb(x)) >= 120 && lum(rgb(x)) < 235 && lum(rgb(x)) >= 40 ? x : "#C9CED6"; } return [a, h];
  }
  function caja(g, col) {
    const B = g.box; if (!B || !B.a || !B.h) return "";
    const fila = (k, a, h, x, y) => { const w = x + y > 0 ? x / (x + y) * 100 : 50; return `<div class="nhs"><div><b>${a}</b><span>${k}</span><b>${h}</b></div><i><s style="width:${Math.max(3, Math.min(97, w)).toFixed(1)}%;background:${col[0]}"></s><s style="flex:1;background:${col[1]}"></s></i></div>`; };
    const gk = (t, L) => { const x = (L || [])[(L || []).length - 1]; return x ? `<div><small>${crest(t, "s")}${e(x[0])}</small><b>${x[1]} de ${x[2]}</b> paradas</div>` : ""; }, G = gk(g.away, B.a.gk) + gk(g.home, B.h.gk);
    return `<section class="nf-card"><div class="nf-h"><b>Estadísticas</b></div>${fila("Tiros a puerta", B.a.s, B.h.s, B.a.s, B.h.s)}${fila("Goles en power play", `${B.a.pp[0]} de ${B.a.pp[1]}`, `${B.h.pp[0]} de ${B.h.pp[1]}`, B.a.pp[0], B.h.pp[0])}${B.a.fo || B.h.fo ? fila("Face-offs ganados", `${B.a.fo}%`, `${B.h.fo}%`, B.a.fo, B.h.fo) : ""}${G ? `<div class="nhg">${G}</div>` : ""}</section>`;
  }
  function liveView(g) {
    if (g.state === "pre") { const n = D.games.filter((x) => x.state === "in").length; return empty(`${n ? `Hay ${n} partido${n > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${e(nm(g.away))} @ ${e(nm(g.home))}</b> empieza ${e(when(g.utc))}.<br>El análisis en vivo aparece al empezar.`); }
    const fin = g.done || g.state === "post", ps = pausa(g), KL = g.kalshiLive && !fin && Date.now() - Date.parse(g.kalshiLive.t) < 18e4 ? kMain(g, g.kalshiLive) : kMain(g, null); ["sp", "tot"].forEach((k) => { if (!sirve(KL[k])) delete KL[k]; });
    const c0 = fin ? null : ahora(g), c = c0 && mezcla(g, c0, KL), H = mitad(g), hf = ps && !fin && g.period < 3 ? H[String(g.period)] : null, pH = c && (hf ? (hf.win[0] === g.home ? hf.win[1] : 1 - hf.win[1]) : c.pH), col = colores(g), ck = `<span id="nhCk">${relojTxt(g)}</span>`;
    const q = fin ? `Final${g.period === 4 ? " · tiempo extra" : g.period > 4 ? " · penales" : ""}` : ps || (g.period === 4 ? "Tiempo extra · " + ck : g.period > 4 ? (g.model && g.tipo === 3 ? `${g.period - 3}º tiempo extra · ` + ck : "Penales") : `${g.period || 1}º periodo · ${ck}`).replace(/^1º/, "1er").replace(/^3º/, "3er"), old = Date.now() - (g.vT || Date.parse(D.updated)) > 9e4;
    const tm = (a) => `<div class="nftm">${crest(a, "l")}<span>${e(nm(a))}</span></div>`, pp = !fin && !ps && g.ppl && Date.now() - (g.pplT || 0) < 9e4 ? (g.ppl === "h" ? g.home : g.away) : null;
    const board = `<section class="nf-live"><div class="nfst">${fin ? "" : ps ? '<em style="background:#D97706">⏸ DESCANSO</em>' : "<em>EN VIVO</em>"}<span>${q}</span><span style="flex-grow:1"></span><span>${fin ? "" : old ? "⟳ actualizando…" : `<span id="nhAct">${rp().txt()}</span>`}</span></div>
      <div class="nfsc">${tm(g.away)}<div class="nfbig">${g.sa}<span>–</span>${g.sh}</div>${tm(g.home)}</div>${pp ? `<div class="nhpp"><b>Power play</b> · ${e(nm(pp))} con uno más</div>` : ""}
      ${c ? `<div class="nfwp"><div><span>Probabilidad de ganar</span><b>${e(T(g.away).ab)} ${pc(1 - pH)}% · ${e(T(g.home).ab)} ${pc(pH)}%</b></div><i style="background:${col[1]}"><s style="width:${pc(1 - pH)}%;background:${col[0]}"></s></i></div>` : ""}</section>`;
    if (fin) { const m = g.model; return board + `<section class="nf-card"><div class="nf-h"><b>¿Se cumplió el análisis de antes?</b></div>${filaG(g, m.pWinHome)}${m.pCoverHome != null ? filaH(g, m.pCoverHome, -m.spreadHome, "Hándicap") : ""}${m.pOver != null ? filaT(g, m.pOver, m.total, "Total") : ""}</section>` + descansos(g) + caja(g, col); }
    if (!c) return board + caja(g, col);
    if (hf) return board + tablero(g, hf, g.period) + perVivo(g, ps) + caja(g, col);      // en el descanso manda su análisis
    const L = g.lines || {}, van = g.sa + g.sh, pS = (x) => porV(c, KL, x, pH), pT = (x) => masV(c, KL, x);
    // Sin Kalshi se usa la línea de antes; si el partido ya la pasó, la siguiente
    const xS = KL.sp ? KL.sp.x : L.spreadHome != null ? -L.spreadHome : null, xT = KL.tot ? KL.tot.L : L.total != null ? Math.max(L.total, van + 0.5) : null;
    const mc = marc(c.T, c.M, pH, xS, xS == null ? 0 : pS(xS), xT, xT == null ? 0 : pT(xT), g.sa || 0, g.sh || 0);
    let rows = filaG(g, pH, (h) => (KL.winH != null ? `Kalshi ${pc(h ? KL.winH : 1 - KL.winH)}%` : ""), "Ganador", KL.winH != null ? (h) => (h ? KL.winH : 1 - KL.winH) : null);
    if (!c.ot && xS != null) rows += filaH(g, pS(xS), xS, KL.sp ? "Hándicap · Kalshi" : "Hándicap · línea de antes", KL.sp ? (h) => `Kalshi ${pc(h ? KL.sp.p : 1 - KL.sp.p)}%` : null, KL.sp ? (h) => (h ? KL.sp.p : 1 - KL.sp.p) : null);
    if (!c.ot && xT != null) rows += filaT(g, pT(xT), xT, KL.tot ? "Total · Kalshi" : "Total", KL.tot ? (o) => `Kalshi ${pc(o ? KL.tot.p : 1 - KL.tot.p)}%` : null, KL.tot ? (o) => (o ? KL.tot.p : 1 - KL.tot.p) : null);
    const nota = c.ot ? `<div class="nf-note">El que anote gana.</div>` : g.period === 3 && c.rem <= 300 && Math.abs(c.M) < 4 && g.sh !== g.sa && Math.abs(g.sh - g.sa) <= 2 ? `<div class="nf-note">Al final quien pierde saca al portero: caen más goles. Ya está en la cuenta.</div>` : "";
    return board + `<section class="nf-card"><div class="nf-h"><b>Análisis IA en vivo</b><small style="white-space:nowrap">final esperado <b style="color:var(--txt);font-size:inherit">${mc.a} – ${mc.h}</b></small></div>${rows}<div class="nf-qs" style="grid-template-columns:1fr"><div>Total esperado<b>${gol(mc.a + mc.h)}</b></div></div>${nota}</section>` + (c.ot ? "" : valor(g, pH, pS, pT, KL, null, "VALOR EN VIVO")) + perVivo(g, ps) + caja(g, col) + descansos(g);
  }

  // ---- ¿Quién gana cada periodo? Local, empate o visita. Probado en 1,500 partidos que la fórmula no había visto: dice 44%, 65% y 78% y acierta 44%, 64% y 78%
  function gPer(m, h, a, h0, a0, t, i) {      // periodo i (0 a 2) desde el segundo t, con h-a en el marcador y h0-a0 cuando empezó ese periodo → [local, empate, visita]
    const S = 1200 * i, w = [0, 0, 0], A = [], mk = {}; if (t < S) marcador(m.lh, m.la, h, a, t, S).forEach((p, k) => { if (p > 2e-3) A.push([Math.floor(k / N), k % N, p]); }); else A.push([h, a, 1]);
    for (const [x, y, p] of A) { const [b, c] = t < S ? [x, y] : [h0, a0]; marcador(m.lh, m.la, x, y, Math.max(t, S), S + 1200).forEach((q, k) => { if (!q) return; const H = Math.floor(k / N) - b, V = k % N - c, d = H - V; w[d > 0 ? 0 : d ? 2 : 1] += p * q; mk[V + "–" + H] = (mk[V + "–" + H] || 0) + p * q; }); }
    const s = w[0] + w[1] + w[2] || 1, r = w.map((x) => x / s);
    r.marca = (k) => Object.keys(mk).map((t_) => [t_.split("–").map(Number), mk[t_]]).filter(([z]) => Math.sign(z[1] - z[0]) === 1 - k).sort((x, y) => y[1] - x[1])[0][0]; return r;      // el marcador [visita, local] más probable si se da ese resultado
  }
  const ORDP = ["1er", "2º", "3er"];
  function perVivo(g, ps) {      // los tres periodos: el que se juega (o el que sigue) en grande y los otros abajo
    const m = g.model; if (!m || !m.per || g.period > 3 || (g.period === 3 && ps)) return "";
    const n = Math.max(1, g.period) - 1 + (ps ? 1 : 0), rem = (3 - Math.max(1, g.period)) * 1200 + (ps ? 0 : quedan(g)), t = 3600 - rem, sh = g.sh || 0, sa = g.sa || 0, R = [0, 1, 2].map((i) => (i < n ? real3(g, i) : null));
    if (R.slice(0, n).some((x) => !x)) return ""; const ya = [0, 1].map((k) => (k ? sh : sa) - R.slice(0, n).reduce((s, x) => s + x[k], 0)); if (ya[0] < 0 || ya[1] < 0) return "";
    const fK = g.kalshiLive && Date.now() - Date.parse(g.kalshiLive.t) < 18e4 ? g.kalshiLive.per || {} : {};
    const P = [0, 1, 2].map((i) => {
      if (i < n) return null; const w = gPer(m, sh, sa, sh - ya[1], sa - ya[0], t, i), z = fK[i + 1], k = z && [z[g.home], z.x, z[g.away]], s = k && k.every((x) => x > 0) ? k[0] + k[1] + k[2] : 0;
      if (!(s > 0.85 && s < 1.15) || w.some((x, q) => Math.abs(x - k[q] / s) > 0.3)) return { w, marca: w.marca };      // un precio muy distinto es de antes del último gol
      return { w: w.map((x, q) => mz(x, k[q] / s)), k, marca: w.marca };
    });
    const mc = esperadoPre(g, false, kMain(g, g.kalshi)), A = reparte(mc.a, m.per.map((x) => x.g[1])), H = reparte(mc.h, m.per.map((x) => x.g[0])), ab = (k) => (k === 1 ? "Empate" : e(T(k ? g.away : g.home).ab || "")), mejor = (w) => w.indexOf(Math.max(...w)), col = colores(g).map((c) => (c === "#C9CED6" ? "#0E1116" : c));
    const r = P[n], b = mejor(r.w), mp = r.marca(b), pago = (x, q) => (x.k ? `cuota <b>${Math.max(1.01, 1 / x.k[q]).toFixed(2)}</b>` : pideCuota(pc(x.w[q])));
    const ln = (q, t_, c) => `<div class="nhq3${q === b ? " on" : ""}"><div><span>${q === 1 ? "Empate" : e(nm(t_))}</span><small>${r.k || q === b ? pago(r, q) : ""}</small><b>${pc(r.w[q])}%</b></div><i><s style="width:${pc(r.w[q])}%;background:${c}"></s></i></div>`;
    const chip3 = (i) => {
      if (i < n) { const d = H[i] - A[i], k = d > 0 ? 0 : d < 0 ? 2 : 1, x = R[i], ok = Math.sign(x[1] - x[0]) === Math.sign(d); return `<div>${ORDP[i]} periodo<b>${ab(k)} ${pc(m.per[i].w[k])}%</b><span class="${ok ? "up" : "dn"}">${ok ? "✓" : "✕"} ${x[0]}–${x[1]}</span></div>`; }
      const x = P[i], k = mejor(x.w); return `<div class="${i === n ? "on" : ""}">${ORDP[i]} periodo<b>${ab(k)} ${pc(x.w[k])}%</b>${i === n && !ps ? "<em>en juego</em>" : i === n ? "<em>sigue</em>" : x.k ? `cuota ${Math.max(1.01, 1 / x.k[k]).toFixed(2)}` : `pide ${minCuota(pc(x.w[k]))}`}</div>`;
    };
    const va = ps ? "Empieza después del descanso" : `${ya[0] + ya[1] ? (ya[0] === ya[1] ? `Van empatados ${ya.join("–")}` : `Va ${e(nm(ya[0] > ya[1] ? g.away : g.home))} ${Math.max(...ya)}–${Math.min(...ya)}`) : "Sin goles todavía"} en este periodo`;
    return `<section class="nf-card tnw"><div class="t"><b>¿Quién gana el ${ORDP[n]} periodo?</b><small>${va}</small></div><div class="q">${ln(2, g.away, col[0])}${ln(1, null, "#8A93A3")}${ln(0, g.home, col[1])}<small>Marcador probable <b>${mp.join("–")} = ${gol(mp[0] + mp[1])}</b></small></div><div class="c" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[0, 1, 2].map(chip3).join("")}</div></section>`;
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
  function mercado(g) {      // IA contra el mercado: lo nuestro, Kalshi y lo que paga DraftKings
    const m = g.model, L = g.lines || {}, KM = kMain(g, g.kalshi), k = (r) => (r == null ? "—" : pc(r) + "%"), F2 = [], h = m.pWinHome >= 0.5;
    F2.push([crest(h ? g.home : g.away), "Ganador", `${e(nm(h ? g.home : g.away))} gana`, h ? m.pWinHome : 1 - m.pWinHome, KM.winH == null ? null : h ? KM.winH : 1 - KM.winH, h ? L.mlHome : L.mlAway]);
    if (m.pCoverHome != null) { const c = m.pCoverHome >= 0.5, r = KM.spAll.find((x) => x.x === -m.spreadHome); F2.push([crest(c ? g.home : g.away), "Hándicap", `${e(nm(c ? g.home : g.away))} ${sg(c ? m.spreadHome : -m.spreadHome)}`, c ? m.pCoverHome : 1 - m.pCoverHome, r ? (c ? r.p : 1 - r.p) : null, c ? L.spreadHomeOdds : L.spreadAwayOdds]); }
    if (m.pOver != null) { const o = m.pOver >= 0.5, r = KM.totAll.find((x) => x.L === m.total); F2.push([sum, "Total", `${o ? "Más" : "Menos"} de ${r1(m.total)}`, o ? m.pOver : 1 - m.pOver, r ? (o ? r.p : 1 - r.p) : null, o ? L.over : L.under]); }
    return `<section class="nf-card"><div class="nf-h"><b>IA contra el mercado</b></div>${F2.map(([ic, t, v, p, q, o]) => `<div class="nhm"><div class="nhmt">${ic}<div><small>${t}</small><b>${v}</b></div></div><div class="nf-qs" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div>IA<b class="up">${pc(p)}%</b></div><div>Kalshi<b style="color:#5B21B6">${k(q)}</b></div><div>Cuota DK<b>${o ? (+o).toFixed(2) : "—"}</b></div></div></div>`).join("")}</section>`;
  }
  function oddsView(g) {
    const kind = st.oKind, seg = `<div class="nf-seg" style="grid-template-columns:repeat(3,minmax(0,1fr))" role="group">${[["total", "Total"], ["sp", "Hándicap"], ["ml", "Ganador"]].map(([k, n]) => `<button data-ok="${k}" aria-pressed="${kind === k}">${n}</button>`).join("")}</div>`;
    const lados = kind === "total" ? [["o", "Más"], ["u", "Menos"]] : [["a", nm(g.away), g.away], ["h", nm(g.home), g.home]], side = lados.some((x) => x[0] === st.oSide) ? st.oSide : lados[0][0];
    const sideS = `<div class="nf-seg two" role="group" aria-label="Lado">${lados.map(([k, n, t]) => `<button data-os="${k}" aria-pressed="${k === side}">${t ? crest(t, "s") : ""}${e(n)}</button>`).join("")}</div>`;
    const H = D.hist || {}, HK = H["k:" + g.id] || [], k = HK.length && st.oBook === "k" && kind !== "sp", rows = k ? HK : H[g.id] || [];      // hándicap: casi siempre ±1.5, lo que se mueve es la cuota de DraftKings
    const book = HK.length && kind !== "sp" ? `<div class="nf-seg two" role="group" aria-label="Casa"><button data-ob="dk" aria-pressed="${!k}">DraftKings</button><button data-ob="k" aria-pressed="${!!k}">Kalshi</button></div>` : "";
    const lect = LECT.html({ lg: "nhl", filas: H[g.id] || [], home: nm(g.home), away: nm(g.away), crest: (z) => crest(z === "h" ? g.home : g.away, "s"), pT: g.model && g.model.pOver, pG: g.model && g.model.pWinHome, pre: g.state === "pre" }) + mercado(g);
    if (!rows.length) return lect + seg + sideS + empty("Todavía no hay movimiento guardado para este partido.");
    const isPre = g.state === "pre", fin = isPre ? Date.now() : Math.max(...rows.filter((r) => r[0] !== "open").map((r) => Date.parse(r[0])), 0) || Date.now(), inv1 = (x) => (x ? 1 / x : null), h = side === "h", f2 = (v) => v.toFixed(2);
    let main, odd = null, fmt = f2, tit;
    if (kind === "total") { main = serie(rows, (r) => r[1], fin); odd = serie(rows, k ? (r) => (r[2] == null ? null : inv1(side === "o" ? r[2] : 1 - r[2])) : (r) => r[side === "o" ? 5 : 6], fin); fmt = r1; tit = side === "o" ? "Más de" : "Menos de"; }
    else if (kind === "sp") { const u = rows.filter((r) => r[2] != null).pop(); main = serie(rows, (r) => r[h ? 7 : 8], fin); tit = `${nm(h ? g.home : g.away)} ${u ? sg(h ? u[2] : -u[2]) : ""}`; }
    else { main = serie(rows, k ? (r) => inv1(r[h ? 4 : 5]) : (r) => r[h ? 3 : 4], fin); tit = `${nm(h ? g.home : g.away)} gana`; }
    if (!main) return lect + seg + book + sideS + empty("Sin datos de esta línea.");
    const a = main[0][1], b = main[main.length - 1][1], df = b - a, easy = kind === "total" ? (side === "u" ? df > 0 : df < 0) : df > 0, E = e(tit); let txt = "Sin movimiento desde que abrió.";
    if (df) txt = kind === "total" ? `La línea ${df < 0 ? "bajó" : "subió"}: el dinero entró al <b>${df < 0 ? "Menos" : "Más"}</b>, y este lado quedó más ${easy ? "fácil" : "difícil"}.` : `La cuota de <b>${E}</b> ${df > 0 ? "subió: el dinero va al rival" : "bajó: el dinero entra a este equipo"}.`;
    let res = ""; if (g.done) { const M = g.sh - g.sa, tt = g.sh + g.sa, u = rows.filter((r) => r[2] != null).pop(), z = kind === "total" ? (side === "o" ? tt - b : b - tt) : (h ? M : -M) + (kind === "sp" && u ? (h ? u[2] : -u[2]) : 0); res = `<div class="nf-mv">Terminó ${g.sa}–${g.sh} ${z === 0 ? '<span class="nf-res push">Empate</span>' : z > 0 ? '<span class="nf-res ok">✓ Se dio</span>' : '<span class="nf-res ko">✕ No se dio</span>'}</div>`; }
    return lect + seg + book + sideS + `<section class="nf-card"><div class="nf-h">${crest(g.away, "s")}${crest(g.home, "s")}<b>${e(nm(g.away))} @ ${e(nm(g.home))}</b><small>${k ? "Kalshi" : "DraftKings"}</small></div>
      <div class="nf-mv"><span>${E}</span><span style="flex-grow:1"></span><span>Abrió <b>${fmt(a)}</b></span><span>→</span><span>${isPre ? "Ahora" : "Cierre"} <b class="${df ? (easy ? "up" : "dn") : ""}">${fmt(b)}</b></span></div>${chart(main, fmt, !df ? "#5B6472" : easy ? "#15803D" : "#B91C1C", isPre ? "ahora" : "cierre")}
      ${odd ? `<div class="nf-mv"><span>Cuota</span><span style="flex-grow:1"></span><b>${odd[0][1].toFixed(2)}</b><span>→</span><b>${odd[odd.length - 1][1].toFixed(2)}</b></div>` : ""}<div class="nf-note" style="text-align:left">${txt}</div>${res}</section>`;
  }

  // ---------------------------------------------------------------- pantalla
  function render() {
    const el = $("#nhlView"); if (!el || !D) return; const g = game(), nl = D.games.filter((x) => x.state === "in").length;
    $("#updatedNhl").textContent = `Hockey · ${D.games.length} partidos${nl ? ` · ${nl} en vivo` : ""}`;
    const nav = `<div class="nf-nav" role="group" aria-label="Secciones NHL">${[["live", `${nl ? '<i class="nf-dot"></i>' : ""}En vivo`], ["ia", "Análisis IA"], ["odds", "Odds"]].map(([k, l]) => `<button data-nt="${k}" aria-pressed="${st.tab === k}">${l}</button>`).join("")}</div>`;
    const tag = (x) => (x.state === "in" ? `${descansa(x) && x.period < 3 ? "Desc." : "Vivo"} ${x.sa}–${x.sh}` : x.state === "post" ? `${x.sa}–${x.sh}` : when(x.utc));
    const grp = (t, f) => { const a = D.games.filter(f); return a.length ? `<optgroup label="${t}">${a.map((x) => `<option value="${x.id}" data-t="${e(tag(x))}"${g && x.id === g.id ? " selected" : ""}>${e(nm(x.away))} @ ${e(nm(x.home))}${g && x.id === g.id ? "" : ` · ${e(tag(x))}`}</option>`).join("")}</optgroup>` : ""; };
    const sel = g ? `<label class="sr" for="nhG">Partido</label><div class="nf-gsel"><select id="nhG">${grp("En vivo", (x) => x.state === "in")}${grp("Próximos", (x) => x.state === "pre")}${grp("Terminados", (x) => x.state === "post")}</select></div>` : "";
    const tD = Math.max(Date.parse(D.updated) || 0, Date.parse(D.vivoUpdated) || 0) || null;
    const body = enCal() ? modo() + calView() : (st.tab === "ia" ? modo() : "") + (!g ? empty("<b>No hay partidos con línea por ahora.</b><br>Aparecen solos cuando DraftKings publica sus cuotas.") : st.tab === "ia" ? iaView(g) : st.tab === "live" ? liveView(g) : oddsView(g));
    el.innerHTML = `<div class="nf"><div class="srcs">${franja([["ESPN", tD], ["DraftKings", tD], ["Kalshi", D.kalshiUpdated], ["SX Bet", D.sxUpdated]])}</div>${nav}${enCal() ? "" : sel}${body}<p class="nf-note">Son estimaciones, no garantías. Apuesta con responsabilidad.</p></div>`;
    const each = (q, f) => el.querySelectorAll(q).forEach((b) => b.addEventListener("click", () => { f(b.dataset); render(); }));
    each("[data-nt]", (d) => { st.tab = d.nt; const g = game(); if (d.nt === "live" && g && !st.manual && g.state !== "in") elige(); });
    const arr = () => setTimeout(() => window.scrollTo(0, 0));
    each("[data-gm]", (d) => { st.gm = d.gm; st.cGid = null; }); each("[data-cgid]", (d) => { st.cGid = d.cgid; st.cSec = "ia"; st.des = null; arr(); }); each("[data-cback]", () => { st.cGid = null; arr(); }); each("[data-csec]", (d) => { st.cSec = d.csec; });
    each("[data-rdd]", (d) => { st.cDay = +d.rdd; }); each("[data-rdm]", (d) => { const S = st.cS; let y = Math.floor(S.rdYm / 100), m = S.rdYm % 100 + +d.rdm; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.rdMes = y * 100 + m; });
    each("[data-book]", (d) => { st.book = d.book; }); each("[data-des]", (d) => { st.des = d.des; });
    each("[data-ok]", (d) => { st.oKind = d.ok; st.oSide = null; }); each("[data-os]", (d) => { st.oSide = d.os; }); each("[data-ob]", (d) => { st.oBook = d.ob; });
    const s = $("#nhG", el); if (s) s.addEventListener("change", () => { st.gid = s.value; st.manual = true; st.des = null; s.blur(); render(); tick(true); });
  }
  const NHL = { start, stop: () => { on = false; }, logo: LOGO, _final: final, _gana: gana, _mas: mas, _por: por, _medias: medias, _quedan: quedan, _pon: pon, _ahora: ahora, _reparte: reparte, _gPer: gPer };
  if (typeof window !== "undefined") window.NHL = NHL; if (typeof module !== "undefined" && module.exports) module.exports = NHL;
})();
