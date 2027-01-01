---
title: ContextTrace: answers from company documents
level: Large
summary: Build the AI system that companies ask for most: an assistant that answers questions from private documents, shows where each answer comes from, and says "I don't know" when it does not. From the first upload to a running service, in 40 lessons.
teaches: RAG from end to end, plus the software around it that makes it survive real users
brief: contexttrace
run: python serve.py
milestones: Take in a document :: The same file sent twice is stored once | Cut it into chunks :: Documents become passages that keep their heading | Make it searchable :: A question finds the right passage, by meaning and by exact word | Index it by itself :: Work survives a crash, an outage and a new version | Answer, or say no :: Answers carry proof, and weak evidence gets an honest no | Prove it works :: You can say how good it is, with a number | Run it for real :: It is traced, priced, cached and protected | Give it hands :: It can act, but only with approval | Ship it and keep it healthy :: A bad change is stopped, or rolled back | One running service :: All of it runs as one service, with a database, a worker, an API and a page
---
```play Ask it something
text question = How many vacation days do employees get? :: Your question
===
from system import ask
import view
r = ask(question)
view.message("Answer", r["answer"], "good" if r["state"] == "answered" else "")
```

## What you will build

An employee asks: "How many days of leave do I get?" The answer is on page 12 of a handbook that no language model has ever read. Your system finds the right paragraph, gives it to a model, and shows the answer together with its source. This is [[rag|retrieval-augmented generation]], or RAG for short.

The first version of such a system can be written in an afternoon. The other 90% of the work is what happens after that: a file is uploaded twice, a server crashes in the middle, a second customer must not see anything of the first, and somebody asks a question that no document answers. That is why this project has 40 lessons.

The two outside services, the embedding model and the language model, are small stand-ins in `toolkit.py`. So everything runs in your browser. At the end you replace two functions, and it is real.

## Before you start

Do **A vector database from scratch** and **An evaluation lab** first if you can. Their ideas come back here, with a short reminder each time. You need dictionaries, classes and exceptions. No experience with databases or servers is needed.

## How the lessons connect

The project follows a document on its way through the system:

1. **Take in a document** (lessons 1 to 3): accept files without duplicates or lost data.
2. **Cut it into chunks** (4 and 5): pieces that can be found and understood.
3. **Make it searchable** (6 to 11): by meaning, by words, and both together.
4. **Index it by itself** (12 to 14): in the background, even through crashes.
5. **Answer, or say no** (15 to 19): only from allowed documents, with checked sources.
6. **Prove it works** (20 to 23): with numbers you can trust.
7. **Run it for real** (24 to 29): see, pay for, and protect it.
8. **Give it hands** (30 and 31): several searches, and actions with permission.
9. **Ship it and keep it healthy** (32 to 34): release carefully, and find what to fix next.
10. **One running service** (35 to 40): a database, a worker, an API and a web page.

You need not do it in one go. Each part ends with something that works, so these are good places for a break.

## Why this matters at work

Nearly every company builds something like this: an assistant for its own wiki, help for customers, a search through contracts. It is probably the most frequent AI project of all.

If such a system gives a wrong answer, most people change the prompt. Better to follow one question all the way through. Was the document there at all? Was the right piece found? Did it reach the model? Usually the mistake happened long before the model.

## In production

Many teams keep the documents and the vectors in PostgreSQL, with an extension for vectors. Others use a separate search engine. PDF files are taken apart by special programs, and that is often more work than the AI.

What goes wrong most often:

- **Permissions are forgotten in the search.** Suddenly somebody can ask about their colleagues' salaries.
- **Old and new vectors are mixed.** After a change of the embedding model, the search gets worse, without any error.
- **The system must always answer.** Then it invents what is missing, and sounds just as sure.
