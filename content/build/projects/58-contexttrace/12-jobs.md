---
title: A job queue that loses nothing
stage: Index it by itself
file: jobs.py
node: worker
gives: A crashed worker's document is picked up by another
prod: With `SELECT ... FOR UPDATE SKIP LOCKED`, Postgres can be your job queue. Celery, SQS and RabbitMQ get the same result by hiding a job from other workers for a while.
deep: architecture#Request, stream or job? | orchestration#Durable execution: the rules | reliability#Exactly once does not exist
repo: chunking.py
probe: processing :: You set `processing` but never commit it. If the worker dies, the row still says `pending`, as if nobody had started.
---
An upload answers at once, and leaves a row with the status `pending`. Cutting a document and calculating its vectors takes a minute, and nobody wants to wait for that. So a second program does it in the background, a [[worker]]. It looks for the next open job, does it, and looks for another.

That sounds easy. But suppose a row says `processing`. Is somebody working on it right now? Or did the worker die an hour ago? The row looks exactly the same in both cases.

## Borrow, do not own

The solution is a [[lease]], like a book from a library. A worker does not get the job for ever, but only until a certain time. If it finishes, fine. If it dies, the time runs out, and somebody else may take the job:

```python
def free(job, now):
    return job["status"] == "pending" or (job["status"] == "processing" and job["until"] < now)

print(free({"status": "pending"}, 100))
print(free({"status": "processing", "until": 130}, 100))
print(free({"status": "processing", "until": 90}, 100))
```

```output
True
False
True
```

The second job is still on loan. The third one is overdue, so it is free again.

How long should the time be? See for yourself what happens if it is too short or too long:

```play Kill a worker
look :: When is a job done twice, and when is it done late?
pick case = normal:Normal, slow:The job takes longer than the lease, long:A very long lease :: The situation
check crash = on :: Worker 1 crashes after 5 seconds
===
lease, job = {"normal": (30, 20), "slow": (15, 40), "long": (60, 20)}[case]
import view
end = max(lease + job, job) + 10
rows = [("Worker 1", 0, 5, "crash", "bad")] if crash else [("Worker 1", 0, job, "indexing", "good")]
second = crash or job > lease
if second: rows.append(("Worker 2", lease, lease + job, "indexing", "good" if crash else "bad"))
rows.append(("Lease", 0, lease, "borrowed"))
view.lanes(rows, end=end)
view.say(f"The document waits {lease - 5} s after the crash, then worker 2 takes it." if crash else "The job outlives its lease, so two workers index the same document. Renew the lease while working, or make it longer." if second else "Done before the lease ends. Nobody else touches it.", "bad" if second and not crash else "good")
```

## The one who comes back

There is one more situation. Worker 1 froze for a minute, and its time ran out. Worker 2 has taken the job. Now worker 1 wakes up, and reports proudly: "Finished!" That must not count, because the job is no longer its own. So whoever finishes a job has to show that they still have it.

```predict
Q: Two workers do this at the same moment: look for a pending job, then set it to processing. What happens?
- The database lets only one of them read the row >> Reading locks nothing. Both see it.
+ Both take the same job >> Between looking and changing there is a small gap, and both are in it. So looking and taking must be **one** step. In lesson 35 a transaction takes care of that.
- One of them gets an error >> There is no error at all, and that is what makes it so hard to find.
```

```build
=== task
1. In `claim`, also hand out jobs that are `processing` with an `until` in the past.
2. When a job is taken, set `status`, `worker`, `until` (now + lease), and add 1 to `attempts`.
3. In `finish`, return `False` if the job is not `processing`, or if it belongs to another worker.
=== starter
def claim(jobs: list[dict], worker: str, now: float, lease: float = 30) -> dict | None:
    for job in sorted(jobs, key=lambda j: j["created"]):
        if job["status"] == "pending":
            job["status"] = "processing"
            return job
    return None

def finish(job: dict, worker: str) -> bool:
    job["status"] = "completed"
    return True
=== lines
sorted(jobs :: Oldest first is a **queue**: first in, first out. Without an order, an unlucky document can wait forever while newer ones pass it. That is called starvation.
if job["status"] == "pending" :: `pending → processing → completed or failed` is a **state machine**. Write down which moves are allowed and most "impossible" bugs become a line of code that says no.
job["status"] = "processing" :: In Postgres, looking and taking become one statement: `UPDATE … WHERE id = (SELECT id … FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`. `SKIP LOCKED` lets ten workers pick ten different rows without waiting for each other. Then **commit**, or nobody else can see it.
def finish :: Worker 1 froze for a minute, lost its lease, and now wakes up and reports success. Worker 2 is half-way through the same document. Whoever does not hold the lease must be refused.
=== check
Takes the oldest pending job :: claim(_jobs(), "w1", 0)["id"] == 1
Records who has it and until when :: (lambda j: (j["worker"], j["until"]))(claim(_jobs(), "w1", 100)) == ("w1", 130) :: Set `worker` and `until = now + lease`.
Counts the attempt :: claim(_jobs(), "w1", 0)["attempts"] == 1
A live lease is respected :: (lambda js: (claim(js, "w1", 0), claim(js, "w2", 5))[1]["id"])(_jobs()) == 2
An expired lease is taken over :: (lambda js: (claim(js, "w1", 0), claim(js, "w2", 31))[1]["id"])(_jobs()) == 1 :: `job["status"] == "processing" and job["until"] < now`
The old worker cannot finish it :: (lambda js: (claim(js, "w1", 0), finish(claim(js, "w2", 31), "w1"))[1])(_jobs()) is False :: Compare `job["worker"]` with `worker`.
=== helpers
def _jobs():
    return [{"id": 2, "created": 5, "status": "pending", "attempts": 0}, {"id": 1, "created": 1, "status": "pending", "attempts": 0}]
=== hint
`free = job["status"] == "pending" or (job["status"] == "processing" and job["until"] < now)`. On success: `job.update(status="processing", worker=worker, until=now + lease, attempts=job["attempts"] + 1)`.
=== solution
def claim(jobs: list[dict], worker: str, now: float, lease: float = 30) -> dict | None:
    for job in sorted(jobs, key=lambda j: j["created"]):
        expired = job["status"] == "processing" and job["until"] < now
        if job["status"] == "pending" or expired:
            job.update(status="processing", worker=worker, until=now + lease, attempts=job["attempts"] + 1)
            return job
    return None

def finish(job: dict, worker: str) -> bool:
    if job["status"] != "processing" or job.get("worker") != worker:
        return False
    job["status"] = "completed"
    return True
```

## What you have now

A queue that survives the death of a worker. In rare cases, a job is done twice. That is no problem here, because indexing the same document twice gives the same result. You remember the word from lesson 1: idempotent.

`attempts` counts the tries. What for? Some jobs fail, and then you need to decide how to go on.

```work Dele, platform
"Your queue is [[at-least-once]]. Is the consumer okay with that?"
- "I'll set it to exactly-once." >> No queue can promise that across a crash. The promise has to come from your code.
+ "Yes. Indexing the same document twice gives the same chunks." >> At-least-once delivery plus an [[idempotency|idempotent]] consumer is the standard answer, everywhere.
- "Yes, duplicates are rare." >> Rare at ten documents is daily at ten thousand.
```
