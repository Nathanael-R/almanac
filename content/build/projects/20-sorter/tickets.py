"""Labelled support messages, and a small stand-in for an embedding model."""
import re, math
TRAIN = [("I was charged twice this month", "billing"), ("please refund my payment", "billing"), ("the invoice shows the wrong amount", "billing"), ("my card was declined", "billing"),
 ("I cannot log in", "access"), ("reset my password please", "access"), ("the login code never arrives", "access"), ("my account is locked", "access"),
 ("the app crashes on export", "bug"), ("the page shows an error", "bug"), ("the export button does nothing", "bug"), ("the screen stays blank and freezes", "bug")]
TEST = [("why did you charge my card twice", "billing"), ("wrong amount on my invoice", "billing"), ("I want a refund", "billing"), ("locked out of my account", "access"), ("password reset mail never arrives", "access"),
 ("the app freezes and crashes", "bug"), ("export shows an error", "bug"), ("blank page after login", "bug"), ("do you have an office in Lagos", "none"), ("thanks, all good now", "none")]
GROUPS = ["charge charged payment refund invoice amount card paid pay declined", "log login password reset account locked code arrives mail", "crash crashes export error button blank freezes screen page app nothing"]
STOP = set("i my me the a an is was on in of to and you your please this did do why want have after now".split())
def embed(text):
    ws = [w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP]
    v = [sum(w in g.split() for w in ws) for g in GROUPS] + [0.0] * 5
    for w in ws:
        if not any(w in g.split() for g in GROUPS): v[3 + sum(map(ord, w)) % 5] += 0.8
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]
