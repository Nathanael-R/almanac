---
title: A document factory
level: Large
summary: Every night, ten thousand scanned pages arrive. Reading one document is easy. Processing all of them exactly once, surviving a crash at three in the morning, and showing people only the doubtful ones is real engineering.
teaches: Recognising documents, avoiding duplicates, checkpoints, a limited number of workers, checks by people, straight-through rate
milestones: The parts that do the work :: One pile of pages becomes sorted records | The working program :: A night of work survives crashes, and people check the rest
run: python run.py
brief: document-pipeline
---
```play One night shift
look :: A strict line costs people’s time. A loose one lets mistakes through.
pick threshold = 80:Below 80%, 0:Never, 100:Always :: Ask a person
pick workers = 3:3, 1:1, 8:8 :: Workers
===
from splitting import split_documents
from workers import schedule_jobs
from review import decide
from mailroom import PAGES, read_fields
import view
docs = split_documents(PAGES); rows = []; auto = 0
for i, d in enumerate(docs):
    f = read_fields(d["kind"], "\n".join(PAGES[p] for p in d["pages"]))
    r = decide(d["kind"], f, threshold / 100); auto += r["route"] == "automatic"
    rows.append([d["kind"], ", ".join(str(p + 1) for p in d["pages"]), r["route"], "; ".join(r["reasons"]) or "-"])
view.table(["Kind", "Pages", "Goes to", "Because"], rows)
lanes = schedule_jobs([4 * len(d["pages"]) for d in docs], workers)
view.lanes([(f"Worker {w + 1}", s, e, f"document {i + 1}") for i, (w, s, e) in enumerate(lanes)])
view.figures([("Without a person", f"{auto} of {len(docs)}")])
```

## What you will build

In the evening, somebody puts the day's mail through a scanner. The result is one long file: an invoice of two pages, a contract, two more invoices, and a photo of a cat. In the morning, the invoices should be in the books, and only the ones that raise questions should be on somebody's desk.

You build the program that works in between. It separates the documents, reads them, decides which ones are clear, and hands over the rest, with a reason. If the server crashes in the middle of the night, it continues at the very place where it stopped.

The scans and the reader are stand-ins in `mailroom.py`. The reader gives a value and says how sure it is, as a real model would.

## Before you start

You need dictionaries, functions as values, and a little SQL. **A data extractor** shows how one document is read. Here it is about thousands of them. What is needed from other projects is explained again.

## How the lessons connect

You follow the pile of paper through the night:

1. **Separate** (lesson 1): where does one document end and the next begin?
2. **Once only** (lesson 2): recognise what has already been processed.
3. **Do not begin again** (lesson 3): write down each finished step.
4. **Fast enough** (lesson 4): several at once, but not all.
5. **Ask people** (lesson 5): only where there is doubt.
6. **The program** (lessons 6 to 8): the notes in a database, the whole night, and the list for the morning.

## Why this matters at work

Such systems are not often shown in presentations, but companies earn a lot of money with them: claims at an insurance company, invoices, applications for loans, customs papers. Services such as AWS Textract or Google Document AI do the reading. Everything around it is still your job.

If you join such a team, ask for two numbers that belong together. How many documents go through without a person ([[straight-through-rate]])? And how many of **those** were wrong? The first is easy to improve if nobody asks about the second.

## In production

Larger systems use programs such as Temporal, Airflow or AWS Step Functions for the steps. The files are in an object store, and the state is in PostgreSQL.

What goes wrong most often:

- **Too many at once.** 500 workers start, the provider refuses, and half of the night is spent waiting.
- **No notes in between.** A crash at page 480 of 500, and everything is read and paid for again.
- **The wrong limit for doubt.** Too low, and mistakes get into the books. Too high, and people check everything as before.
