---
title: Prompt engineering
part: Working with models
minutes: 13
summary: Clear instructions, good examples and versioned templates. Less magic, more specification.
book: 5:211-235
terms: prompt engineering few-shot zero-shot in-context learning instructions examples
---
## A prompt is a specification

Imagine handing the task to a capable new colleague who knows nothing about your company. If they would need to ask a question, the prompt is missing something.

```text A prompt that leaves little to chance
You classify support messages for a payroll product.

Labels:
- billing: charges, invoices, refunds
- access: login, permissions, lost devices
- bug: something that used to work and now does not
- other: anything else, including two unrelated problems in one message

Rules:
- Choose exactly one label.
- If the message is empty or not about our product, use "other".

<examples>
<example><message>I was charged twice in March</message><label>billing</label></example>
<example><message>Export has given a blank file since Tuesday</message><label>bug</label></example>
</examples>

<message>{message}</message>
```

What makes it work: the setting, a definition for every label, a rule for unclear cases, examples that cover the edges, and tags that separate your instructions from the user's text.

## What reliably helps

1. **Say what to do**, rather than only what to avoid.
2. **Give the reason.** "Keep it under 40 words, because it is read aloud on a call" helps the model judge new cases.
3. **Show three to five varied examples.** The model copies their format, length and mistakes.
4. **Allow "I don't know".** Without it, you asked for a guess.
5. **Put long documents first and the question last.**
6. **Split the job** when one prompt does four things. Each piece can then be tested alone.

## What has stopped helping

Shouting in capitals, promising tips, threats and "you are a world-class expert". Newer models follow plain instructions closely, so "NEVER EVER" tends to make them over-cautious. When you upgrade a model, try deleting instructions and see whether the score drops.

## Templates are code

```python run A versioned template
from string import Template

PROMPTS = {
    "classify@3": Template("Classify the message.\nLabels: $labels\n\n<message>\n$message\n</message>"),
}

def render(name, **values):
    text = PROMPTS[name].substitute(**values)    # raises if a value is missing
    return {"prompt": text, "version": name}

r = render("classify@3", labels="billing, access, bug, other", message="Charged twice")
print(r["prompt"]); print("log this with the output:", r["version"])
```

Store prompts in the repository or in a prompt registry, review changes, and log the version with every output. When quality drops on a Tuesday, you will want to know what changed on Monday.

```note production Git templates vs prompt registries and optimisers
For most teams, plain versioned template files in Git — reviewed in pull requests alongside the schemas and parsers that consume them — beat external prompt CMS dashboards because code and prompt changes stay atomic. Adopt a dedicated prompt registry (Langfuse, Braintrust, PromptLayer) only when domain experts must iterate on wording without waiting for deploys, and keep a pinned fallback in code. Treat automated prompt optimisers (DSPy, GEPA) as offline tools whose winning prompt you still review and commit.
```

## Improve with evidence

```flow The loop
Collect 20 to 50 real cases -> Run the prompt -> Read every failure -> Name the pattern -> Change one thing -> Run all cases again
```

Reading failures is the job. Most teams jump from "it is bad" to rewriting the prompt, and cannot say which change helped.

```note pitfall Fixing one case, breaking five
A new rule for one odd example often damages ordinary ones. Always run the full set again, and prefer a general principle over a list of special cases.
```

## From vague to dependable, in four versions

**Version 1.** `Summarise this meeting.` The result is pleasant, different each time, and leaves out who does what.

**Version 2: say who reads it and why.** `Summarise this meeting for a manager who was absent and must follow up on open tasks.` Now the model can judge what matters. This line usually does more than any formatting rule.

**Version 3: define the result.**

```text
Write three parts:
1. Decisions: what was agreed. Only things explicitly agreed, not suggestions.
2. Tasks: one line each, "Name: task, by date". Write "no date" if none was given.
3. Open questions: raised and not settled.

If a part is empty, write "None".
```

**Version 4: cover what went wrong on real transcripts.** After reading 30 results, you find that jokes were listed as decisions, and two people named Ada were merged. Add one rule for each *pattern*, with its reason, and one example that contains both.

Every step came from somebody asking "what would a new colleague misunderstand here?"

## Examples teach more than you intend

The model copies whatever your examples have in common.

| Your examples all… | So it learns… |
|---|---|
| Have two sentences | Always write two sentences |
| End in label `bug` | `bug` is likely |
| Are clean, short texts | Nothing about messy ones |
| Show success | Never say "not found" |

So vary length and topic, mix the order of labels, include a messy one, and include one where the right answer is "none". Then check that no example is also in your evaluation set. That mistake is common, and it makes scores look wonderful.

```python run Pick examples that resemble the input
import math
from collections import Counter
bank = [("Charged twice in March", "billing"), ("Cannot log in after new phone", "access"),
        ("Export file is empty since Tuesday", "bug"), ("Refund has not arrived", "billing"),
        ("Reset link never comes", "access"), ("Totals wrong after update", "bug")]
def similar(a, b):          # word overlap stands in for embeddings
    A, B = Counter(a.lower().split()), Counter(b.lower().split())
    return sum((A & B).values()) / math.sqrt(sum(A.values()) * sum(B.values()))
def examples_for(message, k=3):
    chosen, labels = [], set()
    for text, label in sorted(bank, key=lambda e: -similar(message, e[0])):
        if label not in labels:                       # one per label keeps it balanced
            chosen.append((text, label)); labels.add(label)
    return chosen[:k]
for e in examples_for("I was charged twice after the update"): print(e)
```

Choosing examples per request (**dynamic few-shot**) helps when you have hundreds of labelled cases. It also breaks prompt caching unless the examples come after the stable part.

## System prompt or user message?

- **System prompt:** who it is, lasting rules, tools and when to use them, tone, format. Identical for every user, so it can be cached.
- **User message:** the task, data and anything that changes.
- **Never** put secrets in either. Assume users can get the whole prompt out.

Where rules conflict, say which one wins. "Be brief" and "always explain your reasoning" will be resolved differently every time unless you decide.

## Chains: one job per prompt

Instead of "read the complaint, look for legal risk, decide on compensation and write a kind reply", use four prompts with checks between them. You gain tests per step, a cheaper model for easy steps, and a clear place to look when something is wrong. You pay with delay and with errors that build up. Four steps at 95% each give 81%, so put a check after the risky one.

```note contexttrace Structured prompts, dynamic examples, chains, and voting
In **Prompt lab**, each prompting pattern becomes a small, inspectable Python function. `anatomy.py` (`build_prompt`) separates `role`, `rules`, escaped `<data>` blocks, `task`, and `output` so untrusted text cannot blur into instructions. `fewshot.py` (`pick_examples`, `format_examples`) selects label-balanced examples by word overlap with the incoming text. `chain.py` (`run_chain`) breaks multi-step jobs into single-purpose stages with a deterministic `ok` check and bounded retries between them, while `vote.py` (`vote`) runs up to `n` samples and stops early once `enough` agree.
```

## Asking for reasoning

For models without built-in reasoning, "think step by step before answering" still helps on multi-step problems. For reasoning models, describe the goal and the checks ("before you finish, confirm the lines add up to the total") instead of prescribing how to think. Either way, keep reasoning out of the field your code reads.

## Let a model help you write prompts

Useful: "Here are my prompt and 10 failures. Which instruction is unclear or missing? Suggest the smallest change." It is good at spotting contradictions. Do not accept rewritten prompts without running the evaluation set. They tend to grow longer, and to be fitted to the ten failures you showed.

```quiz
Q: Classification is right on common messages but random when a message fits two labels. What is the best first fix?
- Raise the temperature
+ Add a rule and an example for messages that fit two labels
- Tell the model to think harder
> The specification does not cover that case, so the model guesses. State the rule and show one.

Q: Why wrap user text in tags such as `<message>`?
+ So the model can tell your instructions from the content
- It fully prevents prompt injection
- It uses fewer tokens
> Clear boundaries reduce confusion and help a little against injection, but they are not a security control. See the security chapter.

Q: Every example in your prompt has a complete answer. In production it invents answers for empty documents. Why?
+ The examples taught it that there is always an answer
- The context window is too small
- The temperature is too low
> Add an example where the right output is "none", and state the rule.

Q: Four chained prompts are each right 95% of the time and need all the others. How often is the final result right?
- 95%
- 90%
+ About 81%
> 0.95 multiplied four times. Add a check after the weakest step, or merge steps that do not need separating.
```
