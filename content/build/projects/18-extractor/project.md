---
title: Invoice reader
level: Small
summary: Turn invoices written for people into records a computer can use. The model does the reading. You build the checks that catch its mistakes before anybody pays the wrong amount.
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

## What you will build

A program that reads a folder of invoices and writes a table for the accountants: supplier, number, date, total and currency. Invoices it is unsure about go on a separate list for a person.

A stand-in model in `invoices.py` does the reading. It makes the mistakes that real models typically make: it chats around the data, writes dates in its own way, and invents a total when there is none.

## Before you start

You need dictionaries, functions and `try`/`except`. The **Chat client** project helps, because retries come up again in a new form.

## How the lessons connect

A model's reply passes through one check after another, and each lesson adds one:

1. **Is there data in the reply?** You find the JSON in the text around it (lesson 1).
2. **Is the data right?** You compare it with the document (lesson 2).
3. **Can it be repaired?** You tell the model exactly what was wrong (lesson 3).
4. **How good is the whole thing?** You measure it on examples with known answers (lesson 4).
5. **Every night, for a whole folder.** You process many files, never twice, and hand over the results safely (lessons 5 to 7).

## Why this matters at work

Taking data out of documents is one of the most useful things companies do with language models: receipts, contracts, insurance claims, applications. Agents work in the same way. When a model wants to use a tool, it must also write JSON that your program can rely on.

## In production

Teams describe the wanted data with Pydantic in Python or Zod in TypeScript, and many providers can guarantee that the reply has that shape. This is called [[structured-output]]. It guarantees the **shape**, not the truth. In a new team, ask what the model is supposed to do if a value is missing from the document. If the shape does not allow "nothing", the model invents something.

What goes wrong most often:

- **Valid is mistaken for correct.** The JSON is perfect, the total is wrong, and the invoice is paid.
- **Endless repairs.** The model guesses ten times at a scan that nobody can read, instead of handing it to a person once.
- **Required fields that are not always there.** The missing due date is invented and ends up in the books.
