---
title: A chat client that behaves
level: Small
summary: Sending one prompt to a model is easy. A chat that remembers, shows words as they arrive, survives errors and never grows too long takes more. You build all of it, without a framework hiding how it works.
teaches: Stateless APIs, message history, server-sent events, retries, context trimming
milestones: The parts that do the work :: It remembers, streams and survives errors | The working program :: You can really chat, and continue tomorrow
run: python run.py
---
```play Your chat
text first = My name is Ada :: First message
text second = What is my name? :: Second message
check memory = on :: Send the history along
===
from conversation import Chat
from fake_api import answer
import view
c = Chat("You are friendly.", answer)
view.message("You", first); view.message("Model", c.send(first))
if not memory: c.messages.clear()
view.message("You", second); r = c.send(second); view.message("Model", r, "good" if memory else "bad")
```

## What you will build

A chat program for the terminal. It talks to a language model over an **API**, an interface through which one program uses another over the network. To keep it free and repeatable, the "provider" here is a small file, `fake_api.py`. It sends the same kind of messages as a real one, and it can fail on demand.

## Before you start

You need Python classes and `try`/`except` from **Your first program**, and `yield` from the **Tokenizer** project. You do not need to have worked with a web service before.

## How the lessons connect

Each lesson removes one reason why a simple chat program fails in practice:

1. **It forgets.** The model does not remember anything, so your program has to (lesson 1).
2. **It feels slow.** You show the answer while it is being written (lesson 2).
3. **It gives up.** You try again after errors that pass, and only after those (lesson 3).
4. **It overflows.** You shorten long conversations without losing what matters (lesson 4).
5. **It is gone tomorrow.** You save conversations, connect all parts and add a window to type in (lessons 5 to 7).

## Why this matters at work

Nearly every AI product has a file like this one, often named `llm.py` or `chat.ts`. It is among the most copied and least tested parts of a young codebase. Three questions tell you quickly how good it is:

- *Where is the conversation stored?* The provider usually forgets it.
- *What happens when the provider is busy?*
- *What happens in the fortieth message?* "Nobody chats that long" is not an answer.

## In production

Teams use the official libraries of the providers, or send all calls through a shared service called an [[llm-gateway]]. Libraries are more direct. A gateway adds spending limits and a second provider for emergencies. You will build one later.

What goes wrong most often:

- **Everyone tries again at the same time.** After a short outage, thousands of clients repeat their request at once and cause the next one.
- **Careless shortening.** The rules at the beginning are cut away, or half a tool call remains, and the provider rejects the request.
- **No time limit.** A connection hangs, or a user closes the browser, and the answer is still being written and paid for.
