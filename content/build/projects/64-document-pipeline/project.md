---
title: A document factory
level: Large
summary: Ten thousand scans arrive every night. Reading one is easy. Reading all of them, once each, with a crash in the middle and a person for the doubtful ones, is engineering.
teaches: Classification, checkpoints, bounded concurrency, human review, straight-through rate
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

## Where you meet it

- **Insurance claims, invoices, loan files, medical forms, customs papers.** Much of the money in applied AI is here, and little of the noise.
- **As a cloud service**: Textract, Document AI, Azure Document Intelligence. They read. The pipeline around them is still yours.

## If you join a team that uses it

Ask for the **straight-through rate**: which share is never touched by a person? And its twin: how many of those were wrong? Find the review screen and use it for an hour. It shows you more about the errors than any dashboard.
