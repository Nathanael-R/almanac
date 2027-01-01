---
title: Build the prompt: tell the model what it has
stage: Answer, or say no
file: prompts.py
node: prompt
gives: A prompt you can read, test and trust
prod: Keep prompts in Git or a prompt registry, and save the version with every request. When answers go wrong on a Tuesday, you can look up which wording was live.
deep: prompting#A prompt is a specification | context-engineering#The window is a budget | context-engineering#Order for caching | rag#Retrieve, then answer
---
The model has never seen the handbook. All it gets is one text, and you put it together now: your instructions, the chunks you have found, and the question. What is not in it does not exist for the model. Tying the answer to this text, instead of to the model's general memory, is called [[grounding]].

Four small decisions make a big difference here.

## 1. Number the sources

With `[1]`, `[2]` and so on, the model can say where something comes from, and your code can check it:

```python
sources = ["Leave is 25 days.", "Ask 14 days before."]
print("\n\n".join(f"[{n}] {text}" for n, text in enumerate(sources, start=1)))
```

```output
[1] Leave is 25 days.

[2] Ask 14 days before.
```

## 2. Allow it to say no

A model that is told to answer will answer. If "I don't know" is not among the possibilities, it invents something. So say precisely what to do: *If the sources do not contain the answer, reply with exactly: NOT FOUND.* Your program can recognise these words.

## 3. Set a budget

Every word costs money, and too many sources hide the important one. So stop before the budget is exceeded. But always keep the first source, even if it is long, because a prompt without any source is pointless:

```python
sizes, budget = [30, 25, 40], 60
kept, used = [], 0
for size in sizes:
    if kept and used + size > budget:
        break
    kept.append(size)
    used += size
print(kept, used)
```

```output
[30, 25] 55
```

## 4. The question goes last

The instructions are always the same, and the question changes. Providers charge less for a beginning they have seen before ([[prompt-cache]]). So put the fixed parts first.

```predict
Q: Somebody puts today's date and the user's name in the first line of the prompt. What does that cost?
- A few words >> The words themselves cost next to nothing.
+ The reuse of everything that follows >> The beginning is different for every user, so the provider cannot use anything again. If you need the date, put it further down.
- Nothing, the model needs the date >> Perhaps it does. The question is only where it stands.
```

```build
=== task
1. Write `RULES`: use only the numbered sources, **cite** the source number after each statement, and reply `NOT FOUND` if the answer is not there. No line may begin with a number in square brackets.
2. In `build_prompt`, number the sources and separate them with an empty line.
3. Stop before the number of words exceeds `budget`, but always keep the first source. The question comes last, after `Question:`.
=== starter
RULES = """Answer the question."""

def build_prompt(question: str, sources: list[dict], budget: int = 400) -> str:
    text = "\n\n".join(s["content"] for s in sources)
    return f"{RULES}\n\n{text}\n\nQuestion: {question}"
=== lines
RULES = :: Say what to do, which material to use, how to show it, and what to do when it fails. A model asked to answer will answer. If "I don't know" is not on the menu, it invents something: a **hallucination**.
"\n\n".join :: Without numbers the model cannot say where something came from, and you cannot check. The numbers are for your code as much as for the model.
budget: int = 400 :: The **context window** is large now, and still not free. Every token costs money and time, and a good chunk among 40 poor ones gets overlooked.
Question: {question} :: Fixed parts first, changing parts last. Providers can reuse the work for an identical beginning, which is called **prompt caching**. Put the date or a user name at the top and you never benefit.
=== check
Sources are numbered :: "[1]" in build_prompt("q", _s(2)) and "[2]" in build_prompt("q", _s(2)) :: `enumerate(sources, start=1)`
There is a way out :: "NOT FOUND" in build_prompt("q", _s(1))
Asks for citations :: "[1]" in RULES or "source number" in RULES.lower() or "cite" in RULES.lower()
Stays within the budget :: "[2]" not in build_prompt("q", _s(3), budget=12) :: Count words before adding a source.
Always keeps the best source :: "[1]" in build_prompt("q", _s(1), budget=1)
The question is last :: build_prompt("why?", _s(2)).rstrip().endswith("Question: why?")
The model can use it :: "14 days" in _try()
=== helpers
def _s(n):
    return [{"content": "one two three four five six seven eight nine ten"} for _ in range(n)]
def _try():
    from toolkit import chunks_of, model
    return model(build_prompt("How early must I request vacation?", [c for c in chunks_of() if c["id"] == "handbook#0"]))
=== hint
Loop over the sources and keep a word count. `if parts and used + size > budget: break`. Write the rules so they contain "only the sources", "cite" and "NOT FOUND", but no line starting with a bracketed number.
=== solution
RULES = """You answer questions about company documents.
Use only the numbered sources below. Cite the source number after each statement.
If the sources do not contain the answer, reply with exactly: NOT FOUND"""

def build_prompt(question: str, sources: list[dict], budget: int = 400) -> str:
    parts, used = [], 0
    for n, source in enumerate(sources, start=1):
        size = len(source["content"].split())
        if parts and used + size > budget:
            break
        parts.append(f"[{n}] {source['content']}")
        used += size
    text = "\n\n".join(parts)
    return f"{RULES}\n\nSources:\n{text}\n\nQuestion: {question}"
```

## What you have now

A prompt you can read and test like any other function. In the experiment, look at it as the model sees it. Is anything missing that you would need?

The instruction "NOT FOUND" is a request, and the model does not always follow it. So there is a second check, in code.

```play See what the model sees
look :: Read it as the model would. Is anything missing that you would need?
text q = How early must I ask for vacation? :: Question
pick budget = 120:Normal, 40:Tight, 200:Generous :: Space for sources
===
from prompts import build_prompt
from toolkit import chunks_of, read_pair, model
import view
cs = sorted([c for c in chunks_of() if c["owner"] == "acme" and c["current"]], key=lambda c: -read_pair(q, c["content"]))[:5]
p = build_prompt(q, cs, budget)
view.message("The prompt", p)
view.message("The model", model(p), "good")
view.say(f"{len(p.split())} words in. You pay for all of them, every time.")
```

```work Tomi, mobile
"Can we just put the whole handbook in the [[context-window|context]] and skip retrieval?"
- "No, it won't fit." >> It probably does. A 200-page handbook is around 100,000 tokens, and many models take more.
+ "For one handbook, maybe. Let's compare cost, speed and accuracy on our question set." >> For a small, stable document it can even be the better design. For 10,000 documents with permissions it is not.
- "Yes, retrieval is outdated." >> Then who checks permissions, and who pays 100,000 tokens per question?
```
