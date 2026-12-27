---
title: Swap an index while people use it
stage: Index it by itself
file: reindex.py
node: worker
gives: Documents can change without a moment of missing answers
prod: You build the new index next to the old one and switch over when it's ready. Elasticsearch does the switch with an index alias. In Postgres you'd use a `live_version` column or a view. Either way, nobody searches a half-built index.
deep: deployment#Changing an index without anyone noticing | chunking#Keep it current | deployment#Database changes
repo: chunking.py
probe: def reindex_document_with_headings :: You already embed before you delete, so a failed embedding loses nothing. That was a good instinct.
---
Suppose HR uploads an updated employee handbook. The tempting shortcut is to delete the old chunks, re-embed the new PDF, and insert the fresh rows, but while those embedding calls are in flight, the handbook vanishes from search, and anyone asking about annual leave gets a flat "I could not find that."

Instead, build the new version beside the live one and flip a single pointer once every chunk is ready. Assigning version numbers at the *start* of each job also protects against a sneaky race: if two edits kick off back to back and the older job finishes late, checking the version stops it from overwriting newer text, while keeping one previous version gives you an instant rollback.

```play Someone asks during the update
look :: In which case does somebody hear “no such document”?
select way = delete then add, build then swap :: Method
pick t = 5:In the middle, 0:At the start, 10:At the end :: The question arrives
===
import view
rows = [("Old chunks", 0, 2, "live", "good"), ("New chunks", 8, 10, "live", "good"), ("Work", 2, 8, "embedding")] if way == "delete then add" else [("Old chunks", 0, 8, "live", "good"), ("New chunks", 8, 10, "live", "good"), ("Work", 2, 8, "embedding")]
rows.append(("Question", max(0, t - .3), t + .3, "?"))
view.lanes(rows, end=10.5)
gone = way == "delete then add" and 2 <= t < 8
view.message("ContextTrace", "I could not find that in the documents." if gone else "You get 25 days of leave.", "bad" if gone else "good")
```

```build
=== task
Write the swap. New chunks get the next `version` number. Only when **all** are ready does `live` move to it. An older job that finishes late must not replace a newer version.
=== starter
def start_version(index: dict, doc: str) -> int:
    """index[doc] = {"live": 1, "next": 2, "versions": {1: [...]}}"""
    entry = index.setdefault(doc, {"live": 0, "next": 1, "versions": {}})
    version = entry["next"]
    entry["next"] += 1
    return version

def publish(index: dict, doc: str, version: int, chunks: list) -> bool:
    entry = index[doc]
    entry["versions"][version] = chunks
    entry["live"] = version
    return True

def live_chunks(index: dict, doc: str) -> list:
    entry = index.get(doc)
    return entry["versions"].get(entry["live"], []) if entry else []
=== lines
version = entry["next"] :: The number is taken at the *start*. It records who began last, which is the one with the newest text, no matter who finishes last.
entry["live"] = version :: One small write that changes everything at once: an **atomic** switch. Readers see all of the old or all of the new, never a mixture. The same trick releases whole services, where it is called **blue-green**.
return True :: Two edits in a row start two jobs. If the first is slow, it ends last and puts yesterday's text back. This function has to say no.
def live_chunks :: Every read goes through this one door. As SQL: `WHERE version = documents.live_version`. Forget it in one query and that query shows old text.
=== check
A new version goes live :: _run([1]) == (True, ["v1"])
A late old job is refused :: _late() == (False, ["v2"]) :: If `version < entry["live"]`, return False and change nothing.
An empty result is refused :: _empty() == (False, ["v1"]) :: A parser that failed without raising an error gives no chunks. Do not replace a good document with nothing.
Old versions are cleaned up, except one :: _kept() == [2, 3] :: Keep the live one and the one before it. That is your way back.
=== helpers
def _run(vs):
    i = {}
    ok = [publish(i, "h", start_version(i, "h"), [f"v{v}"]) for v in vs]
    return ok[-1], live_chunks(i, "h")
def _late():
    i = {}
    a, b = start_version(i, "h"), start_version(i, "h")
    publish(i, "h", b, ["v2"])
    return publish(i, "h", a, ["v1"]), live_chunks(i, "h")
def _empty():
    i = {}
    publish(i, "h", start_version(i, "h"), ["v1"])
    return publish(i, "h", start_version(i, "h"), []), live_chunks(i, "h")
def _kept():
    i = {}
    for v in (1, 2, 3):
        publish(i, "h", start_version(i, "h"), [f"v{v}"])
    return sorted(i["h"]["versions"])
=== hint
Start `publish` with `if not chunks or version < entry["live"]: return False`. End by keeping the two highest versions in `entry["versions"]`.
=== solution
def start_version(index: dict, doc: str) -> int:
    """index[doc] = {"live": 1, "next": 2, "versions": {1: [...]}}"""
    entry = index.setdefault(doc, {"live": 0, "next": 1, "versions": {}})
    version = entry["next"]
    entry["next"] += 1
    return version

def publish(index: dict, doc: str, version: int, chunks: list) -> bool:
    entry = index[doc]
    if not chunks or version < entry["live"]:
        return False
    entry["versions"][version] = chunks
    entry["live"] = version
    for old in sorted(entry["versions"])[:-2]:
        del entry["versions"][old]
    return True

def live_chunks(index: dict, doc: str) -> list:
    entry = index.get(doc)
    return entry["versions"].get(entry["live"], []) if entry else []
```

```work Marta, database admin
"We're changing the embedding model. Can we do the [[migration]] on Friday evening with some downtime?"
- "Sure, two hours should do." >> If embedding takes longer, you spend the night on it. And no downtime is needed.
+ "No downtime needed. We [[backfill]] a second index beside the first, compare, then switch." >> The slow part happens beside the live system, and the switch takes a moment. Going back takes a moment too.
- "We can mix old and new vectors for a while." >> Vectors from two models cannot be compared. Every score would be noise.
```
