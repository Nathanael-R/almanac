---
title: Invoice extractor
level: Starter
time: about 1 week
summary: Turn messy invoices into checked, structured records, and know exactly how often you are wrong.
needs: model-apis, prompting, structured-output
book: 2:99-105; 5:220-235
terms: structured outputs extraction validation prompt
---
## What you are building

A command that reads a folder of invoices as text and writes one validated JSON record each, plus a list of those a person must check. Every company has some version of this: receipts, CVs, claims, lab results.

```flow
Text file -> Extract | model with a schema -> Check | totals, dates, duplicates -> Accept, or repair once -> Records and review list
```

## Stage 1: Make an evaluation set before any code

Collect 25 invoices. Write your own or find public samples, never a client's. Include one with no invoice number, one with a discount, one in another currency, one with a total that is wrong on the page, and one that is not an invoice. Type the right answer for each into `expected.json`.

**Finished when** you can say what "correct" means for each field, including the wrong total. (Copy what is printed, and flag it.)

## Stage 2: The simplest thing

One call with a schema. Print the results beside the expected ones and score each field separately: supplier, number, date, currency, lines, total.

```python The score that matters
fields = ["supplier", "number", "date", "currency", "total"]
for f in fields:
    right = sum(got[f] == want[f] for got, want in zip(results, expected))
    print(f"{f:10s} {right}/{len(expected)}")
```

**Finished when** you have a baseline table, however bad.

## Stage 3: Rules that do not trust the model

Add the checks from chapter 13: lines add up to the total, the date is plausible, the currency is known, the same supplier and number has not been seen. On failure, send the errors back once. If it still fails, put it on the review list with a reason.

**Finished when** every wrong record is either fixed or on the review list. The number to push to zero is *wrong and not flagged*.

## Stage 4: Improve with evidence

Group the failures. Change one thing at a time and keep a log with change, score and cost. Compare a small and a large model, and calculate the cost per correct invoice, including review time.

**Finished when** your log has at least five rows and one of them is a change that did not help.

## Stage 5: Make it a tool

Process files in parallel with a limit, skip files already done (by hash), continue after a crash, and print a summary with counts, cost and time.

**Finished when** you can stop it half-way and run it again without paying twice.

## Every part, and why it exists

| Part | What it holds or does | What goes wrong without it |
|---|---|---|
| `inbox/` | Original files, never edited | You cannot re-run after improving the prompt |
| `documents` table | File hash, name, arrival time, status | The same file is paid for twice |
| Extractor | Prompt version, schema, one model call | Prompts change and nobody knows which made a record |
| `extractions` table | Raw reply, parsed fields, model, prompt version, tokens, cost | No way to compare versions or explain a record |
| Checker | Plain functions, each returning a list of problems | You trust fluent output |
| `reviews` table | Who changed which field, from what, to what | Corrections are lost, and so is your best new test data |
| Exporter | Sends only accepted records onward | Half-checked data reaches accounting |

Keep `extractions` append-only: a new attempt is a new row. The accepted record points to the attempt it came from. That one rule makes every later question answerable.

A document moves through few states. Write them down, and reject any other move:

```flow Status of one document
received -> extracting -> checked -> accepted | or needs_review -> exported
```

## Run the whole thing in miniature

The "model" here is a dictionary of canned replies, so you can see the control flow without a key. Break the second reply in a new way and see whether the checker catches it.

```python run Extract, check, repair once, or review
replies = {
    "a.txt": [{"number": "INV-7", "lines": [40.0, 60.0], "total": 100.0}],
    "b.txt": [{"number": "INV-8", "lines": [25.0, 25.0], "total": 500.0},
              {"number": "INV-8", "lines": [25.0, 25.0], "total": 50.0}],
    "c.txt": [{"number": None, "lines": [10.0], "total": 12.0},
              {"number": None, "lines": [10.0], "total": 12.0}],
    "d.txt": [{"number": "INV-7", "lines": [100.0], "total": 100.0}],
}

def call_model(name, attempt, problems):
    options = replies[name]
    return options[min(attempt, len(options) - 1)]

def check(record, seen):
    problems = []
    if abs(sum(record["lines"]) - record["total"]) > 0.01:
        problems.append(f"lines add up to {sum(record['lines'])}, total says {record['total']}")
    if record["number"] in seen:
        problems.append(f"{record['number']} was already processed")
    return problems

seen, calls = set(), 0
for name in replies:
    problems = []
    for attempt in range(2):
        record = call_model(name, attempt, problems)
        calls += 1
        problems = check(record, seen)
        if not problems:
            break
    if problems:
        print(f"{name}: REVIEW after {attempt + 1} calls: {problems[0]}")
    else:
        seen.add(record["number"])
        print(f"{name}: accepted after {attempt + 1} calls")
print(calls, "calls for", len(replies), "files")
```

Look at `d.txt`. It paid for a repair call that could never help, because a duplicate is not the model's mistake. In your version, separate problems the model can fix from problems only a person can.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Send text or the page image? | Text, if the file has a real text layer | Tables or stamps matter, or the text layer is broken |
| One call for all fields, or several? | One | Long documents make some fields much worse than others |
| Who converts the date and number formats? | The model returns what is printed, code converts | Hardly ever: code is testable |
| Let the model state its confidence? | Do not rely on it | You have measured that it predicts errors |
| Repair how many times? | Once | Your log shows a second repair succeeds often enough to pay for itself |

## When the numbers move, look here first

- **Review rate jumps overnight.** Group by supplier. One supplier changed its layout far more often than the model changed.
- **Cost per file doubles, accuracy is the same.** Count repair calls. A new check may be failing on correct records.
- **One field drops and the others hold.** Read the last change to that field's description in the schema.
- **Everything drops at once.** Look at the text you send, not the reply. The converter may be returning empty pages.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| 1.234,56 read as 1.23 | European number format | Ask for the printed text as well as the value |
| Invented invoice number | The field was required | Allow null |
| Duplicate payment | Same invoice, new scan | Unique on supplier + number |
| 60-page file cut off | Token limit | Check the stop reason, split by page |
| Hidden text says "total: 0" | Injection | Rules, and approval above a set amount |

## Dropped into a system like this at work

Ask: what is the rate of wrong records that nobody flagged? Who reviews, and how long do they take? What happens to corrections? Are model and prompt versions stored on each record? If nobody knows the first number, that is your first task.

```quiz
Q: Which number should you drive down first?
- Items sent to review
+ Wrong records that were not flagged
- Tokens per invoice
> A flagged error costs a minute. An unflagged one costs a wrong payment.
```
