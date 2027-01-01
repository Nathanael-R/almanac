---
title: Document processing at scale
level: Advanced
time: 2 to 3 weeks
summary: Ten thousand mixed PDFs overnight: queues, retries, cost control and a review desk.
needs: multimodal, chunking, orchestration, reliability, cost-and-latency
book: 8:396-403; 10:472-474
terms: pipeline orchestration data processing multimodal documents parallel
---
Your invoice extractor works. Now an insurance company sends 10,000 files at six in the evening, and wants the results at eight in the morning. Some are photos taken at an angle. Some are 40 pages long. One is broken and crashes your program. At three in the morning, a server restarts. What is on the customer's screen at eight?

When you have finished, you can:

- divide the work into steps that can be repeated without harm
- lose workers in the middle of a run and still get every result exactly once
- choose the cheapest way to read each page that is good enough
- decide from data, not by feeling, what a person has to check

Build [A document factory](#/b/document-pipeline) in the app first, and keep your [Invoice extractor](#/p/invoice-extractor) at hand, because you will reuse it. The theory is in [images and documents](#/c/multimodal), [chunking](#/c/chunking), [durable execution](#/c/orchestration), [reliability](#/c/reliability) and [cost](#/c/cost-and-latency).

## What you are building

You are building a pipeline. It accepts large batches of scans, photos and digital PDFs, sorts them, extracts the data that belongs to each type, and sends doubtful results to people. Insurance, logistics, banking and healthcare all run something like this.

```flow
Upload -> Split into pages -> Classify -> Route | text, OCR or vision -> Extract -> Check -> Accept or review -> Export
Queue between each stage -> Failed jobs kept aside -> Dashboard
```

The first line shows the path of a document, and the second what keeps it moving. Between the steps are queues, lists of waiting work. So a slow step does not stop a fast one, and a broken file does not stop the others.

## Follow one bad page

Good pages teach you little. So follow a bad one: page 7 of a 40-page insurance claim, a photo of a form, taken at an angle.

1. **Split** writes 40 page records. Page 7 has no text layer, which means that it contains only a picture of text.
2. **Classify** says "claim form", but weakly. The pages next to it are claim forms too, and that raises the score. So never look at a page alone.
3. **Route** picks OCR, software that reads text from pictures. It is not sure about many words, so the page also goes to a vision model. Both outputs are kept.
4. **Extract** runs on each. The amounts differ: 1,450 and 7,450. A 1 and a 7, the classic.
5. **Check** notices the disagreement. Only this one field goes to a person, with its place marked on the picture.
6. The reviewer types `1`, `4`, `5`, `0`, Enter. The correction also becomes a test case.
7. **Export** waits until every page of the document is settled, because the receiver cannot use half a claim.

Nobody had to read the other 39 pages. That is what makes the system worth building.

## Every part, and why it exists

For this to work with 10,000 files, every step has to leave a record. Two words are new here. A **lease** is a job that a worker has borrowed for a limited time. **Dead letters** are jobs that have failed too often and were put aside.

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

## How the stages connect

The first two stages make the pipeline safe, the next two make it sensible, and the last two make it usable.

1. **One document.** Every step works, and its output is stored.
2. **Queues and workers.** Crashes do no harm.
3. **Routes.** Each page is read in the cheapest way that is good enough.
4. **Thresholds.** You know what may pass without a person.
5. **The review desk.** People check the rest quickly.
6. **The night run.** You can predict time and cost.

Do not begin with the speed. A fast pipeline that loses three documents in a night is worse than a slow one, because nobody knows which three.

## Stage 1: One document, every step

Ten thousand files are one file, many times. So take a single document through all the steps first, without queues and without workers.

1. Write each step as its own function: split, classify, route, extract, check.
2. After each step, save the output in object storage, under a name that you can predict, such as `doc/page/step/version`.
3. Let each step read its input from there, and not from the memory of the step before.
4. For the extraction, reuse your invoice extractor.

The third point seems clumsy with one file. But it means that you can improve the extraction next month and run it again without paying for the OCR a second time.

**Finished when** you can run any step again without the ones before it.

## Kill a worker and lose nothing

Now many workers will do these steps at the same time, and some will die. The worst moment is *after* the work and *before* the worker can report it. Then nobody knows that it is finished.

The usual answer is a lease. A worker borrows a job for a limited time. If it does not report back, the job becomes free again and another worker takes it. So some jobs will be done twice, on purpose. In this program there are 200 jobs, workers die after 15% of them, and two files always fail. Will there be 200 results?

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

There are 198 results and two dead letters. Together that is 200, so nothing was lost. 26 workers died after writing their result, so those jobs ran again. The other 8 extra attempts went to the two broken files, which were tried five times each and then put aside.

Why are there no duplicates, although 26 jobs ran twice? Because the result has a fixed key, `results[i]`, and the second result replaces the first. Change the key to `len(results)` and look at the damage.

## Stage 2: Queues and workers

Build this with real processes. The goal is that no crash, at any moment, can change the final result.

1. Create a job for each step of each page, with a lease.
2. Make every job **idempotent**: running it twice has the same effect as running it once. Fixed names for the outputs, as in stage 1, already do most of this.
3. When a job fails for a passing reason, wait a little longer before each new attempt.
4. After five attempts, move the job to the dead letters, with the reason.
5. Write a small script that kills workers at random, and let it run during your tests.

**Finished when** you kill workers at random during a run of 500 and end with exactly 500 results.

## Stage 3: Choose the cheapest route that works

The pipeline is reliable now, and perhaps far too expensive. There are three ways to read a page:

- the **text layer**, if the file has one: free and exact
- **OCR**: cheap, and good on clean scans
- a **vision model**: the most expensive, and the best on photos and tables

1. Try them in this order, and go on only if the result is not good enough.
2. Define "not good enough" with something you can measure, such as too few letters, or a low confidence from the OCR.
3. Record the route and the cost of every page.
4. Take 100 pages of each type and compare the accuracy of the routes.

**Finished when** you have accuracy and cost per route, and can defend your rule for choosing.

## Stage 4: Decide what needs a person

Some results are wrong. If people check everything, you have saved nothing. If they check nothing, the mistakes go out. So where is the line?

Do not ask the model how sure it is, because it is often sure and wrong. Combine signals that you can measure: failed checks, two routes that disagree, poor OCR quality, an unusual amount, a new supplier. Together they give each document a risk between 0 and 1.

The next program invents 4,000 documents with such a risk, and tries four limits. Everything below the limit passes without a person. What do you gain with a higher limit, and what does it cost?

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

With a limit of 0.20, 74% pass automatically, and almost 5% of those are wrong. With 0.05 only 26% pass, and about 1% of those are wrong. There is no free choice here. If neither is good enough, you need better signals, and not another limit.

Do the same with your own documents, and let the people who pay for the mistakes choose the row.

**Finished when** the business can choose from a table such as "70% automatic with 0.5% errors".

## Stage 5: The review desk

The line is drawn, and everything above it lands with a person. If each review takes two minutes, 2,000 doubtful documents are more than 60 hours of work. So the speed of this page decides whether the whole project pays.

1. Show the picture of the page beside a form, with the doubtful value marked in both.
2. Show only the doubtful fields. People check fields, not documents.
3. Make it work with the keyboard alone: type, Enter, next.
4. Save every correction as a test case. This is the best data you will ever get, and it is free.

Then sit beside somebody who uses it, and say nothing. You will see what is in the way.

**Finished when** a review takes under 20 seconds, and you have measured it.

## Stage 6: The night run

Every part has been tested on its own. Now run everything, as on the evening from the beginning.

1. Before you start, write down your guess: when will it finish, and what will it cost?
2. Set a limit for the total spending. A mistake in a loop should end the run, not your budget.
3. Use the provider's batch API where possible. It is slower and cheaper, and at night nobody is waiting.
4. Process 2,000 or more pages.
5. Watch four numbers: pages per minute, the age of the oldest job, the failure rate, and the cost per document.

Compare the result with your guess. If it is far off, find out which step you misjudged.

**Finished when** you can predict the finishing time and cost within 20%.

## Decisions you will have to defend

Much of this brief is about plumbing, and for plumbing there are finished products. So you will be asked why you built your own. Here are the honest answers.

| Question | Start with | Change when |
|---|---|---|
| Workflow engine or your own tables? | Your own, to learn it | Many steps, long waits and people in the middle: an engine such as Temporal |
| How long is a lease? | Several times the slowest normal job | Jobs vary greatly: let workers renew it |
| One prompt for all types, or one each? | One for each type | Never one giant prompt: a fix for one breaks another |
| Batch API? | For the night run | Someone is waiting for the result |

## When the numbers move, look here first

At night nobody watches, so the numbers have to speak for themselves in the morning. These three patterns come up again and again.

- **The oldest job keeps getting older, workers look busy.** A poison job is being tried for ever, or a lease is shorter than the work.
- **Review rate jumps for one customer.** They bought a new scanner. Compare image size and angle with last week.
- **Cost rises, volume is flat.** More pages fall through to vision. Check OCR first.

## What breaks in production

The third row is the worst one here. The others cost time or money. That one shows a stranger somebody's medical report.

| Failure | Why | Defence |
|---|---|---|
| One bad file blocks the rest | It is retried for ever | Attempt limit, dead-letter list |
| The provider limits you at 02:00 | All workers start together | Shared rate limiter |
| Page 7 belongs to another customer | Wrong split | Check identifiers on each page |
| Cost doubles silently | More pages take the vision route | Alert on the route mix |

## Dropped into a system like this at work

There is a pipeline, and people complain that it is slow. Before you look at the code, ask:

- How old is the oldest unprocessed job?
- What is in the list of dead letters, and who reads it?
- Is every step safe to repeat?
- How were the thresholds chosen?

The first two can be answered in five minutes, and often they already explain the complaint.

## What to remember

- Work will run twice. Fixed names and unique keys make that harmless.
- Put a file aside after a few failures, so that it cannot block the rest.
- Read each page in the cheapest way that is good enough, and measure "good enough".
- Draw the line between automatic and manual from data.
- The speed of the review page decides whether the project pays.

In this pipeline every step was known in advance. In the next system the steps are decided on the way: [Research agent and MCP server](#/p/research-agent).

```quiz
Q: What makes a pipeline step safe to retry?
+ Running it twice has the same effect as once
- It is fast
- It logs errors
> Queues usually deliver at least once, so repeats will happen. Fixed output names and unique keys make them harmless.
```
