---
title: Two stores, one truth
stage: Take in a document
file: cleanup.py
node: store
gives: A crash between two stores leaves nothing lying around
prod: You'll run into this in any app that keeps its files outside the database. Look for a status column, and for a nightly job that deletes files nobody points to.
deep: reliability#Do it once | reliability#Exactly once does not exist
repo: main.py
probe: delete_document_content\(storage_key\) :: Your error path still deletes the file straight away. That is the line this step is about.
---
An uploaded file is stored in two places. The file itself goes to a file store, for example [[object-storage|S3]], because databases are not made for large files. The information about it (name, owner, status) becomes a row in the database.

What if the server crashes between the two? Then there is a file, but no row that knows about it. A database can combine several changes in a [[transaction]], so that all of them happen or none. But no transaction covers two different systems. This problem is called [[dual-write]].

## The obvious repair is dangerous

"If saving the row fails, delete the file again." That sounds right. But the fingerprint is the name of the file, so two people who upload the same handbook share **one** file. Look at what can happen when both do it at the same moment:

```play Two people upload the same file at the same moment
select fix = delete at once, nightly sweep :: When a commit fails
===
import view
steps = [("Ada", 0, 2, "S3 upload"), ("Ada", 2, 4, "commit fails", "bad")]
if fix == "delete at once":
    steps += [("Bayo", 3, 5, "S3 upload, same key"), ("Bayo", 5, 6, "commit ok", "good"), ("Ada", 6, 7, "deletes the file", "bad")]
else:
    steps += [("Bayo", 3, 5, "S3 upload, same key"), ("Bayo", 5, 6, "commit ok", "good"), ("Sweep", 8, 9, "row exists: keep", "good")]
view.lanes(steps, end=9)
view.say("Bayo's document now points at a file that is gone. Nobody gets an error today. Someone gets one next month." if fix == "delete at once" else "Nothing is deleted in the heat of the moment. The sweep checks later, when the facts have settled.", "bad" if fix == "delete at once" else "good")
```

Each of the two did everything right, and together they caused damage. This is a [[race-condition]]: the result depends on who happens to be faster. Such mistakes are rare, hard to repeat, and unpleasant.

## Clean up later, when things are calm

So delete nothing in a hurry. Instead, a job runs every night and looks for files that no row knows about, called **orphans**. An orphan costs almost nothing for a day. The opposite, a row whose file is missing, is a customer without a document. If you have to choose between two mistakes, choose the cheap one.

But careful: a file without a row may also belong to an upload that is running right now. So the job looks at the age as well. Only what is older than an hour can go:

```python
now = 10_000
files = {"a": 100, "b": 200, "c": 9_900}
rows = {"a"}
for key, uploaded in files.items():
    print(key, "| known:", key in rows, "| age:", now - uploaded)
```

```output
a | known: True | age: 9900
b | known: False | age: 9800
c | known: False | age: 100
```

"a" is known, "c" is only 100 seconds old, and only "b" may be deleted.

```predict
Q: The nightly job had no minimum age. What would go wrong?
- Nothing, a file without a row is always rubbish >> Think of the moment between storing the file and saving the row.
+ It could delete a file whose row is just about to be saved >> Then the job itself would cause the damage it is supposed to prevent.
- It would take too long >> It would even be a little faster.
```

```build
=== task
`orphans(files, rows, now, grace)` returns all keys at the moment. `files` maps each key to the time of the upload, and `rows` contains the keys the database knows.

Return only those that are **not** in `rows` and are older than `grace` seconds, in sorted order.
=== starter
def orphans(files: dict, rows: set, now: float, grace: float = 3600) -> list[str]:
    """files maps storage key -> upload time in seconds. rows holds the keys the database knows."""
    return [key for key in files]
=== lines
def orphans :: An **orphan** is a file no row points to. It costs a fraction of a cent, so waiting a night is fine. The opposite, a row whose file is missing, breaks a customer. When you must choose which mistake to risk, choose the cheap one.
grace :: The **grace period** protects uploads happening right now: file already there, row not committed yet. Without it, this job would create the very bug it is meant to fix.
rows: set :: A `set` answers "is it in here?" at once, however large. With a list, a million files against a million rows would take all night.
=== check
Finds a file with no row :: orphans({"a": 0, "b": 0}, {"a"}, 9999) == ["b"] :: Keep only the keys that are not in `rows`.
Leaves fresh uploads alone :: orphans({"new": 9990}, set(), 9999) == [] :: Compare `now - uploaded` with `grace`.
Sorted :: orphans({"c": 0, "b": 0, "a": 0}, set(), 9999) == ["a", "b", "c"]
Never touches a known file :: orphans({"a": 0}, {"a"}, 1e9) == []
=== hint
`for key, uploaded in files.items()`, with two conditions, inside `sorted(...)`.
=== solution
def orphans(files: dict, rows: set, now: float, grace: float = 3600) -> list[str]:
    """files maps storage key -> upload time in seconds. rows holds the keys the database knows."""
    return sorted(key for key, uploaded in files.items() if key not in rows and now - uploaded > grace)
```

## What you have now

An order that survives any crash: first the file, then the row, and every night the cleaner. Remember this sentence, because reviewers like to ask about it.

The database and the file store both need an address and a password. What if one of these is missing?

```play Run the sweep
look :: A file without a row may be rubbish, or an upload that is still running.
pick age = 10:10 minutes ago, 45:45 minutes ago, 120:2 hours ago :: The unknown file arrived
===
from cleanup import orphans
import view
files = {"handbook": 0, "mystery": 7200 - age * 60}
gone = orphans(files, {"handbook"}, 7200)
view.table(["File", "Row in Postgres", "Age", "Sweep"], [[k, "yes" if k == "handbook" else "no", f"{(7200 - t) // 60:.0f} min", "delete" if k in gone else "keep"] for k, t in files.items()])
view.say("Old enough and still unknown: safe to remove." if gone else "It might be an upload in progress. Leave it.")
```

```work Ines, reviewing your pull request
"There's a [[dual-write]] here. What cleans up if the pod dies between the two?"
- "The except block does." >> A dead process runs no except block. Ines is asking about precisely that case.
+ "File first, then row. A nightly sweep removes files without a row after an hour." >> Order, cleaner and grace period in one sentence. The review moves on.
- "I'll put both in one transaction." >> Tempting, but S3 cannot join a Postgres transaction. Nobody can offer that.
```
