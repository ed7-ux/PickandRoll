import json, os, time, urllib.request
from collections import defaultdict
K = os.environ["SX_API_KEY"].strip(); API = "https://api.sx.bet"
def pide(r, k=False):
    q = urllib.request.Request(API + r, headers={"User-Agent": "PickandRoll", **({"x-sx-api-key": K} if k else {})})
    with urllib.request.urlopen(q, timeout=20) as x: return json.load(x).get("data") or {}
def todos(f):
    M, s = [], ""
    for _ in range(30):
        d = pide(f"/markets/active?{f}&pageSize=100" + (f"&paginationKey={s}" if s else "")); M += d.get("markets") or []; s = d.get("nextKey")
        if not s: break
    return M
def precios(M):
    P = {}
    for i in range(0, len(M), 100):
        for x in pide("/orders-v3/odds/best?showTakerPerspective=true&marketHashes=" + ",".join(m["marketHash"] for m in M[i:i+100]), True).get("bestOdds") or []: P[x["marketHash"]] = x
        time.sleep(.5)
    return P
def c(o):
    if not o or not o.get("percentageOdds"): return None, 0
    p = int(o["percentageOdds"]) / 1e20; return (round(1 / p, 2) if p > .005 else None), round(int(o.get("size") or 0) / 1e6)
A = {}
for n, f in (("TENIS", "sportIds=6"), ("NBA", "leagueId=1"), ("NFL", "leagueId=243"), ("NHL", "leagueId=3"), ("COLEGIAL", "leagueId=2")):
    try: A[n] = [m for m in todos(f) if (m.get("gameTime") or 9e12) < time.time()]
    except Exception as e: print(n, "error", type(e).__name__)
for v in range(4):
    print(f"\n######## vuelta {v+1} {time.strftime('%H:%M:%S')} UTC")
    for n, M in A.items():
        try: P = precios(M)
        except Exception as e: print(n, "precio error", type(e).__name__, getattr(e, "code", "")); continue
        G = defaultdict(list)
        for m in M: G[(m.get("leagueLabel"), m["teamOneName"], m["teamTwoName"])].append(m)
        print(f"== {n}: {len(G)} empezados, {len(M)} mercados, {len(P)} con precio, liveEnabled {sum(bool(m.get('liveEnabled')) for m in M)}")
        for k, L in G.items():
            T = defaultdict(list)
            for m in L:
                p = P.get(m["marketHash"]) or {}; a, sa = c(p.get("outcomeOne")); b, sb = c(p.get("outcomeTwo"))
                if a or b: T[m["type"]].append((m.get("line"), (m.get("outcomeOneName") or "")[:22], a, sa, b, sb))
            print("  ", k, f"hace {round((time.time()-L[0]['gameTime'])/60)} min", "tipos", sorted({m["type"] for m in L}), "con precio", {t: len(x) for t, x in T.items()})
            for t, x in sorted(T.items()):
                x.sort(key=lambda q: abs((1/q[2] if q[2] else 0) - (1/q[4] if q[4] else 0)))
                print("       ", t, x[:2])
    if v < 3: time.sleep(75)
