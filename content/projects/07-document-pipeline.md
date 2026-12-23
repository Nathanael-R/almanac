---
title: Document processing at scale
level: Advanced
time: 2 to 3 weeks
summary: Ten thousand mixed PDFs overnight: queues, retries, cost control and a review desk.
needs: multimodal, chunking, orchestration, reliability, cost-and-latency
book: 8:396-403; 10:472-474
terms: pipeline orchestration data processing multimodal documents parallel
---
## What you are building

A pipeline that accepts large batches of scans, photos and digital PDFs, sorts them, extracts data by document type, and sends doubtful results to people. Insurance, logistics, banking and healthcare all run something like this.

```flow
Upload -> Split into pages -> Classify -> Route | text, OCR or vision -> Extract -> Check -> Accept or review -> Export
Queue between each stage -> Failed jobs kept aside -> Dashboard
```

## Stage 1: One document, every step

Get one file through, and save the output of each step in object storage under a predictable name. Reuse the invoice extractor.

**Finished when** you can run any step again without the ones before it.

## Stage 2: Queues and workers

Create a job per step. Each job must be **idempotent**: running it twice gives one result. Retry temporary errors with backoff, and move jobs to a dead-letter list after five attempts, with the reason.

**Finished when** you kill workers at random during a run of 500 and end with exactly 500 results.

## Stage 3: Choose the cheapest route that works

Try the text layer first, then OCR, then a vision model. Record the route and cost of every page.

**Finished when** you have accuracy and cost per route, and can defend your rule for choosing.

## Stage 4: Decide what needs a person

Do not ask the model how sure it is. Combine measurable signals: failed checks, disagreement between two extraction routes, poor OCR quality, an unusual amount, a new supplier.

```python run Set the threshold from data
import random
random.seed(5)
docs = []
for _ in range(4000):
    risk = random.betavariate(1, 6)                      # your combined signal, 0 to 1
    docs.append((risk, random.random() < risk * 0.5))    # was it actually wrong?
for cut in (0.05, 0.1, 0.2, 0.3):
    auto = [wrong for risk, wrong in docs if risk < cut]
    print(f"accept below {cut:.2f}: {len(auto) / len(docs):4.0%} automatic, {sum(auto) / len(auto):.2%} of those wrong")
```

**Finished when** the business can choose from a table such as "70% automatic with 0.5% errors".

## Stage 5: The review desk

Show the page image with the value highlighted beside a form. Make it possible to work by keyboard only. Save corrections as evaluation cases.

**Finished when** a review takes under 20 seconds, and you have measured it.

## Stage 6: The night run

Process 2,000 or more pages. Limit total spending, use the batch API where possible, and watch pages per minute, the age of the oldest job, failure rate and cost per document.

**Finished when** you can predict the finishing time and cost within 20%.

## Every part, and why it exists

| Part | Holds or does | Rule |
|---|---|---|
| Batch | One customer upload, with counts by status | People ask about batches, not pages |
| Document, page | Hash, type, route, status | Pages fail one at a time, not whole files |
| Artifact store | `doc/page/step/version` → output | Any step can run again from the output before it |
| Job | Step, attempts, next try, holder, lease end | A lease that ends frees the work of a dead worker |
| Dead letters | Failed job and its reason | Someone looks at it every day, or it is a bin |
| Route table | Type → text, OCR or vision, with measured accuracy and cost | Changed with data, not opinions |
| Review item | Doubtful fields only, with position on the page | People check fields, not documents |
| Export log | What was sent, when, and the receiver's answer | Lets you prove what you sent, and send again safely |

## Follow one bad page

Page 7 of a 40-page claim is a photo of a form, taken at an angle.

1. **Split** writes 40 page records. Page 7 has no text layer.
2. **Classify** says "claim form", weakly. The neighbours are claim forms too, which raises the score. Order carries information, so do not classify pages alone.
3. **Route** picks OCR. Mean word confidence is low, so it goes on to vision. Both outputs are kept.
4. **Extract** runs on each. The amounts differ: 1,450 and 7,450. A 1 and a 7, the classic.
5. **Check** marks the disagreement. Only that field goes to review, with its box on the image.
6. The reviewer types `1`, `4`, `5`, `0`, Enter. The correction becomes an evaluation case.
7. **Export** waits until every page of the document is settled, because the receiver cannot take half a claim.

## Kill a worker and lose nothing

```python run Leases, retries and dead letters
import random
random.seed(3)
jobs = {i: {"state": "waiting", "tries": 0, "lease": 0} for i in range(200)}
results, clock, deaths = {}, 0, 0
POISON = {13, 77}                      # files that always fail

while any(j["state"] in ("waiting", "held") for j in jobs.values()):
    clock += 1
    for i, j in jobs.items():          # a lease that ran out frees the job
        if j["state"] == "held" and j["lease"] < clock:
            j["state"] = "waiting"
    ready = [i for i, j in jobs.items() if j["state"] == "waiting"][:8]
    for i in ready:
        j = jobs[i]
        j.update(state="held", tries=j["tries"] + 1, lease=clock + 3)
        if i in POISON:
            j["state"] = "dead" if j["tries"] >= 5 else "waiting"
            continue
        results[i] = f"output {i}"     # same key every time, so doing it twice is harmless
        if random.random() < 0.15:     # killed after the work, before saying so
            deaths += 1
            continue
        j["state"] = "done"

print(f"{deaths} workers killed, {len(results)} results")
print("dead letters:", [i for i, j in jobs.items() if j["state"] == "dead"])
print("extra attempts:", sum(j["tries"] for j in jobs.values()) - len(jobs))
```

Workers died *after* writing their result, so those jobs ran twice. The count is still right because the result has a fixed key. Change the key to `len(results)` and look at the damage.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Workflow engine or your own tables? | Your own, to learn it | Many steps, long waits and people in the middle: an engine such as Temporal |
| How long is a lease? | Several times the slowest normal job | Jobs vary greatly: let workers renew it |
| One prompt for all types, or one each? | One for each type | Never one giant prompt: a fix for one breaks another |
| Batch API? | For the night run | Someone is waiting for the result |

## When the numbers move, look here first

- **The oldest job keeps getting older, workers look busy.** A poison job is being tried for ever, or a lease is shorter than the work.
- **Review rate jumps for one customer.** They bought a new scanner. Compare image size and angle with last week.
- **Cost rises, volume is flat.** More pages fall through to vision. Check OCR first.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| One bad file blocks the rest | It is retried for ever | Attempt limit, dead-letter list |
| The provider limits you at 02:00 | All workers start together | Shared rate limiter |
| Page 7 belongs to another customer | Wrong split | Check identifiers on each page |
| Cost doubles silently | More pages take the vision route | Alert on the route mix |

## Dropped into a system like this at work

Ask: how old is the oldest unprocessed job? What is in the dead-letter list, and who reads it? Is every step safe to repeat? How are thresholds chosen?

```quiz
Q: What makes a pipeline step safe to retry?
+ Running it twice has the same effect as once
- It is fast
- It logs errors
> Queues usually deliver at least once, so repeats will happen. Fixed output names and unique keys make them harmless.
```
