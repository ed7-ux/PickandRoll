"""Pick&Roll · Tenis: la fórmula (sin librerías, igual en GitHub y en la VPS).

  1. Nivel de cada jugador (Elo general y por superficie), forma y duelos -> % de ganar el partido. Con Kalshi pesa 80% su precio: así acertó más en 14,400 partidos con cuotas reales.
  2. Ese % se convierte en puntos ganados con el saque; de ahí salen juegos, sets, marcador y total. El nivel del día puede ser mejor o peor (9 casos).
  3. En juego, los sets terminados y los juegos del set actual dicen cuál de esos 9 casos es el de hoy, y de lo que falta sale todo lo demás.
Medida con 18,000 partidos de 2023 a mayo de 2026 que no usó para aprender (tests/test_tenis.py cuida que no se mueva).
"""
import math
from functools import lru_cache

COEF = {"atp": (1.123, .781, .380, .036, .639, .149), "wta": (1.513, .680, .641, .036, 0, 0)}      # Elo, Elo de la superficie, forma, duelos y extra a 5 sets
PAR = {("atp", 3): (.07, 0.), ("atp", 5): (.05, -.04), ("wta", 3): (.07, -.02)}                    # variación del día y ajuste del saque
BASE = {("atp", "H"): .650, ("atp", "C"): .621, ("atp", "G"): .659, ("wta", "H"): .570, ("wta", "C"): .553, ("wta", "G"): .587}      # puntos ganados con el saque
Z = (-4.51274586, -3.20542900, -2.07684798, -1.02325566, 0., 1.02325566, 2.07684798, 3.20542900, 4.51274586)
ZW = (2.2345844e-05, 2.7891413e-03, 4.9916407e-02, 2.4409750e-01, 4.0634921e-01, 2.4409750e-01, 4.9916407e-02, 2.7891413e-03, 2.2345844e-05)
FIN = {(6, k) for k in range(5)} | {(7, 5), (7, 6)}; FIN |= {(b, a) for a, b in FIN}


def juego(p):
    """P(gana su juego de saque) si gana p de los puntos"""
    q = 1 - p; return p ** 4 * (1 + 4 * q + 10 * q * q) + 20 * (p * q) ** 3 * p * p / (1 - 2 * p * q)


@lru_cache(4096)
def muerte(pa, pb):
    """P(A gana el tie-break) sacando primero"""
    T = {}
    for s in range(12, -1, -1):
        for a in range(max(0, s - 6), min(6, s) + 1):
            b = s - a
            if a == 6 and b == 6:
                x, y = pa * (1 - pb), (1 - pa) * pb; T[a, b] = x / (x + y); continue
            p = pa if (s + 1) // 2 % 2 == 0 else 1 - pb
            T[a, b] = p * (1 if a + 1 == 7 else T[a + 1, b]) + (1 - p) * (0 if b + 1 == 7 else T[a, b + 1])
    return T[0, 0]


@lru_cache(20000)
def set_(pa, pb, ini=(0, 0), prox=None):
    """({marcador: prob}, P(pasar por ini desde 0-0)). prox: quién saca el siguiente juego (0 A, 1 B); si no se sabe, promedio de los dos casos, según qué tan probable era llegar así."""
    ha, hb = juego(pa), juego(pb); t = (muerte(pa, pb) + 1 - muerte(pb, pa)) / 2; R, llegar = {}, 0
    for s0 in (0, 1) if prox is None else ((sum(ini) + prox) % 2,):
        def corre(P, hasta=None):
            out = {}
            while P:
                N = {}
                for (a, b), v in P.items():
                    if (a, b) == hasta or (a, b) in FIN:
                        out[a, b] = out.get((a, b), 0) + v; continue
                    if (a, b) == (6, 6):
                        w = t
                    else:
                        w = ha if (a + b + s0) % 2 == 0 else 1 - hb
                    N[a + 1, b] = N.get((a + 1, b), 0) + v * w; N[a, b + 1] = N.get((a, b + 1), 0) + v * (1 - w)
                P = N
            return out
        l = 1. if ini == (0, 0) else corre({(0, 0): 1.}, ini).get(ini, 0); llegar += l / 2
        for k, v in corre({ini: l / 2}).items():
            R[k] = R.get(k, 0) + v
    return ({k: v / llegar for k, v in R.items()} if llegar > 1e-12 else R), llegar


def saque(S, x):
    c = lambda v: round(max(.3, min(.92, v)), 3)  # noqa: E731
    return c((S + x) / 2), c((S - x) / 2)


def partido_p(s, need, wa=0, wb=0):
    """P(A gana el partido) si gana cada set con s"""
    if wa == need:
        return 1.
    if wb == need:
        return 0.
    return s * partido_p(s, need, wa + 1, wb) + (1 - s) * partido_p(s, need, wa, wb + 1)


def gana_set(D):
    return sum(v for (a, b), v in D.items() if a > b)


def previo(p, S, bo, tour):
    """Diferencia media de saque que da la probabilidad p de ganar el partido"""
    sd = PAR[tour, bo][0]; lo, hi, need = -.42, .42, bo // 2 + 1; p = max(.02, min(.98, p))
    for _ in range(13):
        m = (lo + hi) / 2; v = sum(w * partido_p(gana_set(set_(*saque(S, m + sd * z))[0]), need) for z, w in zip(Z, ZW))
        lo, hi = (m, hi) if v < p else (lo, m)
    return (lo + hi) / 2


def estado(m, S, bo, tour, sets=(), van=(0, 0), meta=None, solo=False, peso=.7, prox=None):
    """Todo lo que sale de un partido en ese punto. sets: terminados [(a, b)]; van: juegos del set actual. prox: quién saca el siguiente juego (al final de un set pesa mucho). meta: precio de Kalshi para ganar el partido (pesa 70%, o lo que diga peso).
    {p, ps: P(A gana este set), D: marcadores de este set, tot: {juegos finales: prob}, dif: {juegos de A menos los de B: prob}, fin: {(sets a, sets b): prob}, exp}"""
    sd, need = PAR[tour, bo][0], bo // 2 + 1; wa = sum(a > b for a, b in sets); wb = len(sets) - wa; ya = sum(map(sum, sets))

    def nodos(mm):
        N = []
        for z, w in zip(Z, ZW):
            pa, pb = saque(S, mm + sd * z); D0 = set_(pa, pb)[0]; D, l = set_(pa, pb, tuple(van), prox); w *= l
            for s in sets:
                w *= D0.get(tuple(s), 1e-9)
            s0, s1 = gana_set(D0), gana_set(D); N.append((w, D0, D, s1, s1 * partido_p(s0, need, wa + 1, wb) + (1 - s1) * partido_p(s0, need, wa, wb + 1)))
        t = sum(n[0] for n in N) or 1; return [(n[0] / t, *n[1:]) for n in N]
    N = nodos(m); p = sum(n[0] * n[4] for n in N)
    if meta is not None:
        q = max(.01, min(.99, (1 - peso) * p + peso * meta)); lo, hi = m - .35, m + .35
        for _ in range(11):
            x = (lo + hi) / 2; N = nodos(x); v = sum(n[0] * n[4] for n in N); lo, hi = (x, hi) if v < q else (lo, x)
        p = sum(n[0] * n[4] for n in N)
    if solo:
        return {"p": p}
    D, tot, fin, dif, ini = {}, {}, {}, {}, sum(a - b for a, b in sets)
    for w, D0, D1, _, _ in N:
        for k, v in D1.items():
            D[k] = D.get(k, 0) + w * v
        P, act = {(wa, wb, ya, ini): w}, [(*k, v) for k, v in D1.items()]
        while P:
            Q = {}
            for (x, y, g, d), v in P.items():
                if v < 1e-7:
                    continue
                for a, b, u in act:
                    c = v * u; x2, y2 = (x + 1, y) if a > b else (x, y + 1); g2, d2 = g + a + b, d + a - b
                    if x2 == need or y2 == need:
                        tot[g2] = tot.get(g2, 0) + c; dif[d2] = dif.get(d2, 0) + c; fin[x2, y2] = fin.get((x2, y2), 0) + c
                    else:
                        k = (x2, y2, g2, d2); Q[k] = Q.get(k, 0) + c
            P, act = Q, [(*k, v) for k, v in D0.items()]
    for T in (tot, dif, fin):                                  # lo podado (casi nada) se reparte
        z = sum(T.values())
        for k in T:
            T[k] /= z
    return {"p": p, "ps": gana_set(D), "D": D, "tot": tot, "dif": dif, "fin": fin, "exp": sum(k * v for k, v in tot.items())}


def gana_juego(p, x, y):
    """P(gana el juego quien saca, con p por punto) si va x-y puntos (3 = 40, 4 = ventaja)"""
    if x >= 4 and x - y >= 2:
        return 1.
    if y >= 4 and y - x >= 2:
        return 0.
    if x >= 3 and y >= 3:
        d = p * p / (p * p + (1 - p) ** 2); return d if x == y else p + (1 - p) * d if x > y else p * d
    return p * gana_juego(p, x + 1, y) + (1 - p) * gana_juego(p, x, y + 1)


def gana_muerte(r, x, y):
    """P(A gana el tie-break) si va x-y y gana cada punto con r (promedio de los dos saques)"""
    if x >= 7 and x - y >= 2:
        return 1.
    if y >= 7 and y - x >= 2:
        return 0.
    if x >= 6 and y >= 6:
        d = r * r / (r * r + (1 - r) ** 2); return d if x == y else r + (1 - r) * d if x > y else r * d
    return r * gana_muerte(r, x + 1, y) + (1 - r) * gana_muerte(r, x, y + 1)


def vivo(m, S, bo, tour, sets, van, pts=None, saca=None, meta=None, peso=.7):
    """estado() con el juego que se está jugando. pts: puntos (x, y) de A y B; saca: 0 A, 1 B. Es el promedio de lo que pasa si A gana este juego y si lo gana B"""
    if pts is None or saca is None and tuple(van) != (6, 6):
        return estado(m, S, bo, tour, sets, van, meta, peso=peso, prox=saca)
    need = bo // 2 + 1; sets, van = tuple(map(tuple, sets)), tuple(van)

    def rama(mm, ga, solo):
        v = (van[0] + ga, van[1] + (not ga))
        if v not in FIN:
            return estado(mm, S, bo, tour, sets, v, solo=solo, prox=None if saca is None else 1 - saca)
        J = sets + (v,); w = sum(a > b for a, b in J); fijo = {"ps": float(ga), "D": {v: 1.}}
        if max(w, len(J) - w) == need:
            return {"p": float(ga), "tot": {sum(map(sum, J)): 1.}, "dif": {sum(a - b for a, b in J): 1.}, "fin": {(w, len(J) - w): 1.}, **fijo}
        return {**estado(mm, S, bo, tour, J, solo=solo), **fijo}

    def q(mm):
        pa, pb = saque(S, mm); x, y = pts
        return gana_muerte((pa + 1 - pb) / 2, x, y) if van == (6, 6) else gana_juego(pa, x, y) if saca == 0 else 1 - gana_juego(pb, y, x)

    def solo_p(mm):
        g = q(mm); return g * rama(mm, True, True)["p"] + (1 - g) * rama(mm, False, True)["p"]
    if meta is not None:
        obj = max(.01, min(.99, (1 - peso) * solo_p(m) + peso * meta)); lo, hi = m - .35, m + .35
        for _ in range(10):
            x = (lo + hi) / 2; lo, hi = (x, hi) if solo_p(x) < obj else (lo, x)
        m = (lo + hi) / 2
    g = q(m); A, B = rama(m, True, False), rama(m, False, False); E = {k: g * A[k] + (1 - g) * B[k] for k in ("p", "ps")}
    for k in ("D", "tot", "dif", "fin"):
        E[k] = {}
        for w, X in ((g, A), (1 - g, B)):
            for z, v in X[k].items():
                E[k][z] = E[k].get(z, 0) + w * v
    E["exp"] = sum(k * v for k, v in E["tot"].items()); return E


def mas(tot, L):
    return sum(v for k, v in tot.items() if k > L)


def pareja(tot, vale=lambda L: True):
    """La línea .5 más pareja que cumpla vale"""
    return min((k + .5 for k in range(min(tot) - 1, max(tot) + 1) if vale(k + .5)), key=lambda L: abs(mas(tot, L) - .5), default=None)


def guion(E, need, sets=(), van=(0, 0), L=None, o=None, sig=None, H=None):
    """Marcador esperado, set por set, que no contradice ningún pick: sig gana este set, el favorito gana el partido, el total queda del lado de la línea y la diferencia de juegos del lado del hándicap H = (x, si A gana por más de x)"""
    w = E["p"] >= .5; sig = (E["ps"] >= .5) if sig is None else sig; wa = sum(a > b for a, b in sets) + sig; wb = len(sets) + 1 - wa; ya = sum(map(sum, sets)); obj = E["exp"]; dif0 = sum(a - b for a, b in sets)
    faltan, perd = need - (wa if w else wb), wb if w else wa; F = sum(E["fin"].values()) or 1; best = None
    C0 = [(k, 4 * math.log(max(E["D"].values()) / v)) for k, v in E["D"].items() if (k[0] > k[1]) == sig and v > 1e-6]      # el set actual solo puede terminar como todavía es posible
    TI = [((6, k), (4 - k) * 1.2 if k < 4 else 0) for k in (2, 3, 4)] + [((7, 5), 1.), ((7, 6), 1.5)]
    for extra in range(need - perd if faltan else 1):          # sets que todavía le gana el otro
        r = (need, perd + extra) if w else (perd + extra, need); pen0 = .8 * math.log(max(E["fin"].values()) / max(E["fin"].get(r, 0), 1e-6)); gan = [not w] * extra + [w] * faltan
        # programación por suma: el mejor detalle para cada total de juegos
        T = {}
        for k, c in C0:
            n = (sum(k), k[0] - k[1])
            if n not in T or c < T[n][0]:
                T[n] = (c, [k])
        for g in gan:
            N = {}
            for n, (c, l) in T.items():
                for k, u in TI:
                    m = (n[0] + sum(k), n[1] + (k[0] - k[1] if g else k[1] - k[0]))
                    if m not in N or c + u < N[m][0]:
                        N[m] = (c + u, l + [k if g else k[::-1]])
            T = N
        for (n, z), (c, l) in T.items():
            d = (L is not None and (n + ya > L) != o, H is not None and (z + dif0 > H[0]) != H[1], abs(n + ya - obj) + c + pen0)
            if best is None or d < best[0]:
                best = (d, l)
    return [list(k) for k in best[1]]


# ---------------------------------------------------------------- nivel de los jugadores
def nuevo(n):
    return {"n": n, "e": 1500., "k": 0, "s": {"H": [1500., 0], "C": [1500., 0], "G": [1500., 0]}, "f": [], "u": [], "sv": 0., "rt": 0.}


def prob(a, b, sup, bo, tour, h2h=0):
    """P(a le gana a b) solo con nuestro nivel"""
    c = COEF[tour]; g = bo == 5; f = lambda x: sum(x["f"][-10:]) / (len(x["f"][-10:]) + 4)  # noqa: E731
    x = (c[0] + c[4] * g) * (a["e"] - b["e"]) / 400 + (c[1] + c[5] * g) * (a["s"][sup][0] - b["s"][sup][0]) / 400 + c[2] * (f(a) - f(b)) + c[3] * max(-4, min(4, h2h))
    return 1 / (1 + math.exp(-x))


def puntos(a, b, sup, tour, bo):
    """Suma de puntos ganados con el saque por los dos"""
    return 2 * BASE[tour, sup] + a["sv"] - b["rt"] + b["sv"] - a["rt"] + PAR[tour, bo][1]


def aprende(w, l, sup, dia, slam=False):
    """Suma un partido terminado: w le ganó a l"""
    f = 1.1 if slam else 1.; e = 1 / (1 + 10 ** ((l["e"] - w["e"]) / 400)); s = 1 / (1 + 10 ** ((l["s"][sup][0] - w["s"][sup][0]) / 400)); K = lambda n: 250 / (n + 5) ** .4  # noqa: E731
    kw, kl, sw, sl = K(w["k"]), K(l["k"]), K(w["s"][sup][1]), K(l["s"][sup][1])
    w["e"] += kw * f * (1 - e); l["e"] -= kl * f * (1 - e); w["s"][sup][0] += sw * f * (1 - s); l["s"][sup][0] -= sl * f * (1 - s)
    for x, g in ((w, 1), (l, 0)):
        x["k"] += 1; x["s"][sup][1] += 1; x["f"] = (x["f"] + [round((1 - e) if g else e - 1, 3)])[-10:]; x["u"] = (x["u"] + [[dia, sup, g]])[-30:]
