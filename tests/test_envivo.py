"""Rendimiento de En vivo: en qué descanso está el partido y si cada pick se califica bien."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import envivo  # noqa: E402

m = lambda n, p, c="0.0", s="in": envivo.momento({"s": s, "n": n, "p": p, "c": c})  # noqa: E731
assert m("STATUS_HALFTIME", 2) == 2 and m("STATUS_HALFTIME", 3, "12:00") == 2
assert m("STATUS_END_PERIOD", 1) == 1 and m("STATUS_END_PERIOD", 2, "12:00") == 1 and m("STATUS_END_PERIOD", 3) == 3
assert m("STATUS_END_PERIOD", 3, "4:59") is None and m("STATUS_HALFTIME", 3, "11:20") is None and m("STATUS_END_PERIOD", 3, "0.0") == 3
assert m("STATUS_IN_PROGRESS", 3, "5:10") is None and m("STATUS_END_PERIOD", 4) is None and m("STATUS_FINAL", 4, s="post") is None
c = lambda *p: envivo.calificar([*p, .5, None, None], 123, 113, "WAS")  # noqa: E731
assert c("G", "WAS", None) == 1 and c("G", "POR", None) == 0
assert c("H", "WAS", -10) == 2 and c("H", "WAS", -9.5) == 1 and c("H", "POR", 9.5) == 0 and c("H", "POR", 10.5) == 1
assert c("T", "o", 235.5) == 1 and c("T", "u", 235.5) == 0 and c("T", "o", 236) == 2
assert c("E", "POR+", 112.5) == 1 and c("E", "POR-", 112.5) == 0 and c("E", "WAS+", 123.5) == 0
print("✓ En vivo: descansos y calificación")
