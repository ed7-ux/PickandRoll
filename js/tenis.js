/* Pick&Roll · Tenis (ATP, WTA, Grand Slams y United Cup), independiente de las otras ligas.
 * Lee data/tenis.json (scripts/tenis/update_ten.py) y, durante los partidos, lo que calcula la VPS cada 20 s (viaja en cbb_vivo.json).
 * Pestañas: En vivo | Análisis IA (Partido, Calendario) | Odds. Aquí no se calcula nada: la fórmula está en scripts/tenis/ten_model.py.
 */
"use strict";
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const pc = (p) => Math.max(1, Math.min(99, Math.round(p * 100)));
  const BOLA = '<circle cx="12" cy="12" r="10" fill="#C6E03A"/><path d="M4.5 5.500c4 3.500 4 9.500 0 13M19.500 5.500c-4 3.500-4 9.500 0 13" fill="none" stroke="#FFFFFF" stroke-width="1.700"/>';
  const LOGO = `<svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#0E1116"/><g transform="translate(8 8)">${BOLA}</g></svg>`;
  const SUP = { H: ["#2563A8", "cancha dura"], C: ["#C2551B", "arcilla"], G: ["#2E7D32", "pasto"] };
  const cancha = (s, w = 32) => `<svg class="tnc" width="${w}" height="${w * 0.75}" viewBox="0 0 32 24" aria-hidden="true"><rect width="32" height="24" rx="4" fill="${(SUP[s] || SUP.H)[0]}"/><path d="M4 4h24v16H4zM4 7h24M4 17h24M10 7v10M22 7v10M10 12h12M16 3v18" fill="none" stroke="#FFFFFF" stroke-width="1.200"/></svg>`;
  const RON = [[/^final$/i, "Final"], [/semi/i, "Semifinal"], [/quarter/i, "Cuartos"], [/round of (\d+)/i, "Ronda de $1"], [/round (\d+)|(\d)(st|nd|rd|th) round/i, "Ronda $1$2"], [/group|robin/i, "Grupos"]];
  const ronda = (r) => { for (const [q, t] of RON) { const m = String(r || "").match(q); if (m) return t.replace("$1", m[1] || "").replace("$2", m[2] || ""); } return r || ""; };
  let D = null, cargado = 0, loading = null, on = false, timers = false, VT = 0;
  const st = { tab: "ia", sec: "partido", tor: null, gid: null, lista: false, manual: false, cS: {} };

  // ---------------------------------------------------------------- datos
  async function j(url, ms = 9000) { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); try { const r = await fetch(url, { cache: "no-store", signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (x) { return null; } finally { clearTimeout(tm); } }
  const mins = (g) => (Date.parse(g.utc) - Date.now()) / 6e4;
  const peso = (g) => (g.state === "post" ? 1e4 : g.state === "in" ? 1e3 : 0) + (g.s || []).filter((x) => x[0] + x[1]).length * 100 + (g.s || []).reduce((t, x) => t + x[0] + x[1], 0);
  async function load() {
    let n = null;
    for (let i = 0; i < 3 && !n; i++) { n = await j("data/tenis.json?h=" + Math.floor(Date.now() / 12e4) + (i ? "&r=" + i : ""), 15000); if (!n) await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); }
    if (!n && !D && window.caches) { try { const c = await caches.match("data/tenis.json"); if (c) n = await c.json(); } catch (x) { /* sin copia */ } }
    if (!n) return !!D;
    const old = new Map((D ? D.games : []).map((g) => [g.id, g]));
    for (const g of n.games) { const o = old.get(g.id); if (o && peso(o) >= peso(g) && o.state !== "pre") for (const k of ["state", "done", "tname", "s", "w", "v", "pt", "sv"]) if (o[k] != null) g[k] = o[k]; if (o && o.sets) g.sets = Object.assign({}, g.sets, o.sets); }
    D = n; cargado = Date.now(); return true;
  }
  // Marcador, % en vivo y análisis de cada set: los manda la VPS dentro del archivo de Colegial
  async function vivo() {
    if (!on || !D || document.hidden || !D.games.some((g) => !g.done && mins(g) < 30 && mins(g) > -1800)) return;
    const x = await j("https://api.cubehero.us/cbb_vivo.json?_=" + Date.now()), V = x && x.ten; if (!V) return; let ch = false; VT = Date.parse(V.updated) || 0;
    for (const g of D.games) {
      const q = (V.games || {})[g.id], z = (V.sets || {})[g.id]; if (z && JSON.stringify(z) !== JSON.stringify(g.sets)) { g.sets = z; ch = true; }
      if (q && peso(q) >= peso(g)) { const f = () => JSON.stringify([g.state, g.s, g.v, g.pt, g.sv]), a = f(); for (const k of ["state", "done", "tname", "s", "w"]) g[k] = q[k]; g.v = q.v || null; g.pt = q.pt || null; g.sv = q.sv == null ? null : q.sv; if (a !== f()) ch = true; }
    }
    if (ch) pantalla();
  }
  const pantalla = () => { if (on && !escribiendo()) { const y = window.scrollY; render(); window.scrollTo(0, y); } };
  async function start() {
    on = true; if (D) { render(); vivo(); return; } if (loading) return loading;
    $("#tenView").innerHTML = '<div class="loading">Cargando Tenis…</div>';
    loading = (async () => {
      if (!(await load())) { loading = null; $("#tenView").innerHTML = '<div class="err"><b>Todavía no hay datos de Tenis.</b><br>Se generan solos en unos minutos; vuelve a intentar.<br><button class="addbtn" id="tnRetry" style="margin-top:12px">Reintentar</button></div>'; $("#tnRetry").onclick = start; return; }
      const T = torneos(), v = T.find((t) => t.v); st.tor = (v || T.find((t) => t.n) || T[0] || {}).k || null; if (v) st.tab = "live"; elige(); if (on) render(); vivo();
      if (!timers) {
        timers = true; document.addEventListener("click", (x) => { if (!on || !st.lista || (x.target.closest && x.target.closest(".ftb, .ftpop"))) return; st.lista = false; const q = $("#tenView .ftpop"), b = $("#tenView .ftb"); if (q) q.remove(); if (b) b.setAttribute("aria-expanded", "false"); }, true);
        setInterval(vivo, 2e4); setInterval(async () => { if (on && !escribiendo() && document.visibilityState === "visible") { await load(); pantalla(); } }, 3e5);
        const wake = () => { if (on && document.visibilityState === "visible") { vivo(); if (Date.now() - cargado > 12e4) load().then(pantalla); } }; document.addEventListener("visibilitychange", wake); window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
      }
    })();
    return loading;
  }

  // ---------------------------------------------------------------- piezas
  const enCal = () => st.tab === "ia" && st.sec === "cal";
  const mixto = (g) => /united-cup/.test(g.tid), kT = (g) => g.tid + "|" + (mixto(g) ? "" : g.tour);      // la United Cup va junta: hombres y mujeres
  const torneos = () => { const M = new Map(); D.games.forEach((g) => { const k = kT(g), t = M.get(k) || { k, nm: g.torneo, tour: g.tour, sup: g.sup, slam: g.slam, v: 0, n: 0 }; t.v += g.state === "in"; t.n += g.state === "pre"; M.set(k, t); }); return [...M.values()].sort((a, b) => b.slam - a.slam || a.nm.localeCompare(b.nm) || a.tour.localeCompare(b.tour)); };
  const delTor = () => D.games.filter((g) => kT(g) === st.tor);
  const game = () => { const L = delTor(); return L.find((g) => g.id === st.gid) || L[0]; };
  function elige() { const L = delTor(), g = (st.tab === "live" && L.find((x) => x.state === "in")) || L.find((x) => x.state === "pre") || L.find((x) => x.state === "in") || L[L.length - 1]; st.gid = g ? g.id : null; }
  const nm = (p) => p.c || p.n, ap = (p) => String(p.c || p.n).replace(/^\S+\.\s*/, "");
// Fotos: data/ten_fotos.json (ESPN o Wikimedia, con su crédito). Con foto, la bandera va chica en la esquina; sin foto, la bandera llena el círculo
  let F = null, tF = 0;
  async function fotos() { if (Date.now() - tF < 36e5) return; tF = Date.now(); const x = await j("data/ten_fotos.json"); if (x) { F = x; pantalla(); } else tF = Date.now() - 33e5; }
  const fotoDe = (p) => { const f = ((F || {})[p.e] || {}).f; return f && /^https:\/\//.test(f[0]) ? f : null; };
  const cara = (p, cls = "") => { const f = fotoDe(p), b = p.p ? `<img class="fl" src="https://a.espncdn.com/i/teamlogos/countries/500/${e(p.p.toLowerCase())}.png" alt="" loading="lazy" onerror="this.remove()">` : ""; return `<span class="tnf ${cls}" aria-hidden="true"><span><b>${e(p.p || String(p.n).split(" ").map((x) => x[0]).slice(0, 2).join(""))}</b>${b}${f ? `<img class="ph" src="${e(f[0])}" alt="" loading="lazy" onload="this.classList.toggle('alto',this.naturalHeight>1.4*this.naturalWidth)" onerror="this.parentNode.parentNode.classList.remove('cf');this.remove()">` : ""}</span>${f && b ? `<i>${b}</i>` : ""}</span>`.replace('class="tnf', f ? 'class="tnf cf' : 'class="tnf'); };
  const creditos = (g) => [g.a, g.b].map((p) => [p, fotoDe(p)]).filter(([, f]) => f && f[1]).map(([p, f]) => `Foto de ${e(p.n)}: ${e(String(f[1]).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))} · ${e(f[2])} · Wikimedia Commons`).join("<br>");
  const bola = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${BOLA}</svg>`;
  const when = (u) => { const d = new Date(u); return isNaN(d) ? "" : d.toLocaleString("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(/^(\S+?)\.?,? /, "$1 "); };
  // Sin hora todavía: ESPN manda la medianoche de Nueva York de ese día
  const cuando = (g) => (g.hora === false ? `${new Date(g.utc).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", timeZone: "America/New_York" }).replace(/[.,]/g, "")} · sin hora` : when(g.utc));
  const res = (r) => (r == null ? "" : `<span class="nf-res ${r}">${r === "ok" ? "✓ Acertó" : "✕ Falló"}</span>`), ok = (b) => (b ? "ok" : "ko");
  const pct = (p) => `<div class="nf-pct${p < 0.55 ? " mid" : ""}"><b>${pc(p)}%</b><i><s style="width:${pc(p)}%"></s></i></div>`;
  const row = (ic, k, v, sub, p, r) => `<div class="nf-row"><span class="tnic">${ic}</span><div class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="nfsub">${sub}</div>` : ""}</div>${r || ""}${pct(p)}</div>`;
  const empty = (t) => `<div class="nf-empty">${t}</div>`;
  // Lo que paga: el precio de Kalshi hecho cuota; si no abrió ese mercado, la aproximada (≈) que sale de su precio del ganador; sin nada, la mínima que vale la pena según nuestro %
  const paga = (kp, p, ka, f) => (f && f.c ? ["cuota", f.c.toFixed(2)] : kp ? ["cuota", Math.max(1.01, 1 / kp).toFixed(2)] : ka ? ["cuota", "≈ " + Math.max(1.01, 1 / ka).toFixed(2)] : ["mínima", Math.max(1.01, 1 / p).toFixed(2)]), txt = (kp, p, f, ka) => { const x = paga(kp, p, ka, f); return `${x[0]} <b>${x[1]}</b>${kp ? ` · <span class="ftkl">${f ? f.n : "Kalshi"} ${pc(kp)}%</span>` : ""}`; };
  // De dónde salió el precio si no es de Kalshi: SX Bet (con la cuota tal cual la paga; si = el lado de a, o Más) o Polymarket
  const dePM = (m, k, si) => (m.sx && m.sx[k] ? { n: "SX Bet", c: m.sx[k][si ? 0 : 1] } : (m.pm || []).includes(k) ? { n: "Polymarket" } : null);
  const apx = (m, k, si) => lado((m.ka || {})[k], si), avisa = (m, c = "nf-note tna") => (m.ka ? `<p class="${c}">≈ calculada con el ganador en ${(dePM(m, "win") || { n: "Kalshi" }).n}. Tu casa puede pagar menos.</p>` : "");
  // Hándicap de juegos: hc = [x, P(a gana por más de x juegos), P de la casa]
  const hcp = (g, hc) => { if (!hc) return null; const s = hc[1] >= 0.5, l = s ? -hc[0] : hc[0]; return { s, q: s ? g.a : g.b, v: `${e(nm(s ? g.a : g.b))} <span class="nw">${(l > 0 ? "+" : "−") + r1(Math.abs(l))}</span>`, p: s ? hc[1] : 1 - hc[1], k: lado(hc[2], s), r: (d) => ok(d > hc[0] === s) }; }, difer = (s) => s.reduce((t, x) => t + x[0] - x[1], 0);
  const lado = (p, si) => (p == null ? null : si ? p : 1 - p);
  const seg = (at, ops, sel) => `<div class="nf-seg" style="grid-template-columns:repeat(${ops.length},minmax(0,1fr))" role="group">${ops.map(([k, n]) => `<button data-${at}="${k}" aria-pressed="${k === sel}">${n}</button>`).join("")}</div>`;
  const setsDe = (s) => s.reduce((t, [a, b]) => [t[0] + (a > b), t[1] + (b > a)], [0, 0]), juegos = (s) => s.reduce((t, x) => t + x[0] + x[1], 0);
  const limpio = (g) => g.done && g.w != null && g.tname === "STATUS_FINAL";      // sin retiro: solo así se califica
  const FIN = (x) => { const a = Math.max(...x), b = Math.min(...x); return (a === 6 && b < 5) || (a === 7 && b > 4); };
  const barra = (g, p) => `<div class="tnb"><div><span>% de ganar</span><b>${e(ap(g.a))} ${pc(p)}% · ${e(ap(g.b))} ${100 - pc(p)}%</b></div><p><i style="flex:${pc(p)}"></i><i class="b" style="flex:${100 - pc(p)}"></i></p></div>`;

  // ---------------------------------------------------------------- Análisis IA · Partido
  function partido(g) {
    const m = g.model, K = g.kalshi || {}, fin = limpio(g), w = m.p >= 0.5, W = w ? g.a : g.b, o = m.pO >= 0.5, s1 = m.s1 >= 0.5, tot = juegos(g.s || []), te = juegos(m.g), E = setsDe(m.g), R = setsDe(g.s || []), H = hcp(g, m.hc);
    const lado_ = (p) => `<div class="nf-team">${cara(p, "l")}<b>${e(nm(p))}</b><span>${p.sd ? `Sembrado ${p.sd}` : ""}</span></div>`, S = (x) => x.map((q) => q.join("–")).join(" · ");
    const score = g.done ? `<b>${R.join(" – ")}</b><span>${fin ? "final" : "se retiró o no se jugó"}</span><span class="tns">${S(g.s)}</span>` : `<b>${E.join(" – ")}</b><span>sets esperados</span><span class="tns">${S(m.g)}</span>`;
    const F = Object.entries(m.fin).sort((a, b) => { const [x, y] = a[0].split("-").map(Number), [u, v] = b[0].split("-").map(Number); return (u > v) - (x > y) || (x > y ? y - v : u - x); }), top = E.join("-");
    const nota = g.done && !fin ? '<div class="nf-frozen">Este partido no se califica: no se terminó de jugar.</div>' : `<div class="nf-frozen">🔒 ${g.state === "pre" ? "Se congela al iniciar y al final se marca ✓ / ✕" : `Análisis de antes del partido: se congeló al iniciar${fin ? " · ✓ / ✕ ya calificados" : ""}.`}</div>`;
    const cmp = (n, a, b, ga) => `<div class="tnk"><b class="${ga === 0 ? "g" : ""}">${a}</b><span>${n}</span><b class="${ga === 1 ? "g" : ""}">${b}</b></div>`, A = m.fa, B = m.fb, may = (x, y) => (x > y ? 0 : y > x ? 1 : -1), por = (f) => (f.su[1] >= 5 ? f.su[0] / f.su[1] : null), ga = (f) => f.u.filter(Boolean).length;
    const llegan = A && B ? `<section class="nf-card"><div class="tnk h"><b>${e(ap(g.a))}</b><span>Cómo llegan</span><b>${e(ap(g.b))}</b></div>
      ${por(A) != null && por(B) != null ? cmp(`Ganados en ${SUP[g.sup][1]}`, Math.round(por(A) * 100) + "%", Math.round(por(B) * 100) + "%", may(por(A), por(B))) : ""}${cmp("Últimos partidos", `${ga(A)}–${A.u.length - ga(A)}`, `${ga(B)}–${B.u.length - ga(B)}`, may(ga(A) / (A.u.length || 1), ga(B) / (B.u.length || 1)))}${m.h[0] + m.h[1] ? cmp("Entre ellos", m.h[0], m.h[1], may(m.h[0], m.h[1])) : ""}</section>` : "";
    return `<section class="nf-card"><div class="nf-match">${lado_(g.a)}<div class="nf-score">${score}</div>${lado_(g.b)}</div>
      ${row(cara(W), "Ganador", `${e(nm(W))} gana`, txt(lado(K.win, w), w ? m.p : 1 - m.p, dePM(m, "win", w)), w ? m.p : 1 - m.p, fin ? res(ok(w === (g.w === 0))) : "")}
      ${row(cara(s1 ? g.a : g.b), "Ganador del 1er set", e(nm(s1 ? g.a : g.b)), txt(lado((K.set || {})[1], s1), s1 ? m.s1 : 1 - m.s1, dePM(m, "set", s1), apx(m, "set", s1)), s1 ? m.s1 : 1 - m.s1, fin ? res(ok(s1 === g.s[0][0] > g.s[0][1])) : "")}
      ${H ? row(cara(H.q), "Hándicap de juegos", H.v, txt(H.k, H.p, dePM(m, "sp", H.s), apx(m, "sp", H.s)), H.p, fin ? res(H.r(difer(g.s))) : "") : ""}
      ${row(bola, `Total de juegos · ${fin ? `hubo ${tot}` : `esperamos ${te}`}`, `${o ? "Más" : "Menos"} de ${r1(m.L)}`, txt(lado(m.kt, o), o ? m.pO : 1 - m.pO, dePM(m, "total", o), apx(m, "total", o)), o ? m.pO : 1 - m.pO, fin ? res(ok(tot > m.L === o)) : "")}${avisa(m)}</section>
      <section class="nf-card"><div class="nf-h"><b>Marcador en sets</b><small>${e(ap(g.a))} – ${e(ap(g.b))}</small></div><div class="tnm" style="grid-template-columns:repeat(${F.length > 4 ? 3 : 4},minmax(0,1fr))">${F.map(([k, p]) => `<div class="${k === top ? "on" : ""}"><b>${k.replace("-", "–")}</b>${pc(p)}%${fin && k === R.join("-") ? ' <em class="up">✓</em>' : ""}</div>`).join("")}</div></section>${llegan}${nota}`;
  }

  // ---------------------------------------------------------------- Análisis IA al terminar un set (la misma tarjeta del medio tiempo de las otras ligas)
  const ORD = ["", "1er", "2º", "3er", "4º", "5º"];
  function setHTML(g, k) {
    const h = (g.sets || {})[k]; if (!h) return ""; const fin = limpio(g), n = h.s.length, Q = h.s[n - 1], G = h.g, ya = [0, 1].map((i) => h.s.reduce((t, x) => t + x[i], 0)), IA = [0, 1].map((i) => G.reduce((t, x) => t + x[i], 0)), te = IA[0] + IA[1], o = h.pO >= 0.5, w = h.p >= 0.5, s = h.ps >= 0.5, real = g.s || [], sig = real[n], tot = juegos(real);
    const rs = sig && FIN(sig) ? ok(s === sig[0] > sig[1]) : null, rw = fin ? ok(w === (g.w === 0)) : null, rt = fin ? ok(tot > h.L === o) : null, H = hcp(g, h.hc), rh = fin && H ? H.r(difer(real)) : null, cal = [rs, rw, rh, rt].filter(Boolean), bien = cal.filter((x) => x === "ok").length;
    const em = (r) => (r ? `<em class="hres ${r}">${r === "ok" ? "✓ Se dio" : "✕ No se dio"}</em>` : ""), tag = fin && cal.length ? `<span class="mtb ${bien * 2 >= cal.length ? "ok" : "ko"}">${bien} de ${cal.length}${bien * 2 >= cal.length ? " ✓" : ""}</span>` : `<span class="mtb ${h.fijo ? "ko" : "ok"}">${h.fijo ? "Ya fijo" : "Cambio de set"}</span>`;
    const top = Math.max(IA[0], IA[1], 1), bar = (p, i) => { const f = Math.max(0, IA[i] - ya[i]); return `<div class="mtx"><b>${e(ap(p))}</b><span><i style="width:${(100 * ya[i] / top).toFixed(1)}%">${ya[i] || ""}</i>${f ? `<i class="f" style="width:${(100 * f / top).toFixed(1)}%">+${f}</i>` : ""}</span><b class="n">${IA[i]}</b></div>`; };
    const cel = (l, v, c = "") => `<div class="${c}"><small>${l}</small><b>${v}</b></div>`, S = paga(lado(h.ks, s), s ? h.ps : 1 - h.ps, apx(h, "set", s), dePM(h, "set", s)), fila = (t, v, kp, p, r, ka, f) => { const c = paga(kp, p, ka, f); return `<div class="mtf ${r || ""}"><div><small>${t}</small><span><b>${v}</b>${em(r)}</span></div><span class="c">${c[0] === "mínima" ? "<small>mín.</small> " : ""}${c[1]}</span><b class="x">${pc(p)}%</b></div>`; };
    const m = g.model, tab = `<div class="mtq" style="grid-template-columns:minmax(64px,auto) repeat(${G.length + 1},minmax(0,1fr))"><small>Sets</small>${G.map((x, i) => `<small class="${i >= n ? "p" : ""}">${i + 1}º</small>`).join("")}<small class="p">Juegos</small>${[g.a, g.b].map((p, i) => `<b>${e(ap(p))}</b>${G.map((x, q) => `<span class="${q >= n ? "p" : ""}">${x[i]}</span>`).join("")}<span class="p">${IA[i]}</span>`).join("")}</div>`;
    return `<section class="mt"><header><div><b>Análisis IA · ${ORD[n]} set terminado</b>${tag}</div><div class="s">${cara(g.a)}<div><b>${Q[0]} – ${Q[1]}</b>${n > 1 ? `<small>Sets ${setsDe(h.s).join(" – ")}</small>` : ""}</div>${cara(g.b)}</div></header>
      <div class="mtc"><div class="mth"><small>Juegos finales esperados</small><b>${te}</b>${fin ? `<em class="${rt}">Terminó en ${tot}</em>` : ""}${bar(g.a, 0)}${bar(g.b, 1)}<p><i></i>Ya ganó<i class="f"></i>Le falta</p></div>
      <div class="mtt"><div class="p tnp"><div><small>¿Quién gana el ${ORD[n + 1]} set?</small><b>${e(nm(s ? g.a : g.b))}</b><span>${S[0]} <b>${S[1]}</b>${em(rs)}</span></div><b class="x">${pc(s ? h.ps : 1 - h.ps)}%</b></div></div>
      <div class="mto"><div class="h"><span>Otras líneas</span><span>Cuota</span><span>%</span></div>${fila("Gana el partido", e(nm(w ? g.a : g.b)), lado(h.kw, w), w ? h.p : 1 - h.p, rw, null, dePM(h, "win", w))}${H ? fila(`Hándicap de juegos${m && m.hc && m.hc[2] != null ? ` · antes ${e(ap(hcp(g, m.hc).q))} ${hcp(g, m.hc).v.replace(/^.*?(<span)/, "$1")}` : ""}`, H.v, H.k, H.p, rh, apx(h, "sp", H.s), dePM(h, "sp", H.s)) : ""}${fila(`Total de juegos${m && m.kt != null ? ` · antes ${r1(m.L)}` : ""}`, `${o ? "Más" : "Menos"} de ${r1(h.L)}`, lado(h.kt, o), o ? h.pO : 1 - h.pO, rt, apx(h, "total", o), dePM(h, "total", o))}${avisa(h, "tna")}</div>${tab}</div></section>`;
  }
  const todosSets = (g) => Object.keys(g.sets || {}).sort((a, b) => b - a).map((k) => setHTML(g, k)).join("");

  // ---------------------------------------------------------------- En vivo
  function liveView(g) {
    if (g.state === "pre") { const n = delTor().filter((x) => x.state === "in").length; return empty(`${n ? `Hay ${n} partido${n > 1 ? "s" : ""} en vivo: elígelo arriba.<br>` : ""}<b>${e(nm(g.a))} vs ${e(nm(g.b))}</b><br>${g.hora === false ? "Todavía no tiene hora." : mins(g) < 0 ? "Espera a que termine el partido anterior en su cancha." : `Empieza ${e(when(g.utc))}, más o menos: depende de los partidos de antes en su cancha.`}<br>El análisis en vivo aparece al empezar.`); }
    const s = g.s || [], fin = g.state === "post", v = fin ? null : g.v, act = fin ? -1 : s.length - 1, viejo = !fin && Date.now() - Math.max(VT, Date.parse(D.updated)) > 12e4, R = setsDe(s.filter(FIN));
    const pt = !fin && g.pt, muerte = act >= 0 && s[act][0] === 6 && s[act][1] === 6, saca = `<svg width="13" height="13" viewBox="0 0 24 24" role="img" aria-label="Saca"><circle cx="12" cy="12" r="10" fill="#C6E03A"/></svg>`;
    const fila = (p, i) => `<div class="tnj"><b>${e(nm(p))}</b><span>${e(p.p)}${p.sd ? ` · ${p.sd}` : ""}</span>${!fin && g.sv === i ? saca : ""}</div>${s.map((x, q) => `<b class="${q === act ? (pt ? "" : "ac") : x[i] < x[1 - i] ? "pe" : ""}">${x[i]}</b>`).join("")}${pt ? `<b class="ac">${pt[i] === 50 && !muerte ? "AD" : pt[i]}</b>` : ""}`;
    const board = `<section class="nf-live"><div class="nfst">${fin ? "" : "<em>EN VIVO</em>"}<span>${fin ? (limpio(g) ? "Final" : "No se terminó de jugar") : `${ORD[v ? v.n : Math.max(1, s.length)]} set · ${SUP[g.sup][1]}`}</span><span style="flex-grow:1"></span><span>${viejo ? "⟳ actualizando…" : e(ronda(g.ronda))}</span></div><div class="tnt" style="grid-template-columns:minmax(0,1fr) repeat(${Math.max(1, s.length)},${pt ? 28 : 34}px)${pt ? " 46px" : ""}"><i></i>${(s.length ? s : [0]).map((x, i) => `<small>${i + 1}º</small>`).join("")}${pt ? `<small>${muerte ? "Tie-b." : "Juego"}</small>` : ""}${fila(g.a, 0)}${fila(g.b, 1)}</div>${v ? barra(g, v.p) : ""}</section>`;
    if (fin) return board + todosSets(g) + partido(g); if (!v) return board + empty("El análisis en vivo llega en unos segundos.") + todosSets(g);
    const w = v.p >= 0.5, o = v.pO >= 0.5, y = v.ps >= 0.5, E = setsDe(v.g), H = hcp(g, v.hc), dv = H ? (H.s ? 1 : -1) * difer(s) : 0, h = (g.sets || {})[v.n - 1], cambio = h && !h.fijo;
    const an = `<section class="nf-card"><div class="nf-h"><b>Análisis IA en vivo</b><small>van <b style="color:var(--txt);font-size:inherit">${v.van}</b> juegos</small></div>${row(cara(w ? g.a : g.b), "Ganador", `${e(nm(w ? g.a : g.b))} gana`, `${txt(lado(v.kw, w), w ? v.p : 1 - v.p, dePM(v, "win", w))} · final ${E.join("–")}`, w ? v.p : 1 - v.p)}${H ? row(cara(H.q), `Hándicap de juegos · va ${dv > 0 ? "+" : dv < 0 ? "−" : ""}${Math.abs(dv)}`, H.v, txt(H.k, H.p, dePM(v, "sp", H.s), apx(v, "sp", H.s)), H.p) : ""}${row(bola, `Total de juegos · esperamos ${juegos(v.g)}`, `${o ? "Más" : "Menos"} de ${r1(v.L)}`, txt(lado(v.kt, o), o ? v.pO : 1 - v.pO, dePM(v, "total", o), apx(v, "total", o)), o ? v.pO : 1 - v.pO)}${avisa(v.ka && (v.ka.total || v.ka.sp) ? v : {})}</section>`;
    const q = s[v.n - 1] || [0, 0], ln = (p, x, c) => `<div class="tnq"><div><span>${e(ap(p))}</span><b>${x}%</b></div><p><i class="${c}" style="width:${x}%"></i></p></div>`;
    // Los sets de antes: a quién daba la IA y si acertó
    const chips = Array.from({ length: Math.min(g.bo, Math.max(3, v.n)) }, (_, i) => { const a = i === 0 ? g.model && g.model.s1 : ((g.sets || {})[i] || {}).ps, z = s[i], t = `${ORD[i + 1]} set`; if (i + 1 === v.n) return `<div class="on">${t}<b>${e(ap(y ? g.a : g.b))}</b><em>${y ? pc(v.ps) : 100 - pc(v.ps)}% · ${juegos([s[v.n - 1] || [0, 0]]) ? "en juego" : "sigue"}</em></div>`; if (i + 1 > v.n) return `<div>${t}<b>—</b>si se juega</div>`; const si = a >= 0.5; return `<div>${t}<b>${a == null ? "—" : e(ap(si ? g.a : g.b))}</b>${a == null ? "" : pc(si ? a : 1 - a) + "% "}<span class="${a == null ? "" : si === z[0] > z[1] ? "up" : "dn"}">${a == null ? "" : si === z[0] > z[1] ? "✓ " : "✕ "}${z.join("–")}</span></div>`; }).join("");
    const quien = `<section class="nf-card tnw"><div class="t"><b>¿Quién gana el ${ORD[v.n]} set?</b><small>${q[0] + q[1] ? (q[0] === q[1] ? `Van empatados ${q.join("–")}` : `Va ${e(ap(q[0] > q[1] ? g.a : g.b))} ${Math.max(...q)}–${Math.min(...q)}`) : "Está por empezar"}</small></div><div class="q">${ln(g.a, pc(v.ps), "")}${ln(g.b, 100 - pc(v.ps), "b")}${v.ms ? `<small>Marcador probable <b>${v.ms.join("–")} = ${v.ms[0] + v.ms[1]} juegos</b></small>` : ""}</div><div class="c">${chips}</div></section>`;
    return board + (cambio ? setHTML(g, v.n - 1) : "") + an + quien + Object.keys(g.sets || {}).sort((a, b) => b - a).filter((k) => !(cambio && +k === v.n - 1)).map((k) => setHTML(g, k)).join("");
  }

  // ---------------------------------------------------------------- Calendario y Odds
  const dia = {}, pide = {}; let ind = null;
  async function trae(k) { if (Date.now() - (pide[k] || 0) < 3e5) return; pide[k] = Date.now(); const x = await j(`data/registro/ten_dias/${k}.json?h=${Math.floor(Date.now() / 3e5)}`); if (x) { if (k === "indice") ind = x; else dia[k] = x; } else { pide[k] = Date.now() - 27e4; if (k === "indice") ind = ind || {}; } if (enCal() && on) render(); }
  const cuenta = (g) => { const m = g.model, r = [m.p >= 0.5 === (g.w === 0), juegos(g.s) > m.L === m.pO >= 0.5, m.s1 >= 0.5 === g.s[0][0] > g.s[0][1]]; if (m.hc) r.push(difer(g.s) > m.hc[0] === m.hc[1] >= 0.5); return [r.filter(Boolean).length, r.length]; };
  function calView() {
    trae("indice"); if (!ind) return empty("Cargando los partidos anteriores…"); const dias = Object.keys(ind).map(Number).sort(); if (!dias.length) return empty("<b>Todavía no hay partidos guardados.</b><br>Cada partido se guarda solo al terminar, con su análisis de antes.");
    if (!dias.includes(st.cDay)) { st.cDay = dias[dias.length - 1]; st.cGid = null; } const h = st.cDay; trae(h); const DD = dia[h], larga = (k) => { const x = rdFmt(k, "long"); return x.charAt(0).toUpperCase() + x.slice(1); }, cls = (a) => (a[1] ? (a[0] / a[1] >= 0.5 ? "up" : "dn") : ""), g = DD && st.cGid && DD.games[st.cGid];
    if (g) return `<button class="pback" data-cback="1">‹ Volver a ${e(larga(h))}</button>${partido(g)}${todosSets(g)}`;
    const rows = dias.flatMap((k) => { const [a, n] = ind[k]; return Array.from({ length: n }, (_, i) => ({ day: k, ok: i < a })); }), html = `<section class="nf-card">${rdCal(rows, dias.slice().reverse(), h, st.cS)}<div class="nf-note">% de ganador, 1er set, hándicap y total acertados</div></section>`; if (!DD) return html + empty("Cargando los partidos de ese día…");
    const L = Object.values(DD.games).sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)), tot = L.reduce((t, x) => { const c = cuenta(x); return [t[0] + c[0], t[1] + c[1]]; }, [0, 0]);
    return html + `<div class="pdh"><b>${e(larga(h))}</b><span>${L.length} partido${L.length > 1 ? "s" : ""} · IA <b class="${cls(tot)}">${tot[0]} de ${tot[1]}</b></span></div><div class="plist2">${L.map((x) => { const c = cuenta(x), R = setsDe(x.s); return `<button class="pgm" data-cgid="${x.id}"><div class="pgt">${[[x.a, 0], [x.b, 1]].map(([p, i]) => `<div>${cara(p, "s")}<b>${e(nm(p))}</b><em class="${x.w === i ? "w" : ""}">${R[i]}</em></div>`).join("")}</div><div class="pgs"><b class="${cls(c)}">${c[0]}/${c[1]}</b><small>aciertos IA</small></div><i aria-hidden="true">›</i></button>`; }).join("")}</div>`;
  }
  function oddsView(g) {
    const H = (D.hist || {})[g.id] || [], m = g.model, K = g.kalshi || {}; if (!H.length || K.win == null) return empty("Kalshi y Polymarket todavía no publican precio de este partido.<br>El análisis sale con nuestro nivel de los jugadores.");
    const A = H[0][1], Z = H[H.length - 1][1], c = (p) => Math.max(1.01, 1 / p).toFixed(2), d = Z - A, f = (n, a, b) => `<div class="fto"><span>${e(n)}</span><span>${c(a)} → <b>${c(b)}</b></span><b class="${b - a >= 0.01 ? "up" : b - a <= -0.01 ? "dn" : ""}">${pc(a)}% → ${pc(b)}%</b></div>`, v = (n, p, k, q) => `<div class="fto"><span>${n}</span><span>${(dePM(m, q) || { n: "Kalshi" }).n} <b>${k == null ? "—" : pc(k) + "%"}</b></span><b>${pc(p)}%</b></div>`, w = m.p >= 0.5, o = m.pO >= 0.5, s = m.s1 >= 0.5, HC = hcp(g, m.hc);
    const L0 = H.map((r) => r[2]).filter((x) => x != null), mv = L0.length > 1 && L0[0] !== L0[L0.length - 1] ? ` El total ${L0[L0.length - 1] > L0[0] ? "subió" : "bajó"} de ${r1(L0[0])} a ${r1(L0[L0.length - 1])} juegos.` : "";
    const fin = g.state === "pre" ? Date.now() : Date.parse(g.utc), P = H.map((r) => [Date.parse(r[0]), pc(r[1])]); P.push([Math.max(fin, P[P.length - 1][0] + 1), pc(Z)]); const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = xs[0], x1 = xs[xs.length - 1], y0 = Math.min(...ys) - 3, y1 = Math.max(...ys) + 3, X = (x) => 34 + (x - x0) / (x1 - x0) * 294, Y = (y) => 10 + (1 - (y - y0) / (y1 - y0)) * 110;
    let q = `M${X(xs[0]).toFixed(1)} ${Y(ys[0]).toFixed(1)}`; for (let i = 1; i < P.length; i++) q += ` H${X(xs[i]).toFixed(1)} V${Y(ys[i]).toFixed(1)}`;
    return `<section class="nf-card"><div class="nf-h"><b>Lectura de líneas</b><small>abrió → ahora</small></div>${f(nm(g.a), A, Z)}${f(nm(g.b), 1 - A, 1 - Z)}<div class="nf-note" style="text-align:left">${Math.abs(d) < 0.01 ? "Casi no se ha movido." : `El mercado ahora ve mejor a <b>${e(nm(d > 0 ? g.a : g.b))}</b>: entró dinero a su favor.`}${mv}</div></section>
      <section class="nf-card"><div class="nf-h"><b>IA contra el mercado</b><small>nuestro %</small></div>${v(`${e(nm(w ? g.a : g.b))} gana`, w ? m.p : 1 - m.p, lado(K.win, w), "win")}${v(`1er set: ${e(nm(s ? g.a : g.b))}`, s ? m.s1 : 1 - m.s1, lado((K.set || {})[1], s), "set")}${HC ? v(HC.v, HC.p, HC.k, "sp") : ""}${v(`${o ? "Más" : "Menos"} de ${r1(m.L)} juegos`, o ? m.pO : 1 - m.pO, lado(m.kt, o), "total")}</section>
      <section class="nf-card"><div class="nf-h"><b>Movimiento</b><small>% de ${e(nm(g.a))}</small></div><svg class="nf-chart" viewBox="0 0 340 140" role="img" aria-label="Movimiento del precio en Kalshi"><path d="${q}" fill="none" stroke="${d > 0 ? "#15803D" : d < 0 ? "#B91C1C" : "#5B6472"}" stroke-width="2.5" stroke-linejoin="round"/><text x="2" y="${Y(y1 - 3) + 4}" font-size="10" fill="#5B6472">${y1 - 3}%</text>${y1 - y0 > 6 ? `<text x="2" y="${Y(y0 + 3) + 4}" font-size="10" fill="#5B6472">${y0 + 3}%</text>` : ""}<text x="34" y="136" font-size="10" fill="#5B6472">abrió</text><text x="328" y="136" font-size="10" fill="#5B6472" text-anchor="end">ahora</text></svg></section>`;
  }

  // ---------------------------------------------------------------- pantalla
  function render() {
    const el = $("#tenView"); if (!el || !D) return; fotos(); const T = torneos(); if (!T.some((t) => t.k === st.tor)) { st.tor = (T.find((t) => t.v) || T[0] || {}).k || null; elige(); }
    const g = game(), L = delTor(), t = T.find((x) => x.k === st.tor), nV = D.games.filter((x) => x.state === "in").length, varios = (x) => T.filter((q) => q.nm === x.nm).length > 1, tn = (x) => e(x.nm) + (varios(x) ? ` · ${x.tour === "atp" ? "hombres" : "mujeres"}` : "");
    $("#updatedTen").textContent = `Tenis · ${D.games.length} partido${D.games.length === 1 ? "" : "s"}${nV ? ` · ${nV} en vivo` : ""}`;
    const nav = `<div class="nf-nav" role="group" aria-label="Secciones Tenis">${[["live", `${nV ? '<i class="nf-dot"></i>' : ""}En vivo`], ["ia", "Análisis IA"], ["odds", "Odds"]].map(([k, l]) => `<button data-nt="${k}" aria-pressed="${st.tab === k}">${l}</button>`).join("")}</div>`;
    const tag = (x) => (x.state === "in" ? `Vivo ${setsDe((x.s || []).filter(FIN)).join("–")}` : x.state === "post" ? (limpio(x) ? setsDe(x.s).join("–") : "Retiro") : cuando(x)), grp = (n, f) => { const a = L.filter(f); return a.length ? `<optgroup label="${n}">${a.map((x) => `<option value="${x.id}" data-t="${e(tag(x))}"${g && x.id === g.id ? " selected" : ""}>${e(ap(x.a))} vs ${e(ap(x.b))}${g && x.id === g.id ? "" : ` · ${e(tag(x))}`}</option>`).join("")}</optgroup>` : ""; };
    const fila = enCal() || !T.length ? "" : `<div class="ftsel"><button class="ftb" data-tl="1" aria-expanded="${st.lista}" aria-label="Torneo: ${t ? tn(t) : ""}">${cancha(t && t.sup)}</button><label class="sr" for="tnG">Partido</label><div class="nf-gsel"><select id="tnG">${grp("En vivo", (x) => x.state === "in")}${grp("Próximos", (x) => x.state === "pre")}${grp("Terminados", (x) => x.state === "post")}</select></div>
      ${st.lista ? `<div class="ftpop" role="menu">${T.map((x) => `<button role="menuitem" data-ti="${e(x.k)}" class="${x.k === st.tor ? "on" : ""}">${cancha(x.sup, 30)}<b>${tn(x)}</b><small class="${x.v ? "vv" : ""}">${x.v ? "en vivo" : x.n || ""}</small></button>`).join("")}</div>` : ""}</div>`;
    const src = (n, u) => { const m = u ? (Date.now() - Date.parse(u)) / 6e4 : null; return `<div class="src"><span><i class="${m == null ? "na" : m > 60 ? "lo" : m > 30 ? "md" : "ok"}"></i>${n}</span><b>${u ? new Date(u).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "—"}</b></div>`; };
    const sub = st.tab === "ia" ? seg("ts", [["partido", "Partido"], ["cal", "Calendario"]], st.sec) : "", cab = g && t && !enCal() && st.tab === "ia" ? `<div class="tnh">${tn(t)} · ${e(ronda(g.ronda))}${g.bo === 5 ? " · a 5 sets" : ""}</div>` : "";
    const body = enCal() ? calView() : !g ? empty("<b>No hay partidos en los próximos días.</b><br>Aparecen solos cuando empieza un torneo.") : st.tab === "ia" ? partido(g) : st.tab === "live" ? liveView(g) : oddsView(g);
    el.innerHTML = `<div class="nf"><div class="srcs"><div class="srow">${src("Datos ESPN", D.updated)}${src("Kalshi", D.kalshiUpdated)}</div></div>${nav}${fila}${sub}${cab}${body}<p class="nf-note">Son estimaciones, no garantías. Apuesta con responsabilidad.</p><p class="nf-note ftcred">Nivel de los jugadores: resultados de Jeff Sackmann / Tennis Abstract (CC BY-NC-SA 4.0) y ESPN${g && creditos(enCal() ? ((dia[st.cDay] || {}).games || {})[st.cGid] || g : g) ? "<br>" + creditos(enCal() ? ((dia[st.cDay] || {}).games || {})[st.cGid] || g : g) : ""}</p></div>`;
    const each = (q, f) => el.querySelectorAll(q).forEach((b) => b.addEventListener("click", () => { f(b.dataset); render(); })), arr = () => setTimeout(() => window.scrollTo(0, 0));
    each("[data-nt]", (d) => { st.tab = d.nt; st.lista = false; const x = game(); if (d.nt === "live" && x && !st.manual && x.state !== "in") { const v = torneos().find((q) => q.v); if (v && !delTor().some((q) => q.state === "in")) st.tor = v.k; elige(); } }); each("[data-ts]", (d) => { st.sec = d.ts; st.cGid = null; });
    each("[data-tl]", () => { st.lista = !st.lista; }); each("[data-ti]", (d) => { st.tor = d.ti; st.lista = false; st.manual = false; elige(); }); each("[data-cgid]", (d) => { st.cGid = d.cgid; arr(); }); each("[data-cback]", () => { st.cGid = null; arr(); });
    each("[data-rdd]", (d) => { st.cDay = +d.rdd; }); each("[data-rdm]", (d) => { const S = st.cS; let y = Math.floor(S.rdYm / 100), q = S.rdYm % 100 + +d.rdm; if (q < 1) { q = 12; y--; } if (q > 12) { q = 1; y++; } S.rdMes = y * 100 + q; });
    const s = $("#tnG", el); if (s) s.addEventListener("change", () => { st.gid = s.value; st.manual = true; st.lista = false; s.blur(); render(); });
  }
  const TEN = { start, stop: () => { on = false; }, logo: LOGO };
  if (typeof window !== "undefined") window.TEN = TEN;
})();
