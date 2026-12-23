---
title: Remember whose words you read
stage: The parts that do the work
file: tainted.py
gives: A rule that holds even when the model is fooled
prod: Known as **taint tracking**, or Simon Willison's "lethal trifecta": private data, foreign text, a way out. Any two are fine. Agents with all three get robbed.
deep: security#Taint: remember where text came from | security#Two models with different rights
---
Filters look at words, and there are endless words. This lock looks at **what happened**. Once the agent has read text from a stranger, everything after that is suspicious. From then on, it may not send anything outside without a person's yes.

```build
=== task
`note(tool)` records which tool ran. `may(tool)` returns `"yes"`, or `"ask"` if the tool is a way out, foreign text was read **and** private data was read. Tools in none of the lists are treated as foreign **and** as a way out.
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
