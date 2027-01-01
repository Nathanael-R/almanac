---
title: Dictionaries: store a question with its answer
stage: The words of the language
file: entries.py
gives: A small knowledge base, and a way to look up an exact question
prod: The body of nearly every web request is a dictionary, and so is every message you send to a language model: `{"role": "user", "content": "Hello"}`.
deep: python-and-services
---
You can now measure how well two sentences match. But match against what? The help desk needs its knowledge: questions, each kept together with the right answer. A list of strings cannot do that well, because nothing says which string belongs to which.

## A dictionary finds values by name

A **dictionary** stores pairs. Each pair has a **key**, which is the name you look things up by, and a **value**. You write it with curly brackets and a colon between key and value:

```python
entry = {"q": "How do I ask for vacation?", "a": "Ask in the HR portal."}
print(entry["a"])
```

```output
Ask in the HR portal.
```

Compare this with a list. `questions[0]` asks "what is at position 0?". `entry["a"]` asks "what is stored under the name `a`?". You no longer need to remember the order.

In this project the keys are always `"q"` for the question and `"a"` for the answer.

## A list of dictionaries is a small database

One dictionary holds one question and its answer. Put several in a list and you have the whole knowledge base. The loop from earlier walks through it:

```python
faq = [
    {"q": "Where is the canteen?", "a": "Ground floor."},
    {"q": "Who fixes my laptop?", "a": "The IT desk."},
]
for entry in faq:
    print(entry["q"], "->", entry["a"])
```

```output
Where is the canteen? -> Ground floor.
Who fixes my laptop? -> The IT desk.
```

(FAQ is short for "frequently asked questions".)

## None means "nothing found"

What should a search return when the question is not there? Python has a special value for this, `None`. It is not the string `"None"`, not zero and not an empty text. It means that there is no value.

A `return` inside a loop ends the whole function at once. So a search can return as soon as it finds something, and return `None` only after it has seen everything:

```python
def first_long(words):
    for word in words:
        if len(word) > 5:
            return word
    return None

print(first_long(["a", "holiday", "tomorrow"]))
print(first_long(["a", "day"]))
```

```output
holiday
None
```

```predict
Q: In `first_long`, what if `return None` were indented so that it belongs to the loop?
- It would work the same >> It would then run at the end of the very first round.
+ It would only ever look at the first word >> If the first word is short, the function gives up at once. This is one of the most common beginner mistakes.
- It would return several words >> A function returns once per call, then it is over.
```

```build
=== task
There are two functions to finish.

- `question_texts(faq)` returns a list with only the questions. It currently collects the answers.
- `find_exact(question, faq)` returns the answer that belongs to exactly this question, or `None` if there is none. It currently gives up after the first entry.
=== starter
def question_texts(faq: list[dict]) -> list[str]:
    texts = []
    for entry in faq:
        texts.append(entry["a"])
    return texts

def find_exact(question: str, faq: list[dict]):
    for entry in faq:
        if entry["q"] == question:
            return entry["a"]
        return None
=== lines
texts.append(entry["a"]) :: `"a"` is the key for the answer. Which key holds the question?
return None :: This line is inside the loop, so it runs after the first entry. Move it to the left, in line with `for`.
=== check
Collects the questions :: question_texts(FAQ) == ["Where is the canteen?", "Who fixes my laptop?"] :: `entry["q"]`
Finds the first answer :: find_exact("Where is the canteen?", FAQ) == "Ground floor."
Finds a later answer too :: find_exact("Who fixes my laptop?", FAQ) == "The IT desk." :: `return None` belongs after the loop
Says None when it is not there :: find_exact("Can I bring my dog?", FAQ) is None
=== helpers
FAQ = [{"q": "Where is the canteen?", "a": "Ground floor."}, {"q": "Who fixes my laptop?", "a": "The IT desk."}]
=== hint
In the first function, use the key `"q"`. In the second, remove four spaces in front of `return None`.
=== solution
def question_texts(faq: list[dict]) -> list[str]:
    texts = []
    for entry in faq:
        texts.append(entry["q"])
    return texts

def find_exact(question: str, faq: list[dict]):
    for entry in faq:
        if entry["q"] == question:
            return entry["a"]
    return None
```

## What you can do now

You have a knowledge base and an exact lookup. Try the demo and change one letter of the question: the lookup fails. People never type a question exactly as you stored it. So the next lesson combines this list with the score you wrote before, and looks for the **closest** question instead of the identical one.

```play How strict is an exact lookup?
text words = Where is the canteen :: Your question
===
from entries import find_exact
import view
faq = [{"q": "Where is the canteen?", "a": "Ground floor."}, {"q": "Who fixes my laptop?", "a": "The IT desk."}]
found = find_exact(words, faq)
view.message("help desk", found or "No entry has exactly this text.", "good" if found else "bad")
```
