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

Language models love to chat, while the rest of your software expects typed records it can store in a database, pass to an API, or render in a table. Bridging that gap is where a lot of early AI code turns brittle: teams ask nicely for JSON in the prompt, write a regex to strip out `"Sure! Here is your JSON:"` and markdown fences, and still get woken up when a stray comma breaks `json.loads`.

Think of structured output as a four-step ladder of guarantees, moving from wishful thinking up to trustworthy application data:

| Approach | What you get |
|---|---|
| Ask for JSON in the prompt | Usually JSON, sometimes with a friendly introduction |
| JSON mode | Valid JSON, any shape |
| Schema-constrained output | Your fields and types |
| Schema plus your own checks | Values that make sense |

A **schema** is the description of a form: which fields there are, and what kind of value belongs in each.

Whenever your provider supports **schema-constrained output**, skip the first two rungs and start there. Instead of hoping the model remembers your field names, the provider enforces your schema during decoding itself, blocking any token that would violate the JSON structure. Pair that with Pydantic and you get a typed Python object straight back from the API call.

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

Under the hood, constrained decoding is refreshingly straightforward. Before generation starts, the provider compiles your JSON schema into a state machine (a grammar) that knows which characters or tokens are legally allowed next at any point in the output. At every single generation step, it sets the probability of every illegal token to zero *before* sampling.

After emitting `{"total": `, only digits, a minus sign, or whitespace are allowed to survive the mask: chatter like `"Sure"` or words like `"thirty"` are knocked straight to zero. Run the miniature version below to see how the exact same probability preferences produce polite chatter when unconstrained and clean JSON when masked.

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

Notice the subtle danger built into this mechanism: masking removes the model's ability to complain. If someone uploads a blurry coffee-stained photo and the model "wants" to tell you the page is unreadable, a schema with only required fields forbids it from saying so: the grammar forces it to output *some* supplier name and *some* number anyway. **Always design a legal escape hatch into your schema**: nullable fields, a `readable: bool` flag, a `document_type` enum, or an `other` category.

## Valid is not correct

So the shape is safe. What about the content?

Schema enforcement is a huge relief, which makes it tempting to stop checking once `reply.parsed_output` succeeds. Do not fall for that. A schema guarantees *shape*, not *truth*: it promises that `total` is a float and `date` is a string, not that the model read the right number off the page or did not swap the subtotal and the VAT.

That is what the fourth rung of the ladder is for: plain, deterministic domain checks written in ordinary Python. Whenever the real world gives you an invariant (line items should sum to the total, dates should match `YYYY-MM-DD`, end dates cannot precede start dates), check it right after parsing. Try writing a small invoice validator below; checks like this catch quiet extraction errors before they ever touch your ledger.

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

Your Pydantic model is not just a parser for your own code: the provider serialises its field names, types, descriptions, and order right into the prompt and grammar. A thoughtful schema makes the model noticeably more accurate, while a sloppy one pushes it into guessing.

- **Allow null wherever reality can be missing.** If `invoice_number` is required and a receipt does not have one, you have legally forced the model to make one up.
- **Put evidence before the verdict.** Ask for `quote` or `reasoning` first, then `category` or `decision`. Because a decoder writes left to right, putting evidence first lets the model condition its final label on what it just extracted.
- **Use enums for fixed choices**, and include an explicit `other` option so unexpected documents do not get crammed into the nearest wrong bucket.
- **Describe each field clearly**, the way you would brief a careful data-entry clerk ("total including tax, or null if unclear").
- **Keep the structure shallow.** Deeply nested objects with five levels of wrappers waste tokens and hurt extraction accuracy.

## A schema that has survived production

Here are all these rules together, in one example.

Our first `Invoice` class works nicely on clean sample PDFs, then immediately hits reality on day two of live traffic: customers upload payment reminders, credit notes, European number formats (`1.234,56 €`), and skewed scans. Here is what the same schema looks like after surviving a few months of real documents:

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
- Keeping `printed` right beside `minor_units` lets your *deterministic code* verify the comma-versus-decimal conversion instead of trusting the model blindly.
- `notes` acts as an early-warning bucket for edge cases you never anticipated. Read a sample of non-empty `notes` every week. They will tell you which structured field you actually need to add next.

## When it fails

Even with schema-constrained output turned on, a request can still fail cleanly at the transport or generation layer: the model may refuse unsafe content, or hit `max_tokens` halfway through a long JSON array and return truncated, unparseable text. Always check the API's stop reason before attempting to read the parsed payload.

When the JSON parses cleanly but your own business checks fail, you get one cheap second chance: send the concrete error message back to the model ("The line items add up to 31.00, but `total` is 30.00. Re-check the invoice and correct the extraction."). That single targeted repair loop catches a surprising number of honest misreads. If it fails a second time, stop and route the document to a human reviewer. Unbounded retry loops are how a nightly batch job burns through a month's API budget on one corrupt scan.

```note production Money
Store and calculate money as integer minor units (cents or pence) or with Python's `Decimal` type. Binary floats look fine in prototypes and then show up a cent off in front of an accountant.
```

```note contexttrace From JSON parsing to semantic checks and bounded repair
In **Invoice extractor**, structured output is split into four explicit stages. `parsing.py` (`parse`) uses `json.JSONDecoder.raw_decode` to extract the JSON object from conversational chatter. `checking.py` (`problems`) then catches valid JSON that fails business truth: amounts or supplier names absent from the source document, or non-ISO dates. `repairing.py` (`extract`) feeds those exact errors back to the model for at most `limit` calls before flagging `review: True`, while `fieldscore.py` (`by_field`, `all_right`) tracks accuracy. **Document pipeline**'s `review.py` (`decide`) similarly routes low-confidence or over-5,000 invoices to people.
```

## Big documents and long lists

There is one kind of failure that raises no error at all.

Asking a model to "extract all 400 line items from this statement" rarely crashes loudly. Instead, it fails in a much sneakier way: around row 380 the model loses track, skips a page, or runs out of patience, then closes the JSON array neatly with `]}` so the schema validates with zero complaints. If you do not guard against omission, you silently under-count real data.

Four practical defences catch missing rows reliably:

1. **Chunk by page** (or logical section) and stitch the rows back together in your own code, keeping each call comfortably short.
2. **Ask for the printed row count** alongside the list, and compare it against `len(rows)` in Python.
3. **Cross-check against an anchor on the document**, such as a printed subtotal, grand total, or final line number.
4. **Overlap adjacent pages slightly** when tables break across page boundaries so a split row appears whole at least once, then deduplicate by row key in code.

## Partial results while streaming

Long extractions also take long, and somebody may be watching.

If an extraction takes six seconds to finish, users love seeing fields populate live in the UI rather than staring at a spinner. Streaming partial JSON parsers make that straightforward, filling in keys as tokens arrive.

Just draw a firm line between *display* and *action*: treat streamed partial fields strictly as a preview. Never write them to your database or trigger downstream workflows until the stream completes cleanly, the stop reason is normal, and all of your validation rules pass. A streamed `"amount": 12` can easily be halfway to `1250`.

## Changing a schema that is in use

Once an extraction schema goes live, it stops being a private Python class and becomes a contract shared with your database tables, downstream pipelines, analytics queries, and evaluation suites. Breaking it casually causes subtle bugs weeks later.

Follow the same discipline you use for public APIs: add new fields as optional with sensible defaults, and never silently change what an existing field means. If `total` used to exclude tax and you now want tax included, add `total_with_tax` rather than redefining `total`. Store an explicit `schema_version` alongside every extracted record so old data stays accurately labelled (or gets re-extracted deliberately) instead of mixing two incompatible conventions in the same table.

```note pitfall Over-complex schemas trigger grammar timeouts and 400s
Constrained decoding compiles your JSON Schema into a state machine on the provider's servers. Shipping recursive models, deeply nested `anyOf` unions, complex regexes, or 60 optional fields causes providers to reject calls with HTTP `400` schema-complexity errors, or stall for 10 to 30 seconds compiling the grammar on the first request after every schema edit. Keep extraction schemas flat and shallow, run a live-provider schema smoke test in CI, and enforce intricate cross-field rules in Python afterward.
```

## Without schema support

Occasionally you have to work with an older endpoint, a provider lacking native schema enforcement, or a small self-hosted model. You can still get dependable structure with a disciplined fallback loop: describe the JSON format cleanly in the prompt, include one concrete example, slice from the first `{` to the last `}`, parse and validate with Pydantic, and on failure send the exact validation error back once.

Libraries like Instructor wrap that validation-and-retry loop neatly for API models, while tools like Outlines and `llama.cpp` grammars bring true token-level constrained decoding to local models. Whatever you do, parse with `json.loads`, never pass model output to Python's `eval`, which turns a weird response or prompt injection straight into arbitrary code execution.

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
