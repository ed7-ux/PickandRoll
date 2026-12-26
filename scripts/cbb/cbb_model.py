"""Modelo de básquet colegial (hombres) de Pick&Roll.

Antes del partido: la línea de DraftKings como base y ratings propios de ritmo, ataque y defensa (ajustados al rival) para
inclinar el lado. Medido con 39,000 partidos (2020-2026): ganador 73%, total 51%, hándicap 50-51%.
En vivo: curva ajustada minuto a minuto con 18,693 partidos (2019-2022). Al descanso el error del total es 12 puntos,
contra 13 de la línea de antes y 18 de solo seguir el ritmo.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, "cbb_params.json")))
K0, K1, KP, C, CP, HF = .12, .04, .08, .8, .7, 3.2      # aprendizaje inicial/final, ritmo, arrastre entre temporadas, localía

Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))  # noqa: E731


def nuevo():
    return {"muE": 103.0, "muP": 68.0, "season": None, "teams": {}, "hechos": [], "hasta": None}


def equipo(R, t, season):
    """[ataque, defensa, ritmo, partidos, última fecha (s), suerte de triples, temporada]"""
    x = R["teams"].setdefault(str(t), [0.0, 0.0, 0.0, 0, None, 0.0, season])
    if x[6] != season:
        x[0] *= C; x[1] *= C; x[2] *= CP; x[3] = 0; x[4] = None; x[5] = 0.0; x[6] = season
    return x


def esperado(R, h, a, neutral, ts, season):
    H, A = equipo(R, h, season), equipo(R, a, season)
    hf = 0 if neutral else HF / 2
    eh = R["muE"] + H[0] + A[1] + hf; ea = R["muE"] + A[0] + H[1] - hf; pp = R["muP"] + H[2] + A[2]
    d = lambda x: min((ts - x[4]) / 86400, 10) if x[4] is not None else 10  # noqa: E731
    return {"rh": eh * pp / 100, "ra": ea * pp / 100, "rp": pp, "nh": H[3], "na": A[3], "resth": d(H), "resta": d(A),
            "lk": H[5] + A[5], "lkd": H[5] - A[5], "eh": eh, "ea": ea}


def aprende(R, h, a, hp, ap, neutral, ts, season, poss=None, periods=2, tr3=None):
    """Actualiza los ratings con un resultado. poss: posesiones a 40 min (None = las esperadas). tr3: (h3, h3a, a3, a3a)."""
    e = esperado(R, h, a, neutral, ts, season)
    H, A = equipo(R, h, season), equipo(R, a, season)
    H[4] = A[4] = ts
    ps = poss if poss and poss > 45 else e["rp"]
    f = ps * (1 + .125 * (max(periods or 2, 2) - 2))
    clip = lambda v, m: max(-m, min(m, v))  # noqa: E731
    u = clip(100 * hp / f - e["eh"], 35); v = clip(100 * ap / f - e["ea"], 35)
    kh = K1 + (K0 - K1) * math.exp(-H[3] / 6); ka = K1 + (K0 - K1) * math.exp(-A[3] / 6)
    H[0] += kh * u; A[1] += ka * u; A[0] += ka * v; H[1] += kh * v
    w = clip(ps - e["rp"], 14)
    H[2] += KP * w; A[2] += KP * w; R["muE"] += .0008 * (u + v); R["muP"] += .002 * w
    if tr3 and tr3[1] and tr3[3]:
        l3 = ((tr3[0] - .34 * tr3[1]) + (tr3[2] - .34 * tr3[3])) * 3
        H[5] = .8 * H[5] + .2 * l3; A[5] = .8 * A[5] + .2 * l3
    H[3] += 1; A[3] += 1


def _lin(M, f):
    return M["c0"] + sum(M["c"][k] * f[k] for k in M["c"])


def analiza(e, total, spread, conf, neutral, post, mes):
    """e: esperado(); total y spread (hándicap del local) de la casa; None = sin línea (usa solo los ratings)."""
    L = total if total is not None else e["rh"] + e["ra"]
    S = spread if spread is not None else -(e["rh"] - e["ra"])
    ea = 1.0 if min(e["nh"], e["na"]) < 5 else 0.0
    dT = e["rh"] + e["ra"] - L; dM = e["rh"] - e["ra"] + S
    b1, b2 = float(e["resth"] < 1.6), float(e["resta"] < 1.6)
    f = {"dT": dT, "dTe": dT * ea, "lv": L - 142, "aS": abs(S), "conf": float(conf), "neu": float(neutral), "post": float(post),
         "b2b": b1 + b2, "late": float(mes in (2, 3)), "lk": e["lk"], "dM": dM, "dMe": dM * ea, "S": S, "bd": b1 - b2, "lkd": e["lkd"]}
    T, M = P["T"], P["M"]
    t = max(-4.0, min(4.0, _lin(T, f))); g = max(-3.0, min(3.0, _lin(M, f)))
    exp, mar = L + t + T["med"], -S + g                       # total típico (mediana) y diferencia esperada
    pH = gana(mar, P["sdM"])
    out = {"exp": round(exp, 1), "margin": round(mar, 1), "pts": [round((exp + mar) / 2, 1), round((exp - mar) / 2, 1)],
           "pWinHome": round(pH, 3), "pace": round(e["rp"], 1)}
    if total is not None:
        out["total"] = total; out["pOver"] = round(1 - Phi((total - exp) / T["sd"]), 3)
    if spread is not None:
        out["spreadHome"] = spread; out["pCoverHome"] = round(1 - Phi((-spread - mar) / M["sd"]), 3)
    # mitades: 47.3% de los puntos y 55.8% de la ventaja caen en la primera
    h = []
    for ft, fm, sd in ((.473, .558, 9.1), (.527, .442, 9.6)):
        a, b = exp * ft, mar * fm
        pt = Phi((.5 - b) / sd) - Phi((-.5 - b) / sd); ph = 1 - Phi((.5 - b) / sd)
        h.append({"h": round((a + b) / 2), "a": round((a - b) / 2), "w": [round(ph, 3), round(pt, 3), round(1 - ph - pt, 3)]})
    f1, f2 = round(out["pts"][0]), round(out["pts"][1])
    h[1]["h"], h[1]["a"] = f1 - h[0]["h"], f2 - h[0]["a"]       # las dos mitades siempre suman el marcador esperado
    out["mit"] = h
    return out


def gana(m, sd):
    p0 = Phi((.5 - m) / sd) - Phi((-.5 - m) / sd)
    return 1 - Phi((.5 - m) / sd) + p0 * (.5 + .02 * max(-10, min(10, m)))


# ---------------------------------------------------------------- en vivo
def _k(t):
    K = P["live"]                                            # de 2340 s a 30 s
    t = max(K[-1][0], min(K[0][0], t))
    for i in range(1, len(K)):
        if t >= K[i][0]:
            a, b = K[i], K[i - 1]; w = (t - a[0]) / ((b[0] - a[0]) or 1)
            return [x + w * (y - x) for x, y in zip(a[1:], b[1:])]
    return K[-1][1:]


def vivo(seg, sh, sa, L, S):
    """Final esperado con `seg` segundos por jugar (tiempo normal). L, S: total y hándicap del local de antes."""
    c = _k(seg); f = seg / 2400; tot, m = sh + sa, sh - sa
    r = c[0] * f * L + c[1] * (tot - L * (1 - f)) * f + c[2] * abs(S) + c[3] * min(abs(m), 12) + c[4] * abs(m) + c[5]
    g = min(1.0, seg / 30)                                   # en los últimos 30 s se apaga hasta 0
    return {"T": tot + max(r, 0) * g, "sdT": max(c[6] * math.sqrt(g), .6), "M": m + (c[7] * (-S) * f + c[8] * m * f) * g, "sdM": max(c[9] * math.sqrt(g), .5)}


def p_mas(v, x):
    p0 = Phi((.5 - v["M"]) / v["sdM"]) - Phi((-.5 - v["M"]) / v["sdM"])      # si hay prórroga se suman ~19 puntos
    return (1 - Phi((x - v["T"]) / v["sdT"])) * (1 - p0) + p0 * (1 - Phi((x - v["T"] - 19) / math.hypot(v["sdT"], 8)))


def p_local_por(v, x):
    """P(el local gana por más de x)."""
    return 1 - Phi((x - v["M"]) / v["sdM"])
