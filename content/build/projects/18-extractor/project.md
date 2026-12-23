---
title: Invoice reader
level: Small
summary: Turn a messy document into a clean record that a program can use. The model does the reading. You do the part that makes it safe to pay the bill.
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

## Where you meet it

- **Receipts, CVs, claims, contracts, lab results, emails.** Reading documents into databases is probably the most common paid use of language models.
- **Function calling** in agents is the same thing: text in, checked fields out.

## If you join a team that uses it

You will see Pydantic or Zod for the schema, and `response_format`, `output_config` or `strict: true` in the API call. Ask: *what happens when a field is missing in the document?* If the answer is "the model fills it in", somebody is paying invented amounts.
