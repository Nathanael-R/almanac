"""What a demo wants to show. Each call adds one block; the page draws them."""
import json
_out = []
def _add(kind, **kw): _out.append({"kind": kind, **kw})
def bars(rows, title="", top=1.0): _add("bars", title=title, rows=[[str(r[0]), max(0, min(1, r[1] / (top or 1))), str(r[2]) if len(r) > 2 else f"{r[1]:.2f}", r[3] if len(r) > 3 else ""] for r in rows])
def table(head, rows, title=""): _add("table", title=title, head=head, rows=[[str(c) for c in r] for r in rows])
def figures(rows): _add("figures", rows=[[str(r[0]), str(r[1]), r[2] if len(r) > 2 else ""] for r in rows])
def say(text, tone=""): _add("say", text=text, tone=tone)
def chunks(items, title=""): _add("chunks", title=title, items=[i if isinstance(i, dict) else {"text": i} for i in items])
def lanes(items, title="", end=None): _add("lanes", title=title, items=[dict(zip(("lane", "from", "to", "text", "tone"), (*i, "")[:5])) for i in items], end=end or max(i[2] for i in items))
def message(who, text, tone=""): _add("message", who=who, text=text, tone=tone)
def vectors(items): _add("vectors", items=items)
def tokens(items, title=""): _add("tokens", title=title, items=[str(i) for i in items])
def grid(rows, cols, names=None, title=""): _add("grid", title=title, rows=rows, cols=[str(c) for c in cols], names=[str(n) for n in (names or cols)])
def curve(lines, title="", x=""): _add("curve", title=title, lines=[[n, list(ys)] for n, ys in lines], x=x)
def _take():
    global _out
    done, _out = _out, []
    return json.dumps(done)

