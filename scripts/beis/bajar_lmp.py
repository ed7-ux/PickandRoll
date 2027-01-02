"""Estudio de béisbol: partidos pasados de la Liga Mexicana del Pacífico (carreras por entrada) y salidas de cada lanzador.
Pocas peticiones: un mes de partidos por petición y 40 lanzadores por petición. Uso personal, no comercial."""
import gzip, json, sys, time
import requests

B = "https://statsapi.mlb.com/api/v1"
n = 0


def get(u, **p):
    global n
    for k in range(4):
        n += 1
        try:
            r = requests.get(f"{B}/{u}", params=p, timeout=60)
            if r.status_code == 200:
                time.sleep(.7); return r.json()
            print("  ", r.status_code, u, str(p)[:120])
            if r.status_code in (400, 404):
                return {}
        except Exception as e:  # noqa: BLE001
            print("  ", type(e).__name__, u)
        time.sleep(3 * (k + 1))
    return {}


F = "dates,date,games,gamePk,gameDate,officialDate,gameType,season,status,detailedState,codedGameState,teams,home,away,team,id,name,score,linescore,scheduledInnings,innings,num,runs,hits,errors,seriesDescription,seriesGameNumber,venue"
out = {"equipos": {}, "partidos": [], "salidas": [], "lanz": {}}
for s in [int(x) for x in sys.argv[2].split(",")]:
    ids = set()
    for a, b in ((f"{s}-10-01", f"{s}-10-31"), (f"{s}-11-01", f"{s}-11-30"), (f"{s}-12-01", f"{s}-12-31"), (f"{s+1}-01-01", f"{s+1}-02-05")):
        j = get("schedule", sportId=17, leagueId=132, startDate=a, endDate=b, hydrate="linescore", fields=F)
        for d in j.get("dates") or []:
            for g in d["games"]:
                T = g["teams"]; L = g.get("linescore") or {}
                for k in ("home", "away"):
                    out["equipos"][T[k]["team"]["id"]] = T[k]["team"].get("name")
                ids.add((T["home"]["team"]["id"])); ids.add(T["away"]["team"]["id"])
                out["partidos"].append({"id": g["gamePk"], "t": s, "utc": g["gameDate"], "dia": g.get("officialDate"), "tipo": g.get("gameType"), "est": (g.get("status") or {}).get("detailedState"), "h": T["home"]["team"]["id"], "a": T["away"]["team"]["id"],
                                        "gh": T["home"].get("score"), "ga": T["away"].get("score"), "ent": L.get("scheduledInnings"), "ls": [[(i.get("away") or {}).get("runs"), (i.get("home") or {}).get("runs")] for i in L.get("innings") or []], "serie": g.get("seriesDescription"), "nj": g.get("seriesGameNumber")})
    P = {}
    for t in sorted(ids):
        j = get("stats", stats="season", group="pitching", season=s, sportId=17, leagueIds=132, teamId=t, playerPool="ALL", limit=100, fields="stats,splits,stat,gamesStarted,inningsPitched,era,player,id,fullName")
        for x in (j.get("stats") or [{}])[0].get("splits") or []:
            P[x["player"]["id"]] = x["player"].get("fullName")
    out["lanz"].update(P); I = sorted(P); m = 0
    for k in range(0, len(I), 40):
        j = get("people", personIds=",".join(map(str, I[k:k + 40])), hydrate=f"stats(group=[pitching],type=[gameLog],season={s},sportId=17)",
                fields="people,id,pitchHand,code,stats,splits,date,team,opponent,isHome,game,gamePk,stat,gamesStarted,inningsPitched,runs,earnedRuns,hits,baseOnBalls,strikeOuts,homeRuns,battersFaced,league")
        for p in j.get("people") or []:
            for st in p.get("stats") or []:
                for x in st.get("splits") or []:
                    if (x.get("league") or {}).get("id") not in (None, 132):
                        continue
                    q = x.get("stat") or {}; m += 1
                    out["salidas"].append([s, p["id"], (p.get("pitchHand") or {}).get("code"), x.get("date"), (x.get("team") or {}).get("id"), (x.get("game") or {}).get("gamePk"), q.get("gamesStarted"), q.get("inningsPitched"), q.get("runs"), q.get("earnedRuns"), q.get("hits"), q.get("baseOnBalls"), q.get("strikeOuts"), q.get("homeRuns"), q.get("battersFaced")])
    L = [g for g in out["partidos"] if g["t"] == s]
    print(s, "partidos", len(L), "terminados", sum(g["est"] in ("Final", "Completed Early", "Game Over") for g in L), "lanzadores", len(P), "salidas", m, "aperturas", sum(1 for z in out["salidas"] if z[0] == s and z[6]), "· peticiones", n, flush=True)
with gzip.open(sys.argv[1], "wt", encoding="utf-8") as f:
    json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
