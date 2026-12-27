---
title: A document factory
level: Large
summary: Ten thousand scanned pages hit the inbox every night. Parsing one document is straightforward; processing all of them once, surviving mid-run crashes, pacing concurrent workers, and routing doubtful cases to humans is real systems engineering.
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

## Where you see this in real products

Batch document processing rarely makes flashy demos, yet it accounts for a large share of the real economic value in applied AI:

- **High-volume operations.** Insurance claims, supplier invoices, mortgage applications, clinical intake forms, and customs declarations arrive as messy multi-page packets every day. Splitting packets into individual documents, extracting fields, validating totals, and routing edge cases to specialists saves thousands of hours of manual keying.
- **Cloud extraction APIs.** Managed services like AWS Textract, Google Document AI, and Azure Document Intelligence handle the optical reading step well, yet they are only one link in the chain. Checkpointing progress, bounding worker concurrency, preventing duplicate processing, and managing the human review queue still belong to your pipeline.

## What to look for on an engineering team

Ask for two paired metrics right away: the **straight-through rate** (what percentage of documents flow all the way through without human intervention?) and its shadow twin, the **silent error rate** (how many of those auto-approved documents turned out to be wrong when audited?). Optimizing straight-through rate alone is easy: you just lower the confidence threshold and ship bad data downstream. Even better, ask for access to the human review screen and spend an hour working the queue yourself. Seeing real crooked scans and ambiguous layouts firsthand reveals failure modes no metrics dashboard ever captures.

## Production stack, trade-offs, and what blows up

The pure-Python batch runner you build here schedules jobs in memory; production pipelines pair durable workflow engines (**Temporal**, **Prefect**, **Celery**, or **AWS Step Functions**) with object storage (**S3/GCS**), **Postgres** state tables, and specialized extractors (**AWS Textract**, **Google Document AI**, **Docling**, or vision LLMs like **Gemini Flash**/**Claude**). Dedicated OCR APIs are cheap and deterministic on standard tax and invoice templates, while multimodal LLMs handle messy handwriting and arbitrary layouts better, at higher cost and lower predictability unless paired with strict schema validation.

- **Unbounded concurrency against model APIs:** Spawning 500 workers for an overnight packet drop trips provider rate limits immediately, wasting hours in backoff loops and missing morning SLAs.
- **No per-stage checkpointing or idempotent writes:** When a worker OOMs on page 480 of a 500-page PDF, restarting from scratch re-bills every LLM call and inserts duplicate claims or ledger entries downstream.
- **Uncalibrated confidence thresholds:** Routing too few edge cases to humans corrupts ERP and billing tables; routing too many buries reviewers under a backlog that never drains.
