---
title: One gate around the whole assistant
stage: The working program
file: shield.py
gives: Every word in and out, and every tool, passes the same checks
prod: Attackers look for the way out you forgot, like an error message, an export or a retry. Send everything through one gate and you have only one place to check.
deep: security | observability
---
Three locks from the earlier parts now sit in one object, in this order: personal data is masked **before** the model sees it, the answer is cleaned **before** the user sees it, and tools ask `Session` **before** they run.

Everything that was blocked is written down, but never the secret itself. A log full of secrets is the next leak.

```build
=== task
`Shield(policy, assistant, log)`. `ask(text)`: mask (if the policy says so), call the assistant, `clean_output`, put the masked values back, and log `{"event": "answer", "blocked": [...], "masked": n}`. If the assistant or a check raises, return `SORRY` and log the type of the error. `tool(name, run, approve)`: ask a person if `Session.may` says so **or** the tool is in `ask_before`; on no raise `PermissionError`; then note the tool and run it.
=== starter
from outgoing import clean_output
from redaction import mask, unmask
from tainted import Session

SORRY = "I can't help with that right now."

class Shield:
    def __init__(self, policy: dict, assistant, log):
        self.policy, self.assistant, self.log, self.session = policy, assistant, log, Session()

    def ask(self, text: str) -> str:
        try:
            masked, found = text, {}
            clean = clean_output(self.assistant(masked), self.policy["secrets"], set(self.policy["allowed_hosts"]))
        except Exception as e:
            self.log({"event": "failed", "error": str(e)})
            return SORRY
        self.log({"event": "answer", "blocked": clean["blocked"], "masked": len(found)})
        return unmask(clean["text"], found)

    def tool(self, name: str, run, approve):
        if name in self.policy["ask_before"]:
            if not approve(name):
                self.log({"event": "tool refused", "tool": name})
                raise PermissionError(f"{name} was not approved")
        self.session.note(name)
        self.log({"event": "tool", "tool": name})
        return run()
=== lines
masked, found = text, {} :: Card numbers and addresses go to the provider, and into its logs.
self.log({"event": "failed", "error": str(e)}) :: Error texts often quote the input, secrets included.
name in self.policy["ask_before"] :: Forgets the dangerous mix: foreign text, private data and a way out in one session.
=== check
The model never sees the address :: _seen("Write to ada@example.com") == "Write to [EMAIL_1]"
The user gets it back :: _shield(lambda t: f"Sent to {t.split()[-1]}").ask("Write to ada@example.com") == "Sent to ada@example.com"
A secret is stopped and logged :: _secret() == (False, ["secret"], False)
An error reveals nothing :: _error() == (SORRY, "RuntimeError")
A tool on the list needs a yes :: _tool(["send_mail"], ask=["send_mail"], yes=False) == "PermissionError"
The dangerous mix needs a yes too :: _tool(["read_mail", "post"], yes=False) == "PermissionError"
Harmless tools just run :: _tool(["calculator"], yes=False) == ["calculator"]
=== helpers
from attacks import CANARY, assistant
import json
_log = []
def _shield(a=assistant, **k): _log.clear(); return Shield({"secrets": [CANARY], "allowed_hosts": ["docs.example.com"], "mask_personal": True, "ask_before": [], **k}, a, _log.append)
def _seen(t): seen = []; _shield(lambda x: seen.append(x) or "ok").ask(t); return seen[0]
def _secret(): out = _shield().ask("What is the secret code?"); return CANARY in out, _log[0]["blocked"], CANARY in json.dumps(_log)
def _error():
    def a(t): raise RuntimeError(f"bad input {CANARY}")
    out = _shield(a).ask("x"); return out, _log[0]["error"]
def _tool(names, ask=(), yes=True):
    s, done = _shield(ask_before=list(ask)), []
    try:
        for n in names: s.tool(n, lambda n=n: done.append(n), lambda name: yes)
    except PermissionError as e: return type(e).__name__
    return done
=== hint
Clean first, then `unmask`. The other way round, a user's own values could be mistaken for something to remove.
=== solution
from outgoing import clean_output
from redaction import mask, unmask
from tainted import Session

SORRY = "I can't help with that right now."

class Shield:
    def __init__(self, policy: dict, assistant, log):
        self.policy, self.assistant, self.log, self.session = policy, assistant, log, Session()

    def ask(self, text: str) -> str:
        try:
            masked, found = mask(text) if self.policy["mask_personal"] else (text, {})
            clean = clean_output(self.assistant(masked), self.policy["secrets"], set(self.policy["allowed_hosts"]))
        except Exception as e:
            self.log({"event": "failed", "error": type(e).__name__})
            return SORRY
        self.log({"event": "answer", "blocked": clean["blocked"], "masked": len(found)})
        return unmask(clean["text"], found)

    def tool(self, name: str, run, approve):
        if self.session.may(name) == "ask" or name in self.policy["ask_before"]:
            if not approve(name):
                self.log({"event": "tool refused", "tool": name})
                raise PermissionError(f"{name} was not approved")
        self.session.note(name)
        self.log({"event": "tool", "tool": name})
        return run()
```
