---
title: Structured output
part: Working with models
minutes: 13
summary: Get data your code can use, and handle the day it is valid but wrong.
book: 2:99-105
terms: structured outputs JSON schema constrained sampling validation
---
## Four levels of certainty

| Approach | What you get |
|---|---|
| Ask for JSON in the prompt | Usually JSON, sometimes with a friendly introduction |
| JSON mode | Valid JSON, any shape |
| Schema-constrained output | Your fields and types |
| Schema plus your own checks | Values that make sense |

With constrained output the provider blocks tokens that would break the schema as the text is generated. Use it whenever it exists.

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

## Valid is not correct

A schema guarantees that `total` is a number. It does not guarantee it is the right number. Add checks that use what you know about the world.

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

- **Allow null.** If a field is required and the document lacks it, the model must invent something.
- **Put evidence before the verdict.** Ask for `quote`, then `category`. The model writes in order, so later fields can use earlier ones.
- **Use enums** for fixed choices, with an `other` option.
- **Describe each field** as you would to a person entering the data.
- **Keep it shallow.** Deep nesting costs accuracy.

## When it fails

Constrained output can still end early, be declined, or hit the token limit. Check the stop reason before parsing. If your own checks fail, send the errors back once: "The lines add to 31.00 but total is 30.00. Correct the extraction." If it fails again, send it to a person. Unlimited repair loops are how a nightly job spends a month's budget.

```note production Money
Use integers in the smallest unit, or a decimal type. Floats will eventually be a cent out in front of an accountant.
```

## How constrained output works

The provider turns your schema into a grammar. At every step it works out which tokens could legally come next, and gives all the others a probability of zero *before* one is picked. After `{"total": ` only a digit or a minus sign can follow. That is why the shape is guaranteed and the value is not.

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

A side effect: if the model "wants" to say that the page is unreadable, and your schema has no place for it, that message is impossible. It must produce *some* number. **Always leave a legal way out**: a null, a `status` field, an `other` option.

## A schema that has survived production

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

- `document_type` comes first, so later fields are written with it in mind. A reminder is not a second invoice.
- `printed` next to `minor_units` lets *code* check the conversion.
- `notes` catches what you did not foresee. Read it every week: it tells you which field to add next.

## Changing a schema that is in use

A schema is a contract with your database, your prompts and other teams. Add new fields as optional. Never change the meaning of an existing name: add `total_with_tax` instead of redefining `total`. Store `schema_version` in each record. Old records stay as they were, or are extracted again, never silently mixed.

## Big documents and long lists

"Extract all 400 lines" fails in a sneaky way: the model returns 380 and stops neatly. Defences:

1. Work page by page, and join in code.
2. Ask for the number of rows it sees, and compare it with the rows returned.
3. Compare with something printed: a total, or the last line number.
4. Overlap pages slightly, so that a row split across two pages appears whole once, then remove duplicates.

## Partial results while streaming

An interface can fill in fields as they arrive if you parse incomplete JSON. Treat those values as a preview. Save and act only when the reply is complete and your checks have passed. A streamed `"amount": 12` may be on its way to `1250`.

## Without schema support

For a small local model, or a provider that lacks it: describe the format, show one example, cut from the first `{` to the last `}`, parse, validate, and on failure send the error back once. Libraries such as Instructor wrap that loop, and Outlines or llama.cpp grammars constrain local models properly. Never use `eval` on model output.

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
