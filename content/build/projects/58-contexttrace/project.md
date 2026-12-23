---
title: ContextTrace: answers from company documents
level: Large
summary: The system companies ask for most: ask a question, get an answer from your own documents, with proof. A complete codebase of 40 files, from the first upload to a running service with its own page.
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

## Where you meet it

- **Company search and support assistants**: Glean, Notion AI, Zendesk's bots, and the internal project nearly every company has started.
- **Legal, medical and technical** question answering, where an answer without a source is worthless.

## If you join a team that uses it

Take one wrong answer and follow it back: was the right passage found? Did it survive the ranking? Was it in the prompt? Did the model ignore it? The step where it was lost is where the work is. In most teams it is search, while everybody is busy with the prompt.
