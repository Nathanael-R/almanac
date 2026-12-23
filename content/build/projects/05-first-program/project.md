---
title: Your first program
level: Start here
summary: A help desk that answers questions about your company, written by you, starting from nothing. There is no AI in it yet. By the end you can read Python, and you will see exactly where such a program gives up and a language model begins.
teaches: Names, functions, loops, lists, dictionaries, files, errors, objects, a real command-line program
milestones: The words of the language :: You can read and write the Python that every later project uses | A program that works :: It reads your answers from a file and learns what it is missing
run: python run.py
---
```play Ask the finished program
look :: Ask it three things: one it knows, the same in other words, and one it cannot know. The last one matters most.
text words = How do I get vacation? :: Your question
===
from replies import reply
from faqfile import read_faq
from handbook import TEXT
from score import score
from cleaning import clean
import view
faq = read_faq(TEXT)
view.bars([(e["q"], score(clean(words), clean(e["q"])), f"{score(clean(words), clean(e['q']))} shared") for e in faq], "Useful words shared with each known question", top=4)
view.say(reply(words, faq))
```

## How to work here

Every page has one job for you. **Read** the few lines at the top. **Run** the code that is there: it is nearly right, on purpose. **Watch it run** shows each line at work, with what every name holds. Then **change** it until the checks pass.

You will be wrong often. That is what the checks are for. Nobody sees it, and nothing can break.

## What you take with you

Every AI system, however large, is this program with stronger parts: something cleans the input, something finds the best match, something decides whether it is good enough, and something writes down what went wrong. In [[rag]] the word counting becomes an [[embedding]], and the fixed answers become a language model.
