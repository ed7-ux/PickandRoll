"""Rendimiento de las props de la NFL por día: qué decía la app antes del partido y en vivo (medio tiempo), y qué pasó.

Usa el mismo cálculo de la app (js/nfl.js con Node, props_run.js) y la línea de DraftKings de antes del partido.
Archivo: data/registro/aciertos_nfl.json
  {"updated", "games": {gid: {"date", "utc", "sem", "home", "away", "done",
      "p": [[pid, k, línea, "o"/"u", prob, null, hizo, r]], "v": [[..., hizo, r, llevaba]]}}}   r: 1 acertó · 0 falló · -1 no jugó
"""
import json
import os
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FILE = os.path.join(ROOT, "data", "registro", "aciertos_nfl.json")
RUN = os.path.join(ROOT, "scripts", "nfl", "props_run.js")


def caja(get, site, gid):
    """Lo que lleva cada jugador: {pid: {PY, PC, PTD, INT, ATT, RY, CAR, REC, RECY, TGT}} (igual que fetchBox en js/nfl.js)."""
    j = get(f"{site}/summary?event={gid}", tries=2) or {}
    out = {}

    def num(s):
        try:
            return float(str(s).replace(",", ""))
        except ValueError:
            return 0.0
    for side in (j.get("boxscore") or {}).get("players", []):
        for cat in side.get("statistics", []):
            lab = [str(x).upper() for x in cat.get("labels") or []]
            for a in cat.get("athletes", []):
                s = a.get("stats") or []
                o = out.setdefault(str((a.get("athlete") or {}).get("id")), {})

                def n(k):
                    return num(s[lab.index(k)]) if k in lab and lab.index(k) < len(s) else 0.0
                if cat.get("name") == "passing":
                    ca = (str(s[lab.index("C/ATT")]) if "C/ATT" in lab and s else "0/0").split("/")
                    o.update(PC=num(ca[0]), ATT=num(ca[-1]), PY=n("YDS"), PTD=n("TD"), INT=n("INT"))
                elif cat.get("name") == "rushing":
                    o.update(CAR=n("CAR"), RY=n("YDS"))
                elif cat.get("name") == "receiving":
                    o.update(REC=n("REC"), RECY=n("YDS"), TGT=n("TGTS"))
    return out


def nucleo(datos, entrada, log=print):
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, "a.json"), os.path.join(d, "b.json")
        json.dump(datos, open(a, "w"))
        json.dump(entrada, open(b, "w"))
        try:
            p = subprocess.run(["node", RUN, a, b], capture_output=True, text=True, timeout=120)
        except (OSError, subprocess.SubprocessError) as e:
            log(f"   rendimiento NFL: sin Node ({e.__class__.__name__})")
            return {}
    if p.returncode != 0:
        log(f"   rendimiento NFL: {p.stderr.strip()[-300:]}")
        return {}
    return json.loads(p.stdout or "{}")


def calificar(rows, ps):
    for r in rows:
        b = ps.get(str(r[0]))
        v = None if b is None else b.get(r[1], 0)
        r[6], r[7] = (None, -1) if v is None else (v, int(v > r[2] if r[3] == "o" else v < r[2]))


def leer():
    try:
        return json.load(open(FILE, encoding="utf-8"))
    except (OSError, ValueError):
        return {"games": {}}


def run(datos, cajas_vivo, get, site, now=None, log=print, data=None, guardar=True):
    """datos: lo mismo que nfl.json. cajas_vivo: {gid: {"sh", "sa", "ps"}} que la VPS guardó en el descanso."""
    now = now or datetime.now(timezone.utc)
    data = data if data is not None else leer()
    G = data.setdefault("games", {})
    antes_txt = json.dumps(G, sort_keys=True)
    by = {x["id"]: x for x in datos["games"]}
    # 1) antes del partido: se va actualizando hasta que empieza (queda la última línea)
    pre = [i for i, x in by.items() if x.get("state") == "pre"
           and datetime.fromisoformat(x["utc"].replace("Z", "+00:00")) - now < timedelta(hours=30)]
    # 2) en vivo: una vez, con lo que llevaban al medio tiempo
    vivo = {i: dict(c, lin=[r[:3] for r in G[i]["p"]]) for i, c in (cajas_vivo or {}).items()
            if i in by and G.get(i, {}).get("p") and not G[i].get("v") and c.get("ps")}
    if pre or vivo:
        R = nucleo(datos, {"antes": pre, "vivo": vivo}, log)
        for i, rows in (R.get("antes") or {}).items():
            if rows:
                x = by[i]
                t = datetime.fromisoformat(x["utc"].replace("Z", "+00:00"))
                G[i] = {"date": (t - timedelta(hours=5)).strftime("%Y%m%d"), "utc": x["utc"], "sem": datos.get("week"),
                        "home": x["home"], "away": x["away"], "p": [r + [None, None, None] for r in rows]}
        for i, rows in (R.get("vivo") or {}).items():
            if rows:
                G[i]["v"] = [r[:5] + [None, None, None, r[5]] for r in rows]
                dk, quien = (cajas_vivo[i].get("dk") or {}), {str(r[0]) for r in rows}
                if dk:      # las líneas en vivo de DraftKings al descanso, para medir después contra ellas
                    G[i]["dk"] = {p: v for p, v in dk.items() if p in quien}
                w = (R.get("casa") or {}).get(i)
                if w:       # "w": contra la línea de DraftKings del medio tiempo [pid, k, línea, lado, prob, solo nuestra, hizo, r, llevaba]
                    G[i]["w"] = [r[:6] + [None, None, r[6]] for r in w]
                log(f"   rendimiento NFL: {len(rows)} props en vivo de {G[i]['away']} @ {G[i]['home']}")
    # 3) al terminar se califican
    for i, x in G.items():
        if x.get("done") or (by.get(i) or {}).get("state") != "post":
            continue
        ps = caja(get, site, i)
        if len(ps) < 10:
            continue
        calificar(x["p"], ps)
        calificar(x.get("v") or [], ps)
        calificar(x.get("w") or [], ps)
        x["done"] = True
        ok = [r[7] for r in x["p"] if r[7] in (0, 1)]
        log(f"   rendimiento NFL: {x['away']} @ {x['home']} · {sum(ok)} de {len(ok)}")
    corte = (now - timedelta(days=60)).strftime("%Y%m%d")
    for i in [k for k, v in G.items() if v["date"] < corte]:
        del G[i]
    if guardar and json.dumps(G, sort_keys=True) != antes_txt:
        data["updated"] = now.strftime("%Y-%m-%dT%H:%M:%SZ")
        json.dump(data, open(FILE, "w", encoding="utf-8"), separators=(",", ":"))
    return data
