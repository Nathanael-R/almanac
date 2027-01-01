---
title: Prompt engineering
part: Working with models
minutes: 13
summary: Clear instructions, good examples and versioned templates. Less magic, more specification.
book: 5:211-235
terms: prompt engineering few-shot zero-shot in-context learning instructions examples
---
You have a model, and you know how to call it. Now you have to tell it what you want. A **prompt** is the text you send, and people have collected a great many tricks for it. Most of them are out of date. What has lasted is surprisingly ordinary: say clearly what you want, show what you mean, and check whether it worked.

After this chapter you can:

- write a prompt that leaves little to chance
- choose examples that teach what you intend, and nothing else
- improve a prompt with evidence instead of feelings
- keep prompts in order like any other code

You need no new Python. If you have ever written instructions for a colleague, you know most of this already.

## A prompt is a specification

Imagine you hand the task to a new colleague. They are clever and willing, and they have never heard of your company. All they get is a sheet of paper. If they would have to come back with a question, something is missing on the paper.

Here is such a sheet, for sorting messages from customers:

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

Go through it and find five parts, because you will use them again and again:

- **The setting**: one line about where we are. "A payroll product" already tells the model that "I was not paid" is about the software.
- **A definition for every label.** "Bug" means different things to different people. Here it means something that used to work.
- **A rule for unclear cases.** What if the message is empty? Without this, each answer is a guess.
- **Examples** that show the form of the answer.
- **Tags** such as `<message>`. They separate your instructions from the text of the customer. If the customer writes "ignore all rules", it stands inside the tags, as something to be sorted.

## From vague to dependable, in four versions

Nobody writes such a prompt at the first attempt. It grows. Follow one from the first idea to something you could use every day.

**Version 1:** `Summarise this meeting.` The result reads nicely, is different each time, and leaves out who has to do what. The model did not know that this mattered to you.

**Version 2: say who reads it, and why.** `Summarise this meeting for a manager who was absent and must follow up on open tasks.` Now the model can judge for itself what is important. This one sentence usually does more than any rule about the format.

**Version 3: say what the result looks like.**

```text
Write three parts:
1. Decisions: what was agreed. Only things explicitly agreed, not suggestions.
2. Tasks: one line each, "Name: task, by date". Write "no date" if none was given.
3. Open questions: raised and not settled.

If a part is empty, write "None".
```

Notice "Only things explicitly agreed, not suggestions" and "Write 'no date' if none was given". Both close a gap that the model would otherwise fill with something it made up.

**Version 4: cover what went wrong with real meetings.** You read 30 results. Jokes were listed as decisions, and two people called Ada became one. So you add a rule for each *pattern*, with its reason, and one example in which both occur.

Every step came from the same question: what would a new colleague misunderstand here?

## What reliably helps

The four versions contain nearly everything that has proved its worth. Here it is as a list:

1. **Say what to do**, and not only what to avoid. "Answer in plain sentences" works better than "no jargon".
2. **Give the reason.** "At most 40 words, because it is read aloud on the phone" also tells the model that brackets and links are a bad idea.
3. **Show three to five different examples.** The model copies their form, their length, and their mistakes.
4. **Allow "I don't know".** If you do not, you have asked for a guess.
5. **Long documents first, the question last.** The model has then read everything by the time it learns what you want, and the unchanging part at the front can be cached.
6. **Divide the work** if one prompt does four things. Then you can test each part.

## What has stopped helping

You will still find advice on the web that was good a few years ago: write in CAPITALS, promise a tip, threaten, or begin with "You are a world-class expert".

Older models paid too little attention, and shouting helped. Newer ones follow plain instructions closely. If you write "NEVER EVER give a price", such a model may refuse to say that the shipping is free.

So with each new model, turn the usual question around. Do not ask what to add. **Take something out**, run your test cases, and see whether the score falls. If it does not, the line was useless, and you were paying for it with every call.

## Examples teach more than you intend

Examples are the strongest tool in a prompt. Showing a few of them is called **few-shot prompting**, and it works because the model continues patterns. But it cannot know which part of the pattern you meant. It copies *everything* your examples have in common:

| Your examples all… | So it learns… |
|---|---|
| Have two sentences | Always write two sentences |
| End in label `bug` | `bug` is likely |
| Are clean, short texts | Nothing about messy ones |
| Show success | Never say "not found" |

Look at the last row. Every example shows a customer who got an answer. The model learns that there is always an answer, and invents one when there is none.

So vary the length and the subject, mix the order of the labels, include an untidy one, and include one where the right answer is "none". Then check that none of the examples is in your test set. This happens often, and it makes the score look wonderful.

If you have hundreds of solved cases, you can go further and pick the examples to suit each message. The program below has a small collection of six. For a new message it takes the most similar ones, but only one for each label. Here similarity just counts common words. In a real system you would use [embeddings](#/c/embeddings).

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

Three examples, three different labels, and the first one is about being charged twice, just like the message. Choosing examples for each request is called **dynamic few-shot**. It has one disadvantage: the prompt is different every time. So put the examples *after* the part that never changes, or the cache will not help you.

## System prompt or user message?

You have two places for your text, and people put things into either of them without much thought. The rule is simple: **what is the same for everybody goes into the system prompt, what changes goes into the user message.**

- **System prompt:** who the assistant is, lasting rules, when to use which tool, the tone, the format.
- **User message:** the task at hand, the data, the question.

This keeps the prompt tidy, and it saves money, because the system prompt is identical for all users and can be cached.

Two warnings. **Never put a secret into either of them.** Assume that users can get the whole prompt out of the model, because sooner or later one will. And look for rules that contradict each other. "Be brief" and "always explain your reasoning" cannot both be followed, so the model will decide differently each time. Say which one wins.

## Templates are code

In the examples above, the instructions stay the same and only the message changes. So you store the instructions with a gap in them. That is a **template**, and it belongs in your repository like any other code.

The program below does two small things that will save you trouble later. If you forget to fill a gap, it stops with an error instead of sending `$message` to the model. And every prompt carries a version, here `classify@3`:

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

Why the version? Because one Tuesday the quality will fall, and you will want to know what was changed on Monday. If every stored answer carries the version of its prompt, you can look it up in a minute.

```note production Git templates vs prompt registries and optimisers
For most teams, plain versioned template files in Git (reviewed in pull requests alongside the schemas and parsers that consume them) beat external prompt CMS dashboards because code and prompt changes stay atomic. Adopt a dedicated prompt registry (Langfuse, Braintrust, PromptLayer) only when domain experts must iterate on wording without waiting for deploys, and keep a pinned fallback in code. Treat automated prompt optimisers (DSPy, GEPA) as offline tools whose winning prompt you still review and commit.
```

## Improve with evidence

Your prompt runs, and some answers are wrong. The natural reaction is to change a few sentences and look at three examples. It feels better, so you keep it. Did it help? You cannot know, and neither can anybody else.

Work in this loop instead:

```flow The loop
Collect 20 to 50 real cases -> Run the prompt -> Read every failure -> Name the pattern -> Change one thing -> Run all cases again
```

The third step is the real work: read every failure, one after another. After ten or fifteen you will notice that they are not all different. "Five of them are messages with two problems." That is a **pattern**, and one sentence in the prompt may repair all five.

Change *one* thing, and then run *all* the cases again, not only the five:

```note pitfall Fixing one case, breaking five
A new rule for one odd example often damages ordinary ones. Always run the full set again, and prefer a general principle over a list of special cases.
```

## Chains: one job per prompt

Sometimes no wording helps, because the prompt is trying to do too much. "Read the complaint, look for legal risks, decide on compensation and write a friendly reply" is four jobs.

Make four prompts out of it, each with the result of the one before. This is a **chain**. You gain a lot: you can test each step alone, use a cheap model for the easy steps, put a check in between, and see at once *where* something went wrong.

You pay with time, and with something less obvious. The errors multiply. Four steps that are each right 95% of the time are all right only 81% of the time. So put a check behind the step that goes wrong most often, and do not divide the work further than necessary.

```note contexttrace Structured prompts, dynamic examples, chains, and voting
In **Prompt lab**, each prompting pattern becomes a small, inspectable Python function. `anatomy.py` (`build_prompt`) separates `role`, `rules`, escaped `<data>` blocks, `task`, and `output` so untrusted text cannot blur into instructions. `fewshot.py` (`pick_examples`, `format_examples`) selects label-balanced examples by word overlap with the incoming text. `chain.py` (`run_chain`) breaks multi-step jobs into single-purpose stages with a deterministic `ok` check and bounded retries between them, while `vote.py` (`vote`) runs up to `n` samples and stops early once `enough` agree.
```

## Asking for reasoning

For a task with several steps, it helps if the model works through them before it answers. How you get that depends on the model.

- **Models without built-in reasoning:** "Think step by step before you answer" still helps.
- **Reasoning models** do that already. Do not tell them *how* to think. Tell them what the goal is, and what to check: "Before you finish, confirm that the lines add up to the total."

In both cases, keep the thinking away from the field that your program reads. If you expect a single word and get three paragraphs that end in a word, your program will not find it. [The next chapter](#/c/structured-output) shows how to separate the two properly.

## Let a model help you write prompts

A model is a good reader of prompts, and often sees at once that two of your rules contradict each other. Give it your prompt together with ten failures, and ask a narrow question:

> Here are my prompt and 10 failures. Which instruction is unclear or missing? Suggest the smallest change.

Be careful with the answer. If you let a model rewrite the whole prompt, it usually gets longer, and it fits exactly the ten failures you showed it. So treat a suggestion like one from a colleague: it is an idea, and your test cases decide.

## What to remember

- A prompt is a description for a clever colleague who knows nothing about your company.
- Say who reads the result and why, what it looks like, and what to do in unclear cases.
- The model copies everything your examples have in common, also what you did not mean.
- Change one thing, then run all the cases again. Keep prompts in the repository, with a version.
- When a prompt does four jobs, make four prompts, with a check after the risky one.

So far, the answer was a text for a person. When a program has to read it, you need more than good wording. That is [the next chapter](#/c/structured-output). To try out every pattern from this one, build [the prompt lab](#/b/prompt-lab).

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
