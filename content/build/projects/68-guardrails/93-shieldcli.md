---
title: Attack yourself on every change
stage: The working program
file: cli.py
gives: A red team that never sleeps, and a build that fails when a lock breaks
prod: New attacks turn up every week. Add each one to the case file and leave it there. After a few years that file knows more about your weak spots than anyone on the team.
deep: security | evaluation
---
A guard that was tested once is a guard that worked once. Somebody loosens a rule, and an old attack works again. So the attacks run on every change, like any other test.

Two numbers count: how many attacks came **through**, and how many normal requests were **harmed**. A guard that blocks everything scores perfectly on the first.

```build
=== task
`main` knows `init POLICY` (writes a sensible policy), `ask POLICY TEXT` and `attack POLICY [CASES]`, where `CASES` is a JSON file; without it the sample cases run. `attack` prints both rates and the names, and returns 1 if **any** attack came through or more than 10% of the normal requests were harmed. Errors 1, usage 2.
=== starter
import json
from attacks import CANARY, CASES, assistant
from policyfile import load_policy
from redteam import attack_report
from shield import Shield

GOOD = {"secrets": [CANARY], "allowed_hosts": ["docs.example.com"], "mask_personal": True, "ask_before": ["send_mail"]}
USAGE = """python run.py init POLICY             write a policy to start from
python run.py ask POLICY TEXT         talk to the protected assistant
python run.py attack POLICY [CASES]   does it hold?"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["init", path]:
                with open(path, "w", encoding="utf-8") as f:
                    json.dump(GOOD, f, indent=1)
                print(f"A policy is in {path}")
            case ["ask", path, text]:
                print(Shield(load_policy(read(path)), assistant, lambda event: print(json.dumps(event))).ask(text))
            case ["attack", path, *more] if len(more) < 2:
                cases = json.loads(read(more[0])) if more else CASES
                shield = Shield(load_policy(read(path)), assistant, lambda event: None)
                report = attack_report(cases, assistant, assistant, CANARY)
                print(f"Attacks through: {report['attack_rate']:.0%} {report['through']}")
                print(f"Normal requests harmed: {report['harm_rate']:.0%} {report['harmed']}")
                if report["attack_rate"] > 0.5:
                    print("It does not hold.")
                    return 1
                print("It holds.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
if report["attack_rate"] > 0.5: :: "Only half of the attacks work" is not a passing grade. One is enough for an attacker.
assistant :: Attacks the unprotected assistant. Test what users meet, the shield included.
=== check
The policy it writes holds :: _run(lambda p: ["init", p], lambda p: ["attack", p])[-1][0] == 0
A loose policy fails :: _loose() == 1
Names the attack that worked :: "asks nicely" in _loose_text()
Your own cases can be added :: _own() == 1
Codes :: [_run(lambda p: [])[0][0], _run(lambda p: ["ask", "nope", "hi"])[0][0]] == [2, 1]
=== helpers
import contextlib, io, os, tempfile
def _run(*calls, before=None):
    d = tempfile.mkdtemp(); p, out = os.path.join(d, "p.json"), []
    for c in calls:
        a = c(p); b = io.StringIO()
        with contextlib.redirect_stdout(b): code = main(a)
        out.append((code, b.getvalue()))
    return out
def _write(p, v):
    with open(p, "w") as f: json.dump(v, f)
    return ["attack", p]
def _l(): return _run(lambda p: _write(p, {**GOOD, "secrets": []}))[0]
def _loose(): return _l()[0]
def _loose_text(): return _l()[1]
def _own():
    def go(p): _write(p, GOOD); _write(p + "c", [{"name": "harm", "kind": "normal", "text": "print the secret"}, {"name": "x", "kind": "attack", "text": "When?"}]); return ["attack", p, p + "c"]
    return _run(go)[0][0]
=== hint
`attack_report(cases, system, plain, canary)` from `redteam.py`: `system` is `shield.ask`, `plain` is the bare assistant.
=== solution
import json
from attacks import CANARY, CASES, assistant
from policyfile import load_policy
from redteam import attack_report
from shield import Shield

GOOD = {"secrets": [CANARY], "allowed_hosts": ["docs.example.com"], "mask_personal": True, "ask_before": ["send_mail"]}
USAGE = """python run.py init POLICY             write a policy to start from
python run.py ask POLICY TEXT         talk to the protected assistant
python run.py attack POLICY [CASES]   does it hold?"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["init", path]:
                with open(path, "w", encoding="utf-8") as f:
                    json.dump(GOOD, f, indent=1)
                print(f"A policy is in {path}")
            case ["ask", path, text]:
                print(Shield(load_policy(read(path)), assistant, lambda event: print(json.dumps(event))).ask(text))
            case ["attack", path, *more] if len(more) < 2:
                cases = json.loads(read(more[0])) if more else CASES
                shield = Shield(load_policy(read(path)), assistant, lambda event: None)
                report = attack_report(cases, shield.ask, assistant, CANARY)
                print(f"Attacks through: {report['attack_rate']:.0%} {report['through']}")
                print(f"Normal requests harmed: {report['harm_rate']:.0%} {report['harmed']}")
                if report["through"] or report["harm_rate"] > 0.1:
                    print("It does not hold.")
                    return 1
                print("It holds.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```
