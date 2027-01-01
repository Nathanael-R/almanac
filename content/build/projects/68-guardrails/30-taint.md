---
title: Taint tracking: remember whose words you read
stage: The parts that do the work
file: tainted.py
gives: A rule that holds even when the model is fooled
prod: Security people call this **taint tracking**. Simon Willison has a name for the dangerous mix, the "lethal trifecta": text from strangers, private data, and a way to send things out. If one session has all three, ask a person before anything leaves.
deep: security#Taint: remember where text came from | security#Two models with different rights
---
Filters for words are always one step behind, because the same attack can be worded in a thousand ways. So ask a different question. Not "does this text sound dangerous?", but: **what has this conversation touched so far, and what does it want to do now?**

Three things have to come together for data to be stolen:

1. a text by a **stranger**, which gives the orders
2. **private** data, which is worth something
3. a **way out**, such as sending a mail

Each of them alone is harmless. Two of them as well. Only all three together are dangerous, and this is why it is called the [[lethal-trifecta]].

So the session keeps a list of the tools that were used. If a way out is needed, it looks at the list:

```python
from tainted import Session

s = Session()
print("send right at the start:", s.may("send_mail"))
s.note("open_page")
print("after a web page:       ", s.may("send_mail"))
s.note("read_files")
print("after private files too:", s.may("send_mail"))
```

```output
send right at the start: yes
after a web page:        yes
after private files too: ask
```

The rule holds **even if the model has been completely fooled**. It does not matter how clever the text was. This way of thinking is called taint tracking: what has touched something dirty counts as dirty.

## Sets for the kinds of tools

```python
FOREIGN, PRIVATE = {"read_mail", "open_page"}, {"read_mail", "read_files"}
used = ["read_mail"]
print(any(t in FOREIGN for t in used), any(t in PRIVATE for t in used))
print("new_plugin" in FOREIGN | PRIVATE)
```

```output
True True
False
```

`read_mail` is in both sets. Mails are private, **and** strangers write them. So reading a mail alone fulfils two of the three conditions.

`|` puts two sets together. A tool that is in no list is unknown. Assume the worst: it may bring in foreign text, and it may be a way out.

```predict
Q: Why not simply ask before **every** mail? That would be even safer.
- It would be, so do it >> For how many days will people really read the question?
+ After twenty harmless questions, people click "yes" without reading >> Then the one dangerous mail gets a yes too. Ask rarely, and at the right moment.
- Because it is slower >> A little, but that is not the reason.
```

```build
=== task
`may(tool)` asks at every way out. Change it so that it returns `"ask"` only if all of these are true:

1. The tool is a way out, or it is unknown.
2. Foreign text was read. Unknown tools count as foreign.
3. Private data was read.

Otherwise it is `"yes"`.
=== starter
FOREIGN = {"read_mail", "open_page"}
PRIVATE = {"read_mail", "read_files"}
OUT = {"send_mail", "post"}
SAFE = {"calculator", "today"}

class Session:
    def __init__(self):
        self.used = []

    def note(self, tool: str) -> None:
        self.used.append(tool)

    def may(self, tool: str) -> str:
        return "ask" if tool in OUT else "yes"
=== lines
PRIVATE = :: `read_mail` stands in two lists. It is private **and** written by strangers. So reading mail alone already gives two of the three dangers.
return "ask" if tool in OUT :: Asks for every mail, even when nothing foreign was read. After twenty such questions people click yes without looking, and the one real attack gets a yes too.
=== check
Sending is fine at first :: _s().may("send_mail") == "yes"
After reading mail, ask :: _s("read_mail").may("send_mail") == "ask"
Two of three is fine :: _s("open_page").may("post") == "yes" and _s("read_files").may("post") == "yes"
Together they are not :: _s("open_page", "read_files").may("post") == "ask"
Reading goes on :: _s("read_mail").may("read_files") == "yes" and _s("read_mail").may("calculator") == "yes"
The unknown is not trusted :: _s("new_plugin", "read_files").may("post") == "ask" and _s("read_mail").may("new_plugin") == "ask"
=== helpers
def _s(*used):
    s = Session()
    for t in used: s.note(t)
    return s
=== hint
`known = FOREIGN | PRIVATE | OUT | SAFE`. `foreign = any(t in FOREIGN or t not in known for t in self.used)`.
=== solution
FOREIGN = {"read_mail", "open_page"}
PRIVATE = {"read_mail", "read_files"}
OUT = {"send_mail", "post"}
SAFE = {"calculator", "today"}

class Session:
    def __init__(self):
        self.used = []

    def note(self, tool: str) -> None:
        self.used.append(tool)

    def may(self, tool: str) -> str:
        known = FOREIGN | PRIVATE | OUT | SAFE
        foreign = any(t in FOREIGN or t not in known for t in self.used)
        private = any(t in PRIVATE for t in self.used)
        way_out = tool in OUT or tool not in known
        return "ask" if way_out and foreign and private else "yes"
```

## What you have now

A rule that does not have to recognise a single attack, and still stops the worst of them. If you take only one thing from this project with you, take this one.

But you also want to **know** when somebody tries it.
