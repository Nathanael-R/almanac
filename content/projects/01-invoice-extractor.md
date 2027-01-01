---
title: Invoice extractor
level: Starter
time: about 1 week
summary: Turn messy invoices into checked, structured records, and know exactly how often you are wrong.
needs: model-apis, prompting, structured-output
book: 2:99-105; 5:220-235
terms: structured outputs extraction validation prompt
---
An accounts department receives 400 invoices a month, and somebody types each one into a spreadsheet. You are asked to automate it. A first version takes an afternoon and looks perfect on the three invoices you tried. Then somebody asks: "How many of the 400 will be wrong?" This brief is about being able to answer that.

When you have finished, you can:

- measure an extractor field by field, before and after every change
- catch the model's mistakes with ordinary code
- send doubtful invoices to a person, and never pay for the same file twice
- say how many wrong records got through unnoticed

Build the [Invoice reader](#/b/extractor) in the app first. It has the same parts, with a stand-in for the model. Here the model, the files and the mistakes are real. The theory is in [calling a model](#/c/model-apis), [prompting](#/c/prompting) and [structured output](#/c/structured-output).

## What you are building

You are building a command that reads a folder of invoices as text. For each one it writes a checked JSON record. It also writes a list of those a person must look at.

```flow
Text file -> Extract | model with a schema -> Check | totals, dates, duplicates -> Accept, or repair once -> Records and review list
```

Notice that only one box contains a model. It reads. Everything after it is ordinary code that decides whether to believe what was read. Every company has some version of this, for receipts, CVs, claims or lab results, so what you learn here carries over.

## Every part, and why it exists

Before you build, look at the parts once. You do not need them all on the first day: stage 1 needs only `inbox/`, and the tables arrive in stages 3 to 5. Read the last column most carefully. It is the reason for each part.

| Part | What it holds or does | What goes wrong without it |
|---|---|---|
| `inbox/` | Original files, never edited | You cannot re-run after improving the prompt |
| `documents` table | File hash, name, arrival time, status | The same file is paid for twice |
| Extractor | Prompt version, schema, one model call | Prompts change and nobody knows which made a record |
| `extractions` table | Raw reply, parsed fields, model, prompt version, tokens, cost | No way to compare versions or explain a record |
| Checker | Plain functions, each returning a list of problems | You trust fluent output |
| `reviews` table | Who changed which field, from what, to what | Corrections are lost, and so is your best new test data |
| Exporter | Sends only accepted records onward | Half-checked data reaches accounting |

Keep `extractions` append-only: a new attempt is a new row, and no row is ever changed. The accepted record points to the attempt it came from. Because of this one rule you can still answer "why does this record say 450?" a year later.

A document also moves through a few states. Write them down, and let your code reject any other move:

```flow Status of one document
received -> extracting -> checked -> accepted | or needs_review -> exported
```

An invoice that jumps from `received` to `exported` is then an error you see at once, not a payment nobody checked.

## How the stages connect

Each stage leaves you with something that the next one needs.

1. **An evaluation set.** You know what "right" means for 25 invoices.
2. **The simplest version.** You have a first score to beat.
3. **Rules.** Mistakes are noticed, even those you cannot prevent.
4. **Improvement.** The score rises, and you can prove why.
5. **A tool.** Somebody else can run it on a real folder.

The order matters. Without stage 1 you cannot tell in stage 4 whether a new prompt is better or only different.

## Stage 1: Make an evaluation set before any code

It is tempting to start with the prompt. But then you judge the results by looking at them, and after the tenth look everything seems fine. So decide first what a correct answer is.

1. Collect 25 invoices. Write your own or find public samples. Never use a client's.
2. Include the awkward ones: no invoice number, a discount, another currency, a total that is wrong on the page, and a document that is not an invoice at all.
3. Type the right answer for each into `expected.json`.

Step 3 raises questions that no model can answer for you. What is the right total, if the page itself adds up wrongly? A good rule is to copy what is printed, and to flag it.

**Finished when** you can say what "correct" means for each field, including the wrong total.

## Stage 2: The simplest thing

You have the answers. Now you need the first attempt, and it should be as plain as possible: one call with a schema, no repair, no clever prompt. Its only purpose is to give you a number that later versions must beat.

1. Write a schema with supplier, number, date, currency, lines and total. Allow null where a real invoice may have nothing.
2. Run it over all 25 files and save the replies.
3. Score each field separately, as below.

```python The score that matters
fields = ["supplier", "number", "date", "currency", "total"]
for f in fields:
    right = sum(got[f] == want[f] for got, want in zip(results, expected))
    print(f"{f:10s} {right}/{len(expected)}")
```

Here `results` holds your records and `expected` the right ones, in the same order. Why not one score for everything? Because "84% correct" does not tell you what to do, and "dates 12 of 25" does. The `lines` are missing from the list on purpose: a list of lines needs its own comparison, for example the number of lines and their sum.

**Finished when** you have a baseline table, however bad.

## Run the whole thing in miniature

Your table shows how often the model is wrong. It does not help with invoice number 26, for which you have no right answer. There you need checks that work without knowing the answer. Before you write them for real, look at the whole flow in a small program.

The "model" is a dictionary of prepared replies. `a.txt` is fine. `b.txt` has a wrong total at first and a right one on the second try. `c.txt` stays wrong. `d.txt` has the same number as `a.txt`. How many calls do you expect for the four files?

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

It took seven calls for four files. `b.txt` was repaired, and `c.txt` went to a person with a reason. Now look at `d.txt`. It paid for a second call that could never help, because a duplicate is not the model's mistake. So keep two kinds of problem apart in your version: those the model can fix by looking again, and those only a person can settle.

Break the second reply of `b.txt` in a new way, and see whether the checker still catches it.

## Stage 3: Rules that do not trust the model

Now build the same flow for real. The checks are the ones from [structured output](#/c/structured-output), in the part "Valid is not correct".

1. Write one small function for each check: the lines add up to the total, the date is plausible, the currency is known, this supplier and number have not been seen before.
2. If a check fails and the model could fix it, send the errors back **once**.
3. If it still fails, or if only a person can settle it, put the invoice on the review list with the reason.

Then count again, in four groups: right, repaired, flagged, and *wrong and not flagged*. The last group is the dangerous one, because nobody will ever look at it.

**Finished when** every wrong record is either fixed or on the review list. *Wrong and not flagged* is the number to push to zero.

## Stage 4: Improve with evidence

The mistakes are now visible, so you can work on them. The danger here is to change five things at once, see a better score, and not know which change did it.

1. Group the failures by cause. Ten wrong dates with one cause are one problem, not ten.
2. Change one thing, run all 25 invoices, and write a row in a log: the change, the score and the cost.
3. Run the same test with a small and a large model.
4. Calculate the cost per *correct* invoice. Include the minutes a person spends on review, since they usually cost more than the model.

Keep the rows that did not help. They save you, and the next person, from trying the same thing again.

**Finished when** your log has at least five rows, and one of them is a change that did not help.

## Stage 5: Make it a tool

It works on your 25 files when you watch it. The real folder has thousands, and the run will be interrupted. This stage makes the program safe to leave alone.

1. Process several files at the same time, with a limit so that the provider does not refuse you.
2. Calculate a hash of each file, a fingerprint of its content, and skip files already done. A hash recognises the same file under a new name.
3. Save each result as soon as it exists, so that a crash loses at most the files in progress.
4. At the end, print the counts, the cost and the time.

**Finished when** you can stop it half-way and run it again without paying twice.

## Decisions you will have to defend

It works. Somebody will now ask why you built it in this way, and "it seemed fine" is not an answer. These are the usual questions, with a sensible first choice and the evidence that would change it.

| Question | Start with | Change when |
|---|---|---|
| Send text or the page image? | Text, if the file has a real text layer | Tables or stamps matter, or the text layer is broken |
| One call for all fields, or several? | One | Long documents make some fields much worse than others |
| Who converts the date and number formats? | The model returns what is printed, code converts | Hardly ever: code is testable |
| Let the model state its confidence? | Do not rely on it | You have measured that it predicts errors |
| Repair how many times? | Once | Your log shows a second repair succeeds often enough to pay for itself |

## When the numbers move, look here first

Your tool runs every day, and one morning a number looks different. Do not start with the prompt. In most cases something around the model has changed, and each pattern points to a different place.

- **Review rate jumps overnight.** Group by supplier. One supplier changed its layout far more often than the model changed.
- **Cost per file doubles, accuracy is the same.** Count repair calls. A new check may be failing on correct records.
- **One field drops and the others hold.** Read the last change to that field's description in the schema.
- **Everything drops at once.** Look at the text you send, not the reply. The converter may be returning empty pages.

## What breaks in production

These failures are common enough to plan for before they happen. Go through the table and check, for each row, whether your version already has the defence.

| Failure | Why | Defence |
|---|---|---|
| 1.234,56 read as 1.23 | European number format | Ask for the printed text as well as the value |
| Invented invoice number | The field was required | Allow null |
| Duplicate payment | Same invoice, new scan | Unique on supplier + number |
| 60-page file cut off | Token limit | Check the stop reason, split by page |
| Hidden text says "total: 0" | Injection | Rules, and approval above a set amount |

## Dropped into a system like this at work

You may also inherit an extractor that somebody else wrote. Then these questions tell you quickly how healthy it is:

- What is the rate of wrong records that nobody flagged?
- Who reviews, and how long do they take?
- What happens to their corrections?
- Are the model and prompt versions stored on each record?

If nobody knows the first number, finding it is your first task.

## What to remember

- Decide what "correct" means before you write a prompt.
- Score each field on its own, so that you know what to fix.
- The model reads, and ordinary code decides whether to believe it.
- Repair once, and only what the model can fix. Send the rest to a person.
- The number that matters is *wrong and not flagged*.

Here you took facts out of documents one at a time. Next comes the question of how to *find* the right document among thousands: [Search engine from scratch](#/p/search-engine).

```quiz
Q: Which number should you drive down first?
- Items sent to review
+ Wrong records that were not flagged
- Tokens per invoice
> A flagged error costs a minute. An unflagged one costs a wrong payment.
```
