---
title: From question to answer, every layer in place
stage: One running service
file: pipeline.py
node: model
gives: The whole answer path in one readable function
prod: This is the function that LangChain and LlamaIndex hide from you. Many teams end up writing their own, because each line affects quality, cost or safety and they want to be able to change it.
deep: architecture | advanced-retrieval | reliability
---
Fourteen of your files meet here. The order is not a matter of taste:

1. **Cache** first, because it is nearly free.
2. **Who may see what** before search, never after.
3. **Search twice, fuse, rerank**: from many candidates to a few good ones.
4. **Decide** before the model is called. A refusal then costs nothing.
5. **Model** behind a [[circuit-breaker]].
6. **Check the citations and clean the links** before anybody sees the text.

```predict
Q: The model provider is down. The search still works. What does the user get?
- An error page >> It is honest, but it throws away the useful half. You have already found the passages.
+ The passages it found, and a sentence saying no answer could be written >> This is [[graceful-degradation]]. Many people only wanted to find the right paragraph.
```

```build
=== task
`ask` returns `state`, `answer`, `sources`, `cached`, `ms`, `cost`, and saves a row in `answers` for **every** question. States: `answered`; `abstained` (weak passages, `NOT FOUND`, or a citation problem); `unavailable` (breaker open, or the model raised: record it, and still return the sources). Only `answered` goes into the cache, under the tenant and the version of its index.
=== starter
import json
from abstention import decide
from breaker import Breaker
from cache import AnswerCache
from citations import check_citations
from cost import answer_cost
from fusion import fuse
from keyword_search import keyword_search
from prompts import build_prompt
from rerank import rerank
from tenancy import visible
from tracing import Tracer
from untrusted import safe_answer
from vector_search import search

PROMPT_VERSION = "v1"
SORRY = "I could not find that in the documents."
DOWN = "I cannot write an answer right now. These passages may help."

class Pipeline:
    def __init__(self, store, embed, model, clock, allowed: set[str] = frozenset()):
        self.store, self.embed, self.model, self.clock, self.allowed = store, embed, model, clock, allowed
        self.cache = AnswerCache(clock=clock)
        self.breaker = Breaker(clock=clock)

    def passages(self, tenant: str) -> list[dict]:
        rows = self.store.rows("SELECT c.*, d.tenant, d.filename FROM chunks c JOIN documents d ON d.id = c.doc")
        return [{"id": f"{r['doc']}#{r['position']}", "owner": r["tenant"], "file": r["filename"], "content": r["content"], "vector": json.loads(r["vector"])} for r in rows]

    def index_version(self, tenant: str) -> str:
        r = self.store.rows("SELECT COUNT(*) AS n, MAX(live) AS top FROM documents WHERE tenant = ?", tenant)[0]
        return f"{r['n']}:{r['top']}"

    def find(self, question: str, chunks: list[dict]) -> list[dict]:
        by_id = {c["id"]: c for c in chunks}
        lists = [search(self.embed(question), chunks, 8), keyword_search(question, chunks, 8)]
        return [by_id[i] for i, _ in fuse([[r["id"] for r in found] for found in lists])]

    def think(self, tenant: str, question: str, trace: Tracer) -> dict:
        chunks = visible(self.passages(tenant), {"tenant": tenant})
        kept = rerank(question, self.find(question, chunks), 3)
        prompt = build_prompt(question, kept)
        text = self.model(prompt)
        return {"state": "answered", "answer": text, "sources": kept, "cost": 0.0}

    def ask(self, tenant: str, question: str) -> dict:
        trace, start = Tracer(self.clock), self.clock()
        out = self.think(tenant, question, trace)
        return {**out, "cached": False, "ms": (self.clock() - start) * 1000}
=== lines
FROM chunks c JOIN :: Loads every customer's passages, and trusts `visible` alone to hide them. Ask the database for one tenant's **live** version, and keep `visible` as the second lock.
self.find(question, chunks), 3) :: What if there are no chunks at all? And `decide` belongs right after this line, before any money is spent.
text = self.model(prompt) :: Not behind the breaker, and one error loses the passages too.
"answer": text :: The raw words of a model. `NOT FOUND`, a wrong citation or a link that steals data would all go straight to the user.
trace, start = :: Nothing is cached and nothing is saved. When somebody asks about yesterday's answer, there is no row to look at.
=== check
Answers with proof :: _ask()["state"] == "answered" and "25 days" in _ask()["answer"]
Says no when it does not know :: _ask("What is the salary of the CEO?")["state"] == "abstained"
A refusal never reaches the model :: _calls("What is the salary of the CEO?") == 0
No documents, no crash :: _pipe(docs={}).ask("acme", "Hello there?")["state"] == "abstained"
Never another tenant's passages :: _leak() == []
A made-up citation is stopped :: _ask(model=lambda p: "Employees get 99 days [1]")["state"] == "abstained"
A stealing link is removed :: "evil" not in _ask(model=lambda p: "Employees receive 25 days [1] ![x](https://evil.example/?q=1)")["answer"]
Model down: the passages still arrive :: _down() == ("unavailable", True)
After many failures it stops calling :: _stops() == 5
The second time comes from the cache :: _cached() == (False, True, 1)
A new document empties the cache by itself :: _fresh() == False
An outage is not remembered :: _recovers() == "answered"
Every question leaves a row with its trace :: _rows() == (["answered", "answered", "abstained"], True)
An answer has a price :: _ask()["cost"] > 0
=== helpers
import toolkit
from store import Store
from intake import upload
from indexer import work_once
def _index(s):
    while work_once(s, "w", lambda: 1e6, lambda ts: [toolkit.embed(t) for t in ts]) != "idle": pass
def _pipe(model=toolkit.model, docs=None):
    s = Store()
    for (t, n), text in ({("acme", "handbook.txt"): toolkit.HANDBOOK, ("globex", "remote.txt"): toolkit.GLOBEX} if docs is None else docs).items(): upload(s, t, n, text.encode(), 0)
    _index(s); t = [0.0]
    def clock(): t[0] += 0.01; return t[0]
    return Pipeline(s, toolkit.embed, model, clock)
LEAVE = "How many vacation days do employees get?"
def _ask(q=LEAVE, model=toolkit.model): return _pipe(model).ask("acme", q)
def _count(q, times=1, fail=False):
    n = [0]
    def m(p):
        n[0] += 1
        if fail: raise TimeoutError("no answer")
        return toolkit.model(p)
    p = _pipe(m); rs = [p.ask("acme", q) for _ in range(times)]; return n[0], rs
def _calls(q): return _count(q)[0]
def _leak(): return [s["content"] for s in _pipe().ask("acme", "Can employees work from home every day of the week?")["sources"] if "Globex" in s["content"]]
def _down(): r = _count(LEAVE, 1, True)[1][0]; return r["state"], len(r["sources"]) > 0
def _stops(): return _count(LEAVE, 9, True)[0]
def _cached(): n, (a, b) = _count(LEAVE, 2); return a["cached"], b["cached"], n
def _fresh(): p = _pipe(); p.ask("acme", LEAVE); upload(p.store, "acme", "new.txt", b"PETS\n\nDogs are welcome on Fridays.", 0); _index(p.store); return p.ask("acme", LEAVE)["cached"]
def _recovers():
    ok = [False]
    def m(x):
        if not ok[0]: raise TimeoutError()
        return toolkit.model(x)
    p = _pipe(m); p.ask("acme", LEAVE); ok[0] = True; return p.ask("acme", LEAVE)["state"]
def _rows():
    p = _pipe(); [p.ask("acme", q) for q in (LEAVE, LEAVE, "Is there a gym in the office?")]; rs = p.store.rows("SELECT * FROM answers ORDER BY id")
    return [r["state"] for r in rs], any(x["name"] == "model" for x in json.loads(rs[0]["spans"]))
=== hint
Let `think` work through a chain of early returns: weak → `abstained`; breaker says no → `unavailable`; the model raises → `record(False)`, `unavailable`. `ask` asks the cache first, then `think`, then writes the row. Wrap search, rerank and model in `with trace.span("..."):`.
=== solution
import json
from abstention import decide
from breaker import Breaker
from cache import AnswerCache
from citations import check_citations
from cost import answer_cost
from fusion import fuse
from keyword_search import keyword_search
from prompts import build_prompt
from rerank import rerank
from tenancy import visible
from tracing import Tracer
from untrusted import safe_answer
from vector_search import search

PROMPT_VERSION = "v1"
SORRY = "I could not find that in the documents."
DOWN = "I cannot write an answer right now. These passages may help."

class Pipeline:
    def __init__(self, store, embed, model, clock, allowed: set[str] = frozenset()):
        self.store, self.embed, self.model, self.clock, self.allowed = store, embed, model, clock, allowed
        self.cache = AnswerCache(clock=clock)
        self.breaker = Breaker(clock=clock)

    def passages(self, tenant: str) -> list[dict]:
        rows = self.store.rows("SELECT c.*, d.tenant, d.filename FROM chunks c JOIN documents d ON d.id = c.doc AND d.live = c.version WHERE d.tenant = ?", tenant)
        return [{"id": f"{r['doc']}#{r['position']}", "owner": r["tenant"], "file": r["filename"], "content": r["content"], "vector": json.loads(r["vector"])} for r in rows]

    def index_version(self, tenant: str) -> str:
        r = self.store.rows("SELECT COUNT(*) AS n, MAX(live) AS top FROM documents WHERE tenant = ?", tenant)[0]
        return f"{r['n']}:{r['top']}"

    def find(self, question: str, chunks: list[dict]) -> list[dict]:
        by_id = {c["id"]: c for c in chunks}
        lists = [search(self.embed(question), chunks, 8), keyword_search(question, chunks, 8)]
        return [by_id[i] for i, _ in fuse([[r["id"] for r in found] for found in lists])]

    def think(self, tenant: str, question: str, trace: Tracer) -> dict:
        chunks = visible(self.passages(tenant), {"tenant": tenant})
        with trace.span("search", chunks=len(chunks)):
            found = self.find(question, chunks) if chunks else []
        with trace.span("rerank", candidates=len(found)):
            kept = rerank(question, found, 3) if found else []
        out = {"state": "abstained", "answer": SORRY, "cost": 0.0,
               "sources": [{"id": k["id"], "file": k["file"], "content": k["content"], "score": round(k["score"], 2)} for k in kept]}
        if decide([k["score"] for k in kept]) != "answer":
            return out
        if not self.breaker.allow():
            return {**out, "state": "unavailable", "answer": DOWN}
        prompt = build_prompt(question, kept)
        try:
            with trace.span("model"):
                text = self.model(prompt)
        except Exception:
            self.breaker.record(False)
            return {**out, "state": "unavailable", "answer": DOWN}
        self.breaker.record(True)
        out["cost"] = answer_cost({"input": len(prompt) // 4, "output": len(text) // 4})
        text = safe_answer(text, self.allowed).strip()
        if "NOT FOUND" in text or check_citations(text, kept):
            return out
        return {**out, "state": "answered", "answer": text}

    def ask(self, tenant: str, question: str) -> dict:
        trace, start = Tracer(self.clock), self.clock()
        key = (tenant, question, self.index_version(tenant), PROMPT_VERSION)
        known = self.cache.get(*key)
        out = {**known, "cost": 0.0} if known else self.think(tenant, question, trace)
        if out["state"] == "answered" and not known:
            self.cache.put(out, *key)
        out = {**out, "cached": bool(known), "ms": round((self.clock() - start) * 1000, 1)}
        with self.store.tx() as db:
            db.execute("INSERT INTO answers (tenant, at, question, state, ms, cost, spans) VALUES (?, ?, ?, ?, ?, ?, ?)",
                       (tenant, start, question, out["state"], out["ms"], out["cost"], json.dumps(trace.spans)))
        return out
```

```play Follow one question through your pipeline
look :: Compare the known and the unknown question. How far does each one get before the answer is decided?
pick q = leave:A question the handbook answers, ceo:A question nobody wrote down, code:An error code :: Ask
pick day = normal:Normal, down:The model is down, cached:Asked a moment ago :: The situation
===
import json, time, toolkit, view
from store import Store
from intake import upload
from indexer import work_once
from pipeline import Pipeline
s = Store()
for d in toolkit.DOCS:
    if d["current"]: upload(s, d["owner"], d["id"] + ".txt", d["text"].encode(), 0)
while work_once(s, "w", time.time, lambda ts: [toolkit.embed(t) for t in ts]) != "idle": pass
def model(p):
    if day == "down": raise TimeoutError()
    return toolkit.model(p)
p = Pipeline(s, toolkit.embed, model, time.time)
question = {"leave": "How many vacation days do employees get?", "ceo": "What is the salary of the CEO?", "code": "What does error E-4012 mean?"}[q]
if day == "cached": p.ask("acme", question)
r = p.ask("acme", question)
view.message("You", question)
view.message("ContextTrace", r["answer"], {"answered": "good", "unavailable": "bad"}.get(r["state"], ""))
view.figures([["State", r["state"], ""], ["From the cache", "yes" if r["cached"] else "no", ""], ["Cost", f"${r['cost']:.5f}", ""]])
spans = [x["name"] for x in json.loads(s.rows("SELECT spans FROM answers ORDER BY id DESC LIMIT 1")[0]["spans"])]
view.tokens(spans or ["cache"], "The steps it went through")
view.table(["Score", "File", "Passage"], [[x["score"], x["file"], x["content"][:90] + "..."] for x in r["sources"]], "The passages it found")
```
