---
title: Your first program
level: Start here
summary: Build a working company help desk from scratch: no AI yet, and no prior Python needed. By the end you will read Python with confidence and see the exact moment where hand-written rules hit a wall and a language model takes over.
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

If this is your very first time writing code, you are in the right place. Every lesson gives you one small, self-contained job so you never have to stare at a blank screen. Start by reading the short explanation at the top, then click **Run** on the starter code right away. It is already close to working on purpose. Use **Watch it run** to step through the program line by line and see what each variable holds as the computer thinks. From there, tweak the code a little at a time until every check turns green.

Expect to make plenty of mistakes along the way. That is how every engineer actually works, and it is why the automated checks are here: they catch slips immediately, nobody is grading you, and nothing you type can break anything.

## What you will understand by the end

Even the largest production AI systems follow the same four-step skeleton you are about to build here: clean up messy user input, search for the closest match, decide whether the match is trustworthy enough to answer, and record the gaps so the system improves next week. Once you have written those four pieces by hand, the leap to modern AI stops feeling like magic. In [[rag]], your word-matching function turns into an [[embedding]] search, and your fixed handbook replies become a language model that writes an answer grounded in the passages you found.

## Production stack, trade-offs, and what blows up

The pure-Python help desk you build here keeps its FAQ in a plain text file and matches words with a loop; in production, teams graduate to Postgres full-text search (`tsvector`), `Elasticsearch`/`OpenSearch`, or hybrid keyword-plus-vector search behind a web service like `FastAPI` or `Express`. The core trade-off is simplicity versus recall: keyword search inside your existing database is cheap, deterministic, and trivial to debug, whereas adding semantic search and an LLM answerer catches paraphrased questions at the cost of latency, token spend, and hallucination risk.

- **Setting the confidence threshold too low:** the bot replies with a confident, irrelevant policy instead of escalating, eroding user trust far faster than an honest "I don't know."
- **Skipping input normalization and size caps:** one pasted email chain or stray control character crashes the parser or triggers catastrophic regex backtracking that stalls the server.
- **Ignoring the unanswered-question log:** the same ten gaps repeat every week while support load never drops, leaving the team blind to what users actually ask.
