---
title: Remember whose words you read
stage: The parts that do the work
file: tainted.py
gives: A rule that holds even when the model is fooled
prod: Security teams call this **taint tracking**, or Simon Willison's "lethal trifecta": untrusted external text, access to private data, and a channel to send data out. Any two are manageable; once one session touches all three, require explicit human approval before anything leaves.
deep: security#Taint: remember where text came from | security#Two models with different rights
---
Word-based filters are always playing catch-up because attackers can rephrase a prompt injection a thousand different ways. **Taint tracking** stops trying to outguess phrasing and watches *data flow* instead: what has this session touched so far, and what is it trying to do next?

The rule is crisp and forgiving at the same time. Reading private files alone is safe; browsing a public page alone is safe; even emailing a colleague before reading strangers' input is safe. The danger fires only when all three meet in one session: the agent has seen untrusted foreign text *and* private data, and now calls an outbound tool like `send_mail` or `post` (or any unfamiliar plugin, failing closed). That is the exact moment to pause and `"ask"` a human.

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
