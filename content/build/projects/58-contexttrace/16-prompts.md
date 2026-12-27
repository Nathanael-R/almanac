---
title: Tell the model exactly what it has
stage: Answer, or say no
file: prompts.py
node: prompt
gives: A prompt you can read, test and trust
prod: Treat prompts like production code: keep them in Git or a prompt registry, and stamp the prompt version ID onto every trace so you can always answer "Which wording was live when answers broke on Tuesday?"
deep: prompting#A prompt is a specification | context-engineering#The window is a budget | context-engineering#Order for caching | rag#Retrieve, then answer
---
Out of the box, the language model has never seen your company handbook. All it receives is a single block of text assembled right here: your instructions, the retrieved passages, and the user's question. Feeding retrieved documents into the model like this is [[rag|retrieval-augmented generation]], and tying every claim strictly to those passages (rather than the model's general memory) is [[grounding]].

Small layout choices in this prompt matter enormously. Numbering sources `[1]`, `[2]`, and `[3]` lets both the model and your checker point to exact evidence; giving an explicit `NOT FOUND` escape hatch stops the model from guessing when a policy is missing; enforcing a word budget keeps the bill predictable; and putting the changing question last lets prompt caching reuse the stable prefix.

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

```build
=== task
Number the sources `[1]`, `[2]`, … in order. Stop before the word budget is exceeded, but always keep the first. Give the model a way out: it should reply `NOT FOUND` when the sources lack the answer. The question comes last, after `Question:`.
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

```work Tomi, mobile
"Can we just put the whole handbook in the [[context-window|context]] and skip retrieval?"
- "No, it won't fit." >> It probably does. A 200-page handbook is around 100,000 tokens, and many models take more.
+ "For one handbook, maybe. Let's compare cost, speed and accuracy on our question set." >> For a small, stable document it can even be the better design. For 10,000 documents with permissions it is not.
- "Yes, retrieval is outdated." >> Then who checks permissions, and who pays 100,000 tokens per question?
```
