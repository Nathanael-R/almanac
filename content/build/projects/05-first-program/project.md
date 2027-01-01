---
title: Your first program
level: Start here
summary: Build a small help desk from nothing. You don't need to know any Python or anything about AI. Each lesson adds one new idea to the same program. At the end, you will see why rules written by hand aren't enough, and what a language model is good for.
teaches: Variables, functions, decisions, lists, loops, dictionaries, files, errors, objects, a command-line program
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

## Who this is for

This project is the start of the course. You do not need to have written code before. If you already know Python, read the titles below, do the lessons whose topic you are unsure about, and go on to the tokenizer.

## What you will build

A help desk for a company. Someone types a question, the program finds the closest question it knows and gives the stored answer. If nothing is close enough, it says so and writes the question down for the team.

That takes four pieces, and each group of lessons adds one:

1. **Talk to a person.** Variables, functions and lists let the program greet someone and show what it knows (lessons 1 to 3).
2. **Compare two sentences.** You clean up what people type and count the words two sentences share (lessons 4 and 5).
3. **Find and decide.** You store questions with their answers, find the closest one, and refuse when it is not close enough (lessons 6 to 8).
4. **Become a real program.** It reads its answers from a file, remembers what it could not answer, and runs from the command line (lessons 9 to 12).

## How a lesson works

Every lesson in this course has the same shape:

1. **An explanation** of one new idea, with small examples and what they print.
2. **A question** to check that the idea has landed. Answer it before you go on. If you get it wrong, read the reply, because it tells you what to look at again.
3. **An exercise.** The editor is never empty. You get code that almost works, a description of what it should do, and automatic checks. Press **Run tests** straight away to see which checks fail, then change a little at a time.
4. **A short summary** of what you have now, and why the next lesson follows.

Use **Watch** whenever you are unsure what a line does. It goes through the program step by step and shows what every variable holds.

You will make mistakes, and that is a normal part of programming at every level. The checks are there to find them early. Nothing you type can break anything.

## Where this leads

Large AI products go through the same steps as this help desk. They tidy up the question, look for what fits best, decide if it is good enough, and write down what was missing. In later projects, you will search by meaning and not by counting words, with an [[embedding]]. And a language model will write the answer from the passages you found. Both together are called [[rag]].

## In production

A real help desk would not keep its answers in a text file or compare words with a loop. Teams use the full-text search in Postgres, or a search engine such as Elasticsearch or OpenSearch, behind a web service. Keyword search like yours is cheap, fast and easy to check. Adding search by meaning and a language model catches questions in other words, and costs more time and money per question. It can also invent things.

Three mistakes to know about, all of which you will meet in small form here:

- **The limit for answering is too low.** The bot gives a confident answer to a different question. People lose trust in it much faster than after an honest "I don't know".
- **Input is not cleaned or limited.** Someone pastes a whole e-mail chain, and the program becomes slow or crashes.
- **Nobody reads the list of unanswered questions.** The same ten gaps come back every week.
