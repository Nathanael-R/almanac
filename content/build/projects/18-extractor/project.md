---
title: Invoice reader
level: Small
summary: Turn messy, unstructured invoices into clean, validated records your software can trust. The model handles the reading; you build the schema checks, repair loops, and review flags that make it safe to actually pay the bill.
teaches: Structured output, parsing, validation, repair loops, field accuracy
milestones: The parts that do the work :: One messy invoice becomes a checked record | The working program :: A whole folder is read, and doubtful ones are set aside
run: python run.py
brief: invoice-extractor
---
```play Read an invoice
select which = Acme, Lagos Print House, Nord Kaffe, Bright Clean :: Invoice
===
from invoices import INVOICES, model
from repairing import extract
import view, json
text = next(t for t, _ in INVOICES if which.lower() in t.lower())
view.message("The document", text)
r = extract(text, model)
view.table(["Field", "Value"], [(k, v) for k, v in (r["data"] or {}).items()])
view.say(f"Accepted after {r['calls']} calls." if not r["review"] else "A person has to look at this one.", "good" if not r["review"] else "bad")
```

## Where you see this in real products

Structured extraction is one of the highest-return uses of language models in industry because it bridges messy human paperwork and strict business databases:

- **Back-office paperwork.** Companies use this exact pattern to pull line items and totals out of receipts, insurance claims, resumes, supplier contracts, lab reports, and inbound support emails, turning hours of manual data entry into automated pipelines.
- **Tool and function calling.** Under the hood, every agent tool call works the same way: the model reads free-form context and must emit structured JSON arguments that match a strict contract before your code executes anything.

## What to look for on an engineering team

In production, you will typically see Pydantic in Python or Zod in TypeScript defining the target schema, paired with provider features like `response_format`, `output_config`, or `strict: true` to constrain the model's JSON output. Keep in mind that schema enforcement guarantees the *shape* of the data, not its accuracy. Always check two things: how the pipeline validates business invariants (like whether the line items actually add up to the invoice total), and *what the model is told to do when a field is missing from the document*. If a schema requires a value without allowing `null`, the model will invent a plausible-looking date or dollar amount and downstream code will treat that guess as fact.

## Production stack, trade-offs, and what blows up

The pure-Python schema checker and repair loop you build here mirror real extraction pipelines; in production, teams combine constrained decoding (`OpenAI` Structured Outputs, `Anthropic` tool schemas, `Instructor` with `Pydantic` or `Zod`) with document-layout parsers (`Document AI`, `Textract`, `Docling`) and human-in-the-loop review queues (`Temporal` or `SQS` dead-letter queues). The trade-off is accuracy versus cost and latency: native vision-LLMs handle gnarly multi-column layouts out of the box, whereas OCR-plus-smaller-LLM pipelines cost a fraction per page at high volume once tuned.

- **Trusting JSON schema validity as factual accuracy:** a syntactically perfect invoice where line items do not sum to the total passes `Pydantic` cleanly and auto-approves an overpaid bill.
- **Running unbounded repair retries on genuinely unreadable scans:** the model burns five or ten expensive calls guessing at blurred pixels instead of routing the document to human review after one retry.
- **Forcing non-nullable fields on optional or missing values:** when a vendor omits a PO number or due date, the model hallucinates one to satisfy the schema, silently poisoning accounting tables.
