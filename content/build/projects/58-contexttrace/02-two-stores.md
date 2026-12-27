---
title: Two stores, one truth
stage: Take in a document
file: cleanup.py
node: store
gives: A crash between S3 and Postgres leaves nothing lying around
prod: You'll run into this in any app that keeps its files outside the database. Look for a status column, and for a nightly job that deletes files nobody points to.
deep: reliability#Do it once | reliability#Exactly once does not exist
repo: main.py
probe: delete_document_content\(storage_key\) :: Your error path still deletes the file straight away. That is the line this step is about.
---
Your upload writes the file to [[object-storage|S3]] and the row to Postgres. No [[transaction]] covers both. This is called a [[dual-write]], and it can stop half-way. You saw that coming and delete the file when the commit fails. That fix has a hole in it.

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

That is a [[race-condition]]: each request is correct alone, and wrong when they overlap. Your key is the content hash, so both share one file.

```build
=== task
Write the nightly job. Return the keys that are safe to delete: files with **no row** that are also **older than an hour**. Sort them.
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
