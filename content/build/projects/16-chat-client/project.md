---
title: A chat client that behaves
level: Small
summary: Calling a model is one HTTP request. A chat that remembers, streams, survives errors and stays within its limits is a small piece of engineering. Build it without a framework.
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

## Where you meet it

- **Every product with a model in it** has this file somewhere, often called `llm.py` or `client.py`. It is usually the most copied and least tested code in the company.
- **Frameworks and SDKs** hide these parts. When something goes wrong at night, you will be reading them.

## If you join a team that uses it

Ask three questions. *Where is the conversation stored?* (The provider usually does not keep it for you.) *What happens on a 429 or a timeout?* *What do we do when a conversation gets too long?* If the third answer is "that never happens", you found your first bug.
