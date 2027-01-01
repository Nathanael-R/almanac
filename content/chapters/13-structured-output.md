---
title: Structured output
part: Working with models
minutes: 14
summary: Get data your code can use, and handle the day it is valid but wrong.
book: 2:99-105
terms: structured outputs JSON schema constrained sampling validation
---
In [the last chapter](#/c/prompting) you asked for a summary, and a person read it. Now a program is going to read the answer. A person does not mind "Sure, here is your invoice data!" in front of the numbers. A program stops working. This chapter is about getting data instead of prose, and about a second, quieter problem: data that looks perfect and is wrong.

After this chapter you can:

- choose between four ways to get data from a model
- design a form that does not force the model to invent things
- check what no form can check, and repair it once
- handle long lists without losing rows

You need to know what JSON is: text made of names and values, such as `{"total": 30}`. Python classes with type hints appear, and you can read them as forms with fields.

## Four levels of certainty

A model likes to chat. Your program doesn't. It needs clear fields: a name, a date, an amount. Many teams just ask nicely for JSON. Then the answer begins with `"Sure! Here is your JSON:"`, and they cut that off. That works until there is a comma missing somewhere, and `json.loads` crashes.

There are four steps, from "I hope it works" to "I can rely on it":

| Approach | What you get |
|---|---|
| Ask for JSON in the prompt | Usually JSON, sometimes with a friendly introduction |
| JSON mode | Valid JSON, any shape |
| Schema-constrained output | Your fields and types |
| Schema plus your own checks | Values that make sense |

A **schema** is the description of a form: which fields there are, and what kind of value belongs in each.

If your provider can do it, skip the first two steps. You tell it which form you want, and it makes sure that the answer **has** this form. Nothing else can come out. This is called **schema-constrained output**. Together with Pydantic, you get a finished Python object.

```python Schema-constrained extraction
from pydantic import BaseModel
import anthropic

class Line(BaseModel):
    description: str
    amount: float

class Invoice(BaseModel):
    supplier: str
    invoice_number: str | None      # let missing be missing
    lines: list[Line]
    total: float

reply = anthropic.Anthropic().messages.parse(
    model="claude-opus-5-6", max_tokens=16000,
    messages=[{"role": "user", "content": f"Extract this invoice.\n<invoice>\n{text}\n</invoice>"}],
    output_format=Invoice,
)
invoice = reply.parsed_output
```

## How constrained output works

How can a provider *guarantee* the shape, when a model only ever guesses the next token? By taking away the wrong guesses.

How does that work? Before the model begins, the provider turns your form into a set of rules. They say what may come next at each place. Each time, everything that isn't allowed gets a chance of zero, **before** a token is picked.

After `{"total": `, only a number may follow. So words like `"Sure"` or `"thirty"` get zero. In the program below, the model has the same preferences both times. Without rules, it chats politely. With rules, clean JSON comes out.

```python run Constrained decoding in miniature
import re
# The "model" prefers to chat. The grammar only allows  {"total": <number>}
wants = {"Sure": 0.6, "{": 0.3, '"total": ': 0.5, "thirty": 0.55, "3": 0.4, "0": 0.35, "}": 0.3}
target = re.compile(r'\{"total": \d+\}')
def could_match(text):           # is this the start of something legal?
    full = '{"total": '
    return full.startswith(text) or re.fullmatch(r'\{"total": \d+\}?', text) is not None

def generate(constrained):
    text, used = "", set()
    for _ in range(6):
        options = {t: p for t, p in wants.items() if t not in used and (not constrained or could_match(text + t))}
        if not options: break
        best = max(options, key=options.get); used.add(best); text += best
        if target.fullmatch(text): break
    return text
print("free:       ", generate(False))
print("constrained:", generate(True))
```

There is a danger in this. The model can no longer complain. Suppose somebody uploads a photo with a coffee stain, and nothing on it can be read. The model "wants" to tell you. But your form demands a name and a number, so it writes **some** name and **some** number.

**So always leave it a way out.** Allow a field to be empty, or add one such as `readable: bool`. Or allow the choice "other".

## Valid is not correct

So the shape is safe. What about the content?

The form is right now. It is tempting to stop checking. But a right form doesn't mean that the content is right. You know that `total` is a number. You don't know if it is the right number, or if the model mixed up two amounts.

That is what the fourth step is for. Ordinary Python code checks if it can be true. Do the items add up to the total? Does the date look like a date? Does the end come after the start? Write such a check for an invoice below. It finds many mistakes before they get into your books.

```exercise Check an invoice
Return a list of problem names. `"total"` if the lines do not add up to the total (allow 0.01), `"date"` if `date` is not `YYYY-MM-DD`, `"lines"` if there are none. When there are no lines, report only `"lines"`, not `"total"`.
=== starter
import re

def problems(inv):
    return []

ok = {"total": 30.0, "date": "2026-03-01", "lines": [{"amount": 10.0}, {"amount": 20.0}]}
print(problems(ok))
=== check
A good invoice passes :: problems(ok) == []
Totals must add up :: problems({**ok, "total": 31.0}) == ["total"]
Rounding is forgiven :: problems({**ok, "total": 30.004}) == []
Dates need the right shape :: problems({**ok, "date": "1/3/26"}) == ["date"]
No lines :: problems({**ok, "lines": []}) == ["lines"]
=== hint
`re.fullmatch(r"\d{4}-\d{2}-\d{2}", date)`. Compare totals with `abs(a - b) > 0.01`, never `==`, because of floating point.
=== solution
import re

def problems(inv):
    out = []
    if not inv["lines"]:
        out.append("lines")
    elif abs(sum(l["amount"] for l in inv["lines"]) - inv["total"]) > 0.01:
        out.append("total")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", inv["date"]):
        out.append("date")
    return out

ok = {"total": 30.0, "date": "2026-03-01", "lines": [{"amount": 10.0}, {"amount": 20.0}]}
print(problems(ok))
```

## Designing a schema that helps

Your form isn't only for your own program. The model reads it too: the names of the fields, the descriptions and the order. If they are clear, it makes fewer mistakes. If they aren't, it has to guess.

- **Allow null wherever reality can be missing.** If `invoice_number` is required and a receipt does not have one, you have legally forced the model to make one up.
- **Put evidence before the verdict.** Ask for `quote` or `reasoning` first, then `category` or `decision`. Because a decoder writes left to right, putting evidence first lets the model condition its final label on what it just extracted.
- **Give it a list to choose from** if there are only a few possible answers. Add `other`, so that a strange document doesn't end up in the wrong drawer.
- **Describe each field**, as you would for a careful person who is new here: "total with tax, or null if it isn't clear".
- **Keep the structure shallow.** Deeply nested objects with five levels of wrappers waste tokens and hurt extraction accuracy.

## A schema that has survived production

Here are all these rules together, in one example.

Our first `Invoice` works well with nice examples. Then the real ones arrive: reminders, credit notes, crooked scans, and amounts written like `1.234,56 €`. This is what the same form looks like after a few months:

```python Designed for the hard cases, not the easy ones
class Amount(BaseModel):
    printed: str = Field(description="Exactly as printed, for example '1.234,56 €'")
    minor_units: int | None = Field(description="In cents. null if you cannot tell")

class Extraction(BaseModel):
    document_type: Literal["invoice", "credit_note", "reminder", "other"]
    readable: bool = Field(description="false if important parts cannot be read")
    supplier: str | None
    invoice_number: str | None = Field(description="null if none is printed. Never build one")
    total: Amount | None
    notes: str = Field(description="Anything unusual a reviewer should know. Empty if nothing")
```

Every extra field here earns its keep:

- `document_type` comes first so the model classifies what it is holding before extracting numbers. Catching a payment reminder up front stops your system from paying the same invoice twice.
- `printed` has the amount exactly as it is on the paper, next to `minor_units`. So your code can check if it was converted correctly, and doesn't have to trust the model.
- `notes` acts as an early-warning bucket for edge cases you never anticipated. Read a sample of non-empty `notes` every week. They will tell you which structured field you actually need to add next.

## When it fails

Even with a fixed form, something can go wrong. The model may refuse. Or it reaches `max_tokens` in the middle, and the JSON is cut off. So first look at why it stopped, and only then read the answer.

When the JSON parses cleanly but your own business checks fail, you get one cheap second chance: send the concrete error message back to the model ("The line items add up to 31.00, but `total` is 30.00. Re-check the invoice and correct the extraction."). That single targeted repair loop catches a surprising number of honest misreads. If it fails a second time, stop and route the document to a human reviewer. Unbounded retry loops are how a nightly batch job burns through a month's API budget on one corrupt scan.

```note production Count money in cents
Computers can't store 0.1 exactly. So if you add up many prices as decimal numbers, you will be a cent out at some point, usually in front of an accountant. Count whole cents instead: 1999, not 19.99. Or use Python's `Decimal`.
```

```note contexttrace Where you will build this
In **Invoice extractor**, you go through four steps. `parsing.py` finds the JSON in the answer. `checking.py` looks if it can be true: is this amount really on the invoice? `repairing.py` tells the model what was wrong, and lets it try again a few times. And `fieldscore.py` counts how often each field is right.

In **Document pipeline**, doubtful cases and large amounts go to a person.
```

## Big documents and long lists

There is one kind of failure that raises no error at all.

You ask, "Copy all 400 rows from this statement." There is usually no error. But around row 380, the model skips a page or gives up. Then it closes everything neatly with `]}`. The form is right, and nobody notices that rows are missing. So you have to check that yourself.

Four practical defences catch missing rows reliably:

1. **Go page by page**, and join the rows together in your own code. That way, each answer stays short.
2. **Ask for the printed row count** alongside the list, and compare it against `len(rows)` in Python.
3. **Compare with something on the paper**, such as the total or the number of the last row.
4. **Let the pages overlap a little** if a table runs on to the next page. Then each row is complete at least once. Remove the doubles in your code.

## Partial results while streaming

Long extractions also take long, and somebody may be watching.

If it takes six seconds, people like to see the fields fill up one by one. There are ready-made tools that can read JSON that isn't finished yet.

But that is only for **looking**. Don't save anything and don't start anything until the answer is complete and checked. `"amount": 12` may be on its way to `1250`.

## Changing a schema that is in use

As soon as others use your form, it is like a contract. The database, reports and tests rely on it. If you change something just like that, something else breaks weeks later.

So only add new fields, and let them be empty. Never change what an old one means. Suppose `total` was without tax, and now you want it with tax. Then add `total_with_tax`, and leave `total` alone. And save a number with each entry, such as `schema_version`. Then you will always know which rules it was made with.

```note pitfall A form can be too complicated
You send the provider your form, and it has to prepare itself for it. If the form is very complicated, with many levels and 60 optional fields, this takes up to half a minute, or it refuses altogether.

So keep forms flat and simple. Test each new one once with the real provider. Rules such as "the end must come after the start" are better checked in Python afterwards.
```

## Without schema support

Sometimes your model can't do that, for example a small one on your own computer. Then help yourself like this. Describe the form in the prompt, and show an example. Cut out everything from the first `{` to the last `}`. Check it with Pydantic. If something is wrong, send the exact error back to the model once, and let it correct it.

There are ready-made tools for that. Instructor does this "check and ask again" for you. Outlines and `llama.cpp` can enforce a form on your own computer. One warning: always read the answer with `json.loads`, never with Python's `eval`. `eval` would **run** it as a program, and that is an open door for attackers.

## What to remember

- Use schema-constrained output if your provider has it. Asking nicely for JSON is the last resort.
- A schema guarantees the shape, never the truth. Check sums, dates and names in code.
- Always leave a way out: empty fields, "other", "not readable". Without it, the model must invent.
- Repair once, with the exact error. After that, a person looks at it.
- In long lists, count the rows. Missing ones raise no error.

You can now control what comes *out* of the model. [The next chapter](#/c/context-engineering) is about what goes *in*. To build a complete extraction, take [the invoice extractor](#/b/extractor).

```quiz
Q: The model invents invoice numbers for documents that have none. What is the best fix?
- Tell it to be accurate
+ Make the field nullable and say when to use null
- Lower the temperature
> A required field forces an answer. Give the model a valid way to say "missing".

Q: Output matches the schema every time. What do you still need?
+ Checks on the values, and an evaluation set
- Nothing
- A larger model
> A schema controls shape. Correctness needs business rules and measurement.

Q: A schema has required fields only. Someone uploads a photo of a cat. What does constrained output return?
- An error
+ A valid record with invented values
- An empty string
> The shape is forced, so it must fill it. Give the schema a document type and nullable fields.

Q: You extract a 300-row table in one call and get 287 rows, valid against the schema. How would you notice?
- The stop reason says so
+ Compare the count or the sum with something on the page
- The schema fails
> Nothing technical failed. Only a check against the document reveals missing rows.
```
