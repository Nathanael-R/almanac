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
The personnel department uploads a new version of the handbook. The simple way: delete the old chunks, calculate the new vectors, and save the new chunks. During this minute, the handbook does not exist. Whoever asks about leave right now is told: "I could not find that." And if the embedding service fails in the middle, the minute becomes a night.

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

## Build first, then switch

The better way: build the new version **next to** the old one. As long as it is not complete, everybody gets the old one. Then change a single number, `live`, and everybody gets the new one. There is no moment in between.

```python
index = {"handbook": {"live": 1, "next": 2, "versions": {1: ["20 days"]}}}
entry = index["handbook"]

entry["versions"][2] = ["25 days"]
print("while building:", entry["versions"][entry["live"]])
entry["live"] = 2
print("after switching:", entry["versions"][entry["live"]])
```

```output
while building: ['20 days']
after switching: ['25 days']
```

Such a change that happens completely or not at all is called **atomic**.

## Who was first?

Two versions are uploaded shortly after one another. Two workers begin. The first is slow, and finishes last. If it now simply sets `live`, the old text replaces the new one.

So the number is given out at the **start** of the work, not at the end. Whoever started later has the higher number, and so the newer text. A lower one must not replace a higher one:

```python
live = 0
for version, text in [(2, "newest, finished first"), (1, "older, finished last")]:
    if version < live:
        print("refused:", text)
    else:
        live = version
        print("live:", text)
```

```output
live: newest, finished first
refused: older, finished last
```

Keep the previous version for a while. If the new one is bad, you can go back in a second, which is called a [[rollback]].

```predict
Q: A new version arrives, but cutting it results in no chunks at all, because the file is a scanned picture. What should `publish` do?
- Make it live, since it is the newest >> Then the handbook is empty, and nobody finds anything.
+ Refuse, and keep the old one >> An empty result is nearly always a mistake. Yesterday's handbook is better than none.
- Delete the document >> Nobody asked for that.
```

```build
=== task
`publish(index, doc, version, chunks)` accepts everything so far.

1. Return `False` if there are no chunks, or if `version` is lower than the one that is live.
2. At the end, delete all but the two highest versions.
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

## What you have now

A document can be replaced while a hundred people ask about it. This pattern, building beside it and then switching over, is used for whole services as well.

The fourth stage is finished: documents become searchable by themselves. Now for the heart of the project, the answer. It begins with the question of who may see what.

```work Marta, database admin
"We're changing the embedding model. Can we do the [[migration]] on Friday evening with some downtime?"
- "Sure, two hours should do." >> If embedding takes longer, you spend the night on it. And no downtime is needed.
+ "No downtime needed. We [[backfill]] a second index beside the first, compare, then switch." >> The slow part happens beside the live system, and the switch takes a moment. Going back takes a moment too.
- "We can mix old and new vectors for a while." >> Vectors from two models cannot be compared. Every score would be noise.
```
