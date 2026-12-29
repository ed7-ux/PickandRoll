"""Pick&Roll · fórmula de la NHL. Sin librerías: la usan GitHub y la VPS (js/nhl.js tiene la misma cuenta).

Medida con 22,533 partidos (2009-2026), siempre con partidos que no había visto:
  - antes del partido: ganador 60.8% mezclada con el casino (casino solo 60.7%, nuestra sola 59.2%)
  - 1er descanso: ganador 68% · 2º descanso: 79%; cuando dice 75% gana 76%
Cómo funciona: goles esperados de cada equipo (ataque y defensa en goles y en tiros) y el marcador se recorre minuto a minuto:
quién anota según cómo va el partido, y en los últimos minutos quien pierde saca al portero.
"""
import json, math, os
from datetime import date

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nhl_params.json"), encoding="utf-8") as _f:
    PAR = json.load(_f)
C, F, OT = PAR["c"], PAR["f"], PAR["ot"]
BK = [0, 1200, 2400, 3000, 3300, 3420, 3480, 3540, 3600]       # tramos del partido (segundos)
N = 13                                                          # goles por equipo que se siguen (0 a 12)
KG, KS, ARRASTRE = .015, .03, .8                                # cuánto aprende de cada partido y cuánto pasa a la otra temporada
W_APP = .25                                                     # nuestra parte antes del partido; el resto es el casino
W_VIVO = .3                                                     # y en vivo contra Kalshi, como en las otras ligas
SD_T, SD_M = 2.35, 2.6


def Phi(z):
    return .5 * (1 + math.erf(z / math.sqrt(2)))


def inv(p):
    p, a, b = max(.02, min(.98, p)), -3.0, 3.0
    for _ in range(40):
        m = (a + b) / 2
        a, b = (m, b) if Phi(m) < p else (a, m)
    return (a + b) / 2


logit = lambda p: math.log(max(1e-4, min(1 - 1e-4, p)) / (1 - max(1e-4, min(1 - 1e-4, p))))  # noqa: E731
expit = lambda x: 1 / (1 + math.exp(-x))  # noqa: E731


# ---------------------------------------------------------------- fuerza de los equipos
def equipo(R, t):
    return R["teams"].setdefault(t, [0.0, 0.0, 0.0, 0.0, None])   # ataque goles, defensa goles, ataque tiros, defensa tiros, último partido


def cambia_temporada(R, temp):
    if R["temporada"] != temp:
        R["temporada"] = temp
        for x in R["teams"].values():
            x[:4] = [round(v * ARRASTRE, 4) for v in x[:4]]; x[4] = None


def ayer(x, dia):
    try:
        return (date.fromisoformat(dia) - date.fromisoformat(x[4])).days == 1
    except (TypeError, ValueError):
        return False


def esperado(R, h, a, dia):
    """Goles esperados (local, visita) solo con nuestras estadísticas."""
    H, A, (g, s) = equipo(R, h), equipo(R, a), R["mu"]; bh, ba = ayer(H, dia), ayer(A, dia)
    lam = lambda loc, o, d, bo, bd: g * math.exp(C[0] + C[1] * loc + C[2] * o[0] / g + C[3] * d[1] / g + C[4] * o[2] / s + C[5] * d[3] / s + C[6] * bo + C[7] * bd)  # noqa: E731
    return lam(1, H, A, bh, ba), lam(0, A, H, ba, bh)


def aprende(R, h, a, gh, ga, sh, sa, dia):
    """gh, ga: goles sin contar portería vacía ni prórroga · sh, sa: tiros a puerta."""
    H, A, mu = equipo(R, h), equipo(R, a), R["mu"]
    for o, d, g, s, loc in ((H, A, gh, sh, 1), (A, H, ga, sa, -1)):
        e = g - (mu[0] + .12 * loc + o[0] + d[1]); o[0] = round(o[0] + KG * e, 4); d[1] = round(d[1] + KG * e, 4)
        e = s - (mu[1] + .7 * loc + o[2] + d[3]); o[2] = round(o[2] + KS * e, 4); d[3] = round(d[3] + KS * e, 4)
    mu[0] = round(mu[0] + .003 * ((gh + ga) / 2 - mu[0]), 4); mu[1] = round(mu[1] + .003 * ((sh + sa) / 2 - mu[1]), 4)
    H[4] = A[4] = dia


# ---------------------------------------------------------------- el partido minuto a minuto
def marcador(lh, la, h0=0, a0=0, t0=0, t1=3600):
    """{(local, visita): probabilidad} en el segundo t1, empezando h0-a0 en el segundo t0."""
    P = {(min(h0, N - 1), min(a0, N - 1)): 1.0}; t = t0
    while t < t1:
        dt = min(60 if t < 3300 else 20, t1 - t); k = next(i for i in range(8) if t < BK[i + 1]); f = F[k]; Q = {}
        ph = [lh * f[i] * dt / 3600 for i in range(7)]; pa = [la * f[6 - i] * dt / 3600 for i in range(7)]
        for (h, a), p in P.items():
            i = max(-3, min(3, h - a)) + 3; x, y = p * ph[i], p * pa[i]
            Q[h, a] = Q.get((h, a), 0.0) + p - x - y
            u, w = (min(h + 1, N - 1), a), (h, min(a + 1, N - 1)); Q[u] = Q.get(u, 0.0) + x; Q[w] = Q.get(w, 0.0) + y
        P = Q; t += dt
    return P


def gana_ot(lh, la):
    return max(.2, min(.8, .5 + OT[0] + OT[1] * (lh - la) / (lh + la)))


def final(lh, la, h0=0, a0=0, t0=0):
    """{(local, visita): p} ya con prórroga (el que gana suma 1) y la probabilidad de que haya prórroga."""
    P = marcador(lh, la, h0, a0, t0); w, e, Q = gana_ot(lh, la), 0.0, {}
    for (h, a), p in P.items():
        if h != a:
            Q[h, a] = Q.get((h, a), 0.0) + p
        else:
            e += p; Q[h + 1, a] = Q.get((h + 1, a), 0.0) + p * w; Q[h, a + 1] = Q.get((h, a + 1), 0.0) + p * (1 - w)
    return Q, e


def gana(Q):
    return sum(p for (h, a), p in Q.items() if h > a)


def p_mas(Q, x):
    s, e = 0.0, 0.0
    for (h, a), p in Q.items():
        if h + a > x:
            s += p
        elif h + a == x:
            e += p
    return s / (1 - e) if e < 1 else .5


def p_local_por(Q, x):
    """P(el local gana por más de x)."""
    return sum(p for (h, a), p in Q.items() if h - a > x)


def medias(Q):
    return sum(p * (h + a) for (h, a), p in Q.items()), sum(p * (h - a) for (h, a), p in Q.items())


def busca(pw, tot=None, po=.5, E=None):
    """Goles (local, visita) que dan ese % de ganador y ese total (línea y % de Más, o la media E)."""
    S, x = (E or tot or 6.0) * .94, logit(pw) * .45
    for _ in range(9):
        lh, la = S * expit(x), S * expit(-x); Q, _e = final(lh, la)
        S *= (E / medias(Q)[0]) if E else math.exp((logit(po) - logit(p_mas(Q, tot))) * .13); S = max(3.0, min(11.0, S))
        x += (logit(pw) - logit(gana(Q))) * .45
    return S * expit(x), S * expit(-x)


def justo(a, b):
    return (1 / a) / (1 / a + 1 / b) if a and b else None


def analiza(R, h, a, dia, L):
    """Análisis de antes del partido con las líneas L de DraftKings."""
    lh, la = esperado(R, h, a, dia); Q, _ = final(lh, la); pa, Ta = gana(Q), medias(Q)[0]
    pm, tot = justo(L.get("mlHome"), L.get("mlAway")), L.get("total")
    pw = expit(W_APP * logit(pa) + (1 - W_APP) * logit(pm)) if pm else pa
    if tot is not None:
        c1, c2 = busca(pm or pa, tot, justo(L.get("over"), L.get("under")) or .5); Tc = medias(final(c1, c2)[0])[0]
    else:
        Tc = Ta
    lh, la = busca(pw, E=W_APP * Ta + (1 - W_APP) * Tc)
    return dict(resumen(lh, la, L), sola=[round(pa, 3), round(Ta, 2)])


def resumen(lh, la, L):
    Q, e = final(lh, la); T, M = medias(Q); tot, S = L.get("total"), L.get("spreadHome"); r = lambda x: round(x, 3)  # noqa: E731
    per = []
    for i in range(3):                                           # goles y quién gana cada periodo
        A = marcador(lh, la, 0, 0, 0, 1200 * i) if i else {(0, 0): 1.0}; w, g = [0.0] * 3, [0.0, 0.0]
        for (h, a), p in sorted(A.items(), key=lambda z: -z[1])[:12]:
            for (h2, a2), q in marcador(lh, la, h, a, 1200 * i, 1200 * (i + 1)).items():
                d = (h2 - h) - (a2 - a); w[0 if d > 0 else 1 if d == 0 else 2] += p * q; g[0] += p * q * (h2 - h); g[1] += p * q * (a2 - a)
        s = sum(w); per.append({"w": [r(x / s) for x in w], "g": [round(x / s, 2) for x in g]})
    return {"lh": round(lh, 4), "la": round(la, 4), "exp": round(T, 2), "margin": round(M, 2), "pWinHome": r(gana(Q)), "ot": r(e), "per": per,
            "total": tot, "pOver": r(p_mas(Q, tot)) if tot is not None else None, "spreadHome": S, "pCoverHome": r(p_local_por(Q, -S)) if S is not None else None}


def lineas(K, home):
    """Línea principal de Kalshi, la más pareja: (total, p de Más), (x: local por más de x, p)."""
    ok = lambda r, i: len(r) <= i or r[i] is None or r[i] >= 50  # noqa: E731
    T = K.get("total") or []; S = [(r[1], r[2]) if r[0] == home else (-r[1], round(1 - r[2], 3)) for r in K.get("spread") or [] if ok(r, 3)]
    T = [r for r in T if ok(r, 2)] or T
    return min(T, key=lambda r: abs(r[1] - .5), default=None), min(S, key=lambda r: abs(r[1] - .5), default=None)


def descanso(m, home, away, h0, a0, per, K, L):
    """Análisis en el descanso después del periodo `per` (1 o 2). m: análisis de antes; K: Kalshi en vivo; L: líneas de antes."""
    K = K or {}; Q, e = final(m["lh"], m["la"], h0, a0, 1200 * per); mz = lambda p, k: W_VIVO * p + (1 - W_VIVO) * k  # noqa: E731
    t, s = lineas(K, home); kw = (K.get("win") or {}).get(home)
    if t and abs(t[1] - .5) > .3:
        t = None
    if s and abs(s[1] - .5) > .3:
        s = None
    xt = t[0] if t else max(L.get("total") or 5.5, h0 + a0 + .5); xs = s[0] if s else -(L.get("spreadHome") if L.get("spreadHome") is not None else -1.5)
    pw = mz(gana(Q), kw) if kw else gana(Q); po = mz(p_mas(Q, xt), t[1]) if t else p_mas(Q, xt); pc = mz(p_local_por(Q, xs), s[1]) if s else p_local_por(Q, xs)
    # El hándicap nunca contradice al ganador: quien lo pasa por más de 0 no puede tener más % que ganar
    pc = min(pc, pw) if xs > 0 else max(pc, pw) if xs < 0 else pc
    T, M = medias(Q)
    if t:
        T = max(h0 + a0, W_VIVO * T + (1 - W_VIVO) * (t[0] + inv(t[1]) * SD_T * math.sqrt((3 - per) / 3)))
    if s:
        M = W_VIVO * M + (1 - W_VIVO) * (s[0] + inv(s[1]) * SD_M * math.sqrt((3 - per) / 3))
    val = None
    def tv(o, p, kp, vol):
        nonlocal val
        if (vol is None or vol >= 1000) and 0 < kp < 1 and 1.7 <= 1 / kp <= 2.2 and .03 <= p - kp <= .12 and (not val or p - kp > val["p"] - val["kp"]):
            val = dict(o, p=round(p, 3), kp=round(kp, 3), odds=round(1 / kp, 2))
    for r in K.get("total") or []:
        o = po >= .5; p, k = mz(p_mas(Q, r[0]), r[1]), r[1]; tv({"k": "T", "o": o, "x": r[0]}, p if o else 1 - p, k if o else 1 - k, r[2] if len(r) > 2 else None)
    for r in K.get("spread") or []:
        if r[0] not in (home, away):
            continue
        x, k = (r[1], r[2]) if r[0] == home else (-r[1], 1 - r[2]); p, o = mz(p_local_por(Q, x), k), pc >= .5
        tv({"k": "H", "tm": home if o else away, "x": -x if o else x}, p if o else 1 - p, k if o else 1 - k, r[3] if len(r) > 3 else None)
    if kw:
        tv({"k": "G", "tm": home if pw >= .5 else away}, max(pw, 1 - pw), kw if pw >= .5 else 1 - kw, None)
    r3 = lambda x: round(x, 3)  # noqa: E731
    return {"h": h0, "a": a0, "T": round(T, 2), "M": round(M, 2), "ot": r3(e), "val": val, "k": bool(t or s or kw), "kw": kw,
            "win": [home if pw >= .5 else away, r3(max(pw, 1 - pw))], "tot": [xt, "o" if po >= .5 else "u", r3(max(po, 1 - po))],
            "sp": [home if pc >= .5 else away, -xs if pc >= .5 else xs, r3(max(pc, 1 - pc))],
            "kp": [r3(kw if pw >= .5 else 1 - kw) if kw else None, r3(s[1] if pc >= .5 else 1 - s[1]) if s else None, r3(t[1] if po >= .5 else 1 - t[1]) if t else None]}
