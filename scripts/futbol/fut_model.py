"""Pick&Roll · Fútbol: la fórmula. Python puro, sin dependencias.

Partido: goles esperados de cada equipo (85% lo que dice la cuota, 15% la fuerza de los equipos) y de ahí salen gana/empate, total y ambos anotan.
Jugador: tiros por 90 minutos (mezclados con los de su posición cuando ha jugado poco) × lo que se espera que tire su equipo hoy × minutos esperados.
Medido con 1,827 partidos de Premier, Championship y Portugal (ago 2025 - dic 2026), siempre usando solo lo que se sabía antes de cada partido.
"""
import math

W_APP = .15                                                    # peso de la fuerza de los equipos frente a la cuota
RHO = -.05                                                     # los empates 0-0 y 1-1 salen un poco más de lo que dice la cuenta simple
BASE = {"g": (1.5, 1.25), "s": (13.5, 11.5), "t": (4.6, 3.8), "c": (5.3, 4.5)}      # goles, tiros, a puerta, esquinas: local y visita
STAT = {"s": "totalShots", "t": "shotsOnTarget", "g": "totalGoals"}
KO, DEC_E = 12, .98                                            # equipos: partidos «de media» que se suman y cuánto pesa cada partido viejo
KJ, DEC_J = {"s": 4, "t": 14, "g": 22}, .985                   # jugadores: igual, en partidos de 90 minutos
DISP = {"s": 8., "t": 8., "g": 8.}                              # qué tanto varía de un partido a otro
CAL = {'s': {1: (-0.028, 0.989), 2: (-0.031, 0.978), 3: (-0.097, 0.967), 4: (-0.302, 0.93), 5: (-0.37, 0.947)}, 't': {1: (-0.041, 1.005), 2: (-0.096, 0.985), 3: (-0.253, 0.99)}, 'g': {1: (-0.126, 0.958), 2: (-0.027, 1.026)}}                            # ajuste fino del % por línea (a, b), medido en el estudio
FRAC = [0.0, 0.0042, 0.0115, 0.0194, 0.0284, 0.0399, 0.0486, 0.0579, 0.0674, 0.0782, 0.0869, 0.0964, 0.1077, 0.1176, 0.1266, 0.1359, 0.1434, 0.1541, 0.1635, 0.1726, 0.1803, 0.1894, 0.1988, 0.2059, 0.2162, 0.2254, 0.2343, 0.2418, 0.2501, 0.2597, 0.267, 0.2769, 0.2884, 0.2972, 0.3085, 0.319, 0.3307, 0.341, 0.3523, 0.3597, 0.3696, 0.3785, 0.39, 0.3995, 0.4083, 0.4485, 0.4567, 0.467, 0.4797, 0.4922, 0.5057, 0.5174, 0.5271, 0.5374, 0.5513, 0.5626, 0.5729, 0.5848, 0.5961, 0.6068, 0.6199, 0.633, 0.6445, 0.6546, 0.664, 0.6731, 0.6838, 0.6965, 0.707, 0.7183, 0.7296, 0.7387, 0.7479, 0.757, 0.7663, 0.776, 0.7877, 0.7969, 0.8102, 0.8203, 0.8288, 0.8387, 0.8508, 0.8603, 0.8713, 0.881, 0.8901, 0.8984, 0.9105, 0.9179, 1.0]                                            # parte de los goles que ya cayó en cada minuto
ROJA = (.68, 1.12)                                             # con uno menos: lo que baja su gol y lo que sube el del rival
VENTAJA = {-3: 1.03, -2: 1.07, -1: 1.13, 0: 1.0, 1: 1.0, 2: .96, 3: .98}      # 2º tiempo: cuánto más (o menos) mete un equipo según su ventaja al descanso (4,433 partidos)
MAXG = 10


def pos(p):
    q = (p or "SUB").upper()
    if q == "SUB":
        return None
    if q.startswith("G"):
        return "G"
    if q.startswith("AM"):
        return "A"
    if q.startswith(("CD", "SW")) or "B" in q or q == "D":
        return "D"
    return "F" if "F" in q or q.startswith("S") or q in ("LW", "RW") else "M"


def nuevo():
    return {"hasta": "", "hechos": [], "H": {}, "E": {}, "pp": {}, "J": {}}


# ---------------------------------------------------------------- equipos
def liga(R, k):
    h, a, n = R["H"].get(k, (0, 0, 0)); b = BASE[k]
    return (h + b[0] * 40) / (n + 40), (a + b[1] * 40) / (n + 40)


def fuerza(R, t, k, j):
    """j = 0 lo que hace, 1 lo que le hacen (1 = igual que la media)"""
    e = (R["E"].get(t) or {}).get(k) or (0, 0, 0)
    return (e[j] + KO) / (e[2] + KO)


def espera(R, h, a, k):
    lh, la = liga(R, k)
    return lh * fuerza(R, h, k, 0) * fuerza(R, a, k, 1), la * fuerza(R, a, k, 0) * fuerza(R, h, k, 1)


# ---------------------------------------------------------------- jugadores
def nb(mu, r, n):
    """P(n o más) con media mu"""
    p = r / (r + mu); c, t = 0.0, p ** r
    for k in range(n):
        c += t; t *= (k + r) / (k + 1) * (1 - p)
    return max(.001, min(.995, 1 - c))


def logit(p):
    return math.log(p / (1 - p))


def tasa(R, i, q, k):
    m, x = R["pp"].get(q, {}).get("m", 0), R["pp"].get(q, {}).get(k, 0); base = x / m if m > 20 else {"s": 1.2, "t": .4, "g": .12}[k]
    j = R["J"].get(i) or {}
    return (j.get(k, 0) + KJ[k] * base) / (j.get("m", 0) + KJ[k])


def minutos(R, i):
    j = R["J"].get(i) or {}
    return (j.get("mt", 0) + 80 * 4) / (j.get("nt", 0) + 4)


def jugador(R, g_h, g_a, local, i, q, k, mins=None, mus=None):
    """Media esperada de tiros (s), tiros a puerta (t) o goles (g). mus: lo que se espera de cada equipo hoy en k (si no, la fuerza)."""
    t = g_h if local else g_a; e = (mus or espera(R, g_h, g_a, k))[0 if local else 1]; lh, la = liga(R, k)
    return tasa(R, i, q, k) * (minutos(R, i) if mins is None else mins) / 90 * e / ((lh + la) / 2 * fuerza(R, t, k, 0))


def p_mas(mu, k, n):
    """% de n o más, ya con el ajuste fino"""
    p = nb(mu, DISP[k], n); a, b = CAL[k].get(n) or CAL[k].get("x") or (0, 1)
    return max(.001, min(.985, 1 / (1 + math.exp(-(a + b * logit(p))))))


# ---------------------------------------------------------------- goles
def po(m, k):
    return math.exp(-m) * m ** k / math.factorial(k)


def tabla(mh, ma, h0=0, a0=0):
    """{(local, visita): prob} del marcador final"""
    H, A = [po(mh, k) for k in range(MAXG)], [po(ma, k) for k in range(MAXG)]; T = {}
    for x in range(MAXG):
        for y in range(MAXG):
            c = 1.0
            if h0 == a0 == 0 and x < 2 and y < 2:
                c = 1 - mh * ma * RHO if x == y == 0 else 1 + mh * RHO if (x, y) == (0, 1) else 1 + ma * RHO if (x, y) == (1, 0) else 1 - RHO
            T[(h0 + x, a0 + y)] = H[x] * A[y] * max(.1, c)
    s = sum(T.values())
    return {k: v / s for k, v in T.items()}


def tres(T):
    return [sum(p for (h, a), p in T.items() if h > a), sum(p for (h, a), p in T.items() if h == a), sum(p for (h, a), p in T.items() if h < a)]


def mas(T, L):
    s, e = sum(p for (h, a), p in T.items() if h + a > L), sum(p for (h, a), p in T.items() if h + a == L)
    return s / (1 - e) if e < 1 else .5


def ambos(T):
    return sum(p for (h, a), p in T.items() if h and a)


def limpia(o):
    """Probabilidades sin la ganancia de la casa"""
    if not o or not all(o):
        return None
    s = sum(1 / x for x in o)
    return [1 / x / s for x in o]


def del_mercado(p3, L, pm):
    """Goles esperados de cada equipo que explican la cuota de gana/empate/pierde y la del total"""
    a, b = math.log(1.4), math.log(1.2)
    def f(a, b):
        T = tabla(math.exp(a), math.exp(b)); q = tres(T); r = [q[0] - p3[0], q[2] - p3[2]]
        if pm is not None:
            r.append(mas(T, L) - pm)
        return r
    for _ in range(12):
        r = f(a, b); d = 1e-3; ra, rb = f(a + d, b), f(a, b + d); ja, jb = [(x - y) / d for x, y in zip(ra, r)], [(x - y) / d for x, y in zip(rb, r)]
        A, B, C = sum(x * x for x in ja) + 1e-6, sum(x * y for x, y in zip(ja, jb)), sum(x * x for x in jb) + 1e-6; u, v = sum(x * y for x, y in zip(ja, r)), sum(x * y for x, y in zip(jb, r)); D = A * C - B * B
        da, db = (C * u - B * v) / D, (A * v - B * u) / D; a -= max(-.5, min(.5, da)); b -= max(-.5, min(.5, db)); a, b = max(-3, min(1.7, a)), max(-3, min(1.7, b))
        if abs(da) + abs(db) < 1e-5:
            break
    return math.exp(a), math.exp(b)


def poisson_mas(m, L):
    s = sum(po(m, k) for k in range(int(L) + 1 if L % 1 else int(L))); e = 0 if L % 1 else po(m, int(L))
    return (1 - s - e) / (1 - e)


def esperado(T, w, o, L, b):
    """Marcador más probable que cumple ganador (0/1/2), total (Más o Menos de L) y, si se puede, ambos anotan. (local, visita, se pudo)"""
    ok = lambda h, a: (0 if h > a else 1 if h == a else 2) == w and (L is None or (h + a > L) == o)  # noqa: E731
    for con in (True, False):
        c = [(p, k) for k, p in T.items() if ok(*k) and (not con or (min(k) > 0) == b)]
        if c:
            return (*max(c)[1], con)
    return (*max((p, k) for k, p in T.items() if (0 if k[0] > k[1] else 1 if k[0] == k[1] else 2) == w)[1], False)


def por_tiros(g, n):
    """Cuánto más (o menos) mete en el 2º tiempo según sus tiros del 1º. g: goles que se esperaban de él en el 1er tiempo; n: sus tiros.
    Medido en 5,233 partidos (validación cruzada, z = 3.1): al que tiró muy poco le esperaba .89 goles y metió .74; con esto, .77. La calidad de cada tiro y los goles no agregan nada más."""
    return 1.0 if n is None else ((n + 4) / (g * 9.3 + 4)) ** .25


def descanso(m, sh, sa, ro=(0, 0), K=None, ti=(None, None)):
    """Análisis al medio tiempo. m: análisis de antes; ro: rojas de cada equipo; K: Kalshi en vivo. Kalshi pesa 70%, como en las otras ligas.
    rh y ra son los goles que faltan de cada equipo: de ahí sale todo lo que enseña la tarjeta, así nada se contradice.
    Medido con 4,433 partidos sin Kalshi: total de cada equipo dice 60% y acierta 60%, dice 80% y acierta 80%."""
    K = K or {}; q = quedan(45, *ro); d = max(-3, min(3, sh - sa)); rh, ra = max(.02, m["mh"] * q[0] * VENTAJA[d] * por_tiros(m["mh"] * FRAC[45], ti[0])), max(.02, m["ma"] * q[1] * VENTAJA[-d] * por_tiros(m["ma"] * FRAC[45], ti[1])); T = tabla(rh, ra, sh, sa); van = sh + sa
    t = min((r for r in K.get("total") or [] if r[0] > van and abs(r[1] - .5) < .35), key=lambda r: abs(r[1] - .5), default=None); L = t[0] if t else min((van + .5 + i for i in range(5)), key=lambda x: abs(mas(T, x) - .5)); w = K.get("win")
    if w or t:                                                 # los goles que faltan que mejor explican la mezcla
        p3 = [.3 * x + .7 * y for x, y in zip(tres(T), w)] if w else tres(T); pm = .3 * mas(T, L) + .7 * t[1] if t else mas(T, L); a, b = math.log(rh), math.log(ra)
        def f(a, b):
            T = tabla(math.exp(a), math.exp(b), sh, sa); q = tres(T)
            return [q[0] - p3[0], q[2] - p3[2], mas(T, L) - pm]
        for _ in range(15):
            r = f(a, b); e = 1e-3; ja, jb = [(x - y) / e for x, y in zip(f(a + e, b), r)], [(x - y) / e for x, y in zip(f(a, b + e), r)]
            A, B, C = sum(x * x for x in ja) + 1e-4, sum(x * y for x, y in zip(ja, jb)), sum(x * x for x in jb) + 1e-4; u, v = sum(x * y for x, y in zip(ja, r)), sum(x * y for x, y in zip(jb, r)); D = A * C - B * B
            a = max(-4, min(1.5, a - max(-.4, min(.4, (C * u - B * v) / D)))); b = max(-4, min(1.5, b - max(-.4, min(.4, (A * v - B * u) / D))))
        rh, ra = math.exp(a), math.exp(b)
    return {"n": 3, "h": sh, "a": sa, "rh": round(rh, 3), "ra": round(ra, 3), "L": L, "k": bool(w or t), "kw": w, "kt": t[1] if t else None, "tl": [r[:2] for r in K.get("total") or [] if r[0] > van]}      # n 3: línea principal del descanso (js/futbol.js, lee)


def analiza(R, h, a, L):
    """Análisis de antes del partido. L: {h, d, a, total, over, under, si, no, cl, cmas, cmenos}"""
    L = L or {}; mh, ma = espera(R, h, a, "g"); p3 = limpia([L.get("h"), L.get("d"), L.get("a")]); pm = limpia([L.get("over"), L.get("under")]) if L.get("total") else None
    if p3:
        kh, ka = del_mercado(p3, L.get("total"), pm[0] if pm else None)
        mh, ma = (math.exp(W_APP * math.log(x) + (1 - W_APP) * math.log(y)) for x, y in ((mh, kh), (ma, ka)))
    T = tabla(mh, ma); q = tres(T); lt = L.get("total") or 2.5; po_, b = round(mas(T, lt), 3), ambos(T); pb = limpia([L.get("si"), L.get("no")])
    if pb:
        b = .4 * b + .6 * pb[0]
    ch, ca = espera(R, h, a, "c"); lc = L.get("cl") or 9.5; pc = poisson_mas(ch + ca, lc); pk = limpia([L.get("cmas"), L.get("cmenos")])
    if pk:
        pc = .4 * pc + .6 * pk[0]
    b = round(b, 3); w = max(range(3), key=lambda i: q[i]); x = esperado(T, w, po_ >= .5, lt, b >= .5)
    if not x[2] and abs(b - .5) < .08:                          # no contradecirse: si el marcador no cabe con «ambos anotan», se queda parejo del otro lado
        b = .499 if b >= .5 else .501; x = esperado(T, w, po_ >= .5, lt, b >= .5)
    r = lambda v: round(v, 3)  # noqa: E731
    return {"mh": round(mh, 3), "ma": round(ma, 3), "p": [r(v) for v in q], "total": lt, "pOver": r(po_), "btts": r(b), "marc": [x[0], x[1]], "cl": lc, "pc": r(pc), "ce": [round(ch, 1), round(ca, 1)]}


def quedan(mn, rh=0, ra=0):
    """(parte de los goles del local que faltan, de la visita), según el minuto y las rojas"""
    f = 1 - FRAC[max(0, min(90, int(mn)))]
    return f * ROJA[0] ** rh * ROJA[1] ** ra, f * ROJA[0] ** ra * ROJA[1] ** rh


# ---------------------------------------------------------------- aprender
def aprende(R, x):
    """x = {id, dia, h, a, g:[h,a], s:[..], t:[..], c:[..], jug:[[equipo, id, nombre, posición, titular, minutos, tiros, a puerta, goles]]}"""
    nuevos = {}
    for k in "gstc":
        v = x.get(k)
        if not v or None in v:
            continue
        lh, la = liga(R, k); h, a = x["h"], x["a"]; dh, da = fuerza(R, a, k, 1), fuerza(R, h, k, 1); oh, oa = fuerza(R, h, k, 0), fuerza(R, a, k, 0)
        for t, hace, le in ((h, v[0] / lh / dh, v[1] / la / oa), (a, v[1] / la / da, v[0] / lh / oh)):
            e = (R["E"].get(t) or {}).get(k) or [0, 0, 0]; nuevos[(t, k)] = [round(e[0] * DEC_E + hace, 4), round(e[1] * DEC_E + le, 4), round(e[2] * DEC_E + 1, 4)]
        n = R["H"].get(k, [0, 0, 0]); R["H"][k] = [n[0] + v[0], n[1] + v[1], n[2] + 1]
    for (t, k), e in nuevos.items():
        R["E"].setdefault(t, {})[k] = e
    for t, i, nom, p, tit, mn, s, tp, g in x["jug"]:
        if mn <= 0:
            continue
        j = R["J"].setdefault(i, {"m": 0, "s": 0, "t": 0, "g": 0, "mt": 0, "nt": 0, "u": []}); q = pos(p) or j.get("q") or "M"
        if pos(p):
            j["q"] = q
        pp = R["pp"].setdefault(q, {"m": 0, "s": 0, "t": 0, "g": 0}); pp["m"] = round(pp["m"] + mn / 90, 3)
        j["m"] = round(j["m"] * DEC_J + mn / 90, 4)
        for k, v in (("s", s), ("t", tp), ("g", g)):
            pp[k] += v; j[k] = round(j[k] * DEC_J + v, 4)
        if tit:
            j["mt"], j["nt"] = round(j["mt"] * .95 + mn, 3), round(j["nt"] * .95 + 1, 4)
        j["n"], j["e"] = nom, t; j["u"] = (j["u"] + [[x["dia"], mn, int(bool(tit)), s, tp, g]])[-10:]
    R["hechos"] = (R["hechos"] + [x["id"]])[-200:]; R["hasta"] = max(R["hasta"], x["dia"])
