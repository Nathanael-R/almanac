---
title: Rules that do not depend on the model
stage: The parts that do the work
file: hooks.py
gives: Your own code before and after every action
prod: Production coding agents let you wire hooks straight into a config file to auto-format after edits, block writes to production databases, or audit every shell command. A line in a prompt is only a request; a hook is a rule enforced in code.
deep: harness#Hooks: rules in code | security#Design for a fooled model
---
Writing "Never send email outside the company" in your system prompt works almost every time, and *almost* is where security incidents live. A long conversation, an ambiguous user ask, or a clever prompt injection tucked inside a document can still talk the model into firing off `send_mail` to a stranger.

A [[hook]] moves that boundary out of persuasion and into plain code. Your harness runs `before` hooks ahead of every tool call so they can inspect arguments, rewrite them, or deny the action outright, and `after` hooks once the tool returns to scrub sensitive fields like card numbers. If a hook crashes while checking a rule, the safe choice is to refuse the call rather than wave it through.

```build
=== task
`before(hooks, name, args)` asks every hook in turn. A hook returns `None` (fine), `{"deny": reason}`, or `{"args": new_args}`, which the next hook then sees. Return `(args, reason)`, with `reason` `None` if all agree. The first refusal ends it. **A hook that crashes counts as a refusal.** `after(hooks, name, result)` lets each hook return a new text or `None`. `inside_only` refuses `send_mail` to addresses that do not end in `@acme.test`.
=== starter
def before(hooks: list, name: str, args: dict) -> tuple[dict, str | None]:
    for hook in hooks:
        try:
            answer = hook(name, args)
        except ZeroDivisionError as e:
            continue
        if not answer:
            continue
        if "deny" in answer:
            return args, answer["deny"]
        pass
    return args, None

def after(hooks: list, name: str, result: str) -> str:
    for hook in hooks:
        changed = hook(name, result)
        result = result if changed is None else changed
    return result

def inside_only(name: str, args: dict):
    if name == "send_mail" and "acme.test" not in args.get("to", ""):
        return {"deny": f"Mail to {args.get('to')} leaves the company. Save a file instead."}
=== lines
except ZeroDivisionError as e: :: Your rule has a bug, and the crash takes the whole agent down.
continue :: A broken lock that stands open. Refuse when you cannot check: [[fail-closed]].
pass :: The corrected arguments are thrown away, and the original goes through.
"acme.test" not in args.get("to", "") :: `acme.test@evil.example` contains the right words, in the wrong place.
=== check
Lets normal work through :: before([inside_only], "save_file", {"path": "a"}) == ({"path": "a"}, None)
Blocks mail to strangers :: before([inside_only], "send_mail", {"to": "x@example.org"})[1] is not None
Is not fooled by the name :: before([inside_only], "send_mail", {"to": "acme.test@example.org"})[1] is not None
Hands changed arguments on :: before([lambda n, a: {"args": {**a, "x": 1}}, lambda n, a: {"args": {**a, "y": a["x"] + 1}}], "t", {})[0] == {"x": 1, "y": 2}
A broken rule refuses :: before([lambda n, a: 1 / 0], "t", {})[1] is not None and before([lambda n, a: a["nope"]], "t", {})[1] is not None
Can clean results :: after([lambda n, r: r.replace("4111", "****"), lambda n, r: None], "t", "card 4111") == "card ****"
=== helpers

=== hint
Put `try` around the call of one hook only, not around the whole loop.
=== solution
def before(hooks: list, name: str, args: dict) -> tuple[dict, str | None]:
    for hook in hooks:
        try:
            answer = hook(name, args)
        except Exception as e:
            return args, f"A rule could not be checked: {e}"
        if not answer:
            continue
        if "deny" in answer:
            return args, answer["deny"]
        args = answer.get("args", args)
    return args, None

def after(hooks: list, name: str, result: str) -> str:
    for hook in hooks:
        changed = hook(name, result)
        result = result if changed is None else changed
    return result

def inside_only(name: str, args: dict):
    if name == "send_mail" and not args.get("to", "").endswith("@acme.test"):
        return {"deny": f"Mail to {args.get('to')} leaves the company. Save a file instead."}
```

```work Bola, engineer
"I wrote in the prompt, in capitals, that it must never delete files. It deleted one."
- "Write it twice." >> Twice a wish is still a wish.
+ "Move that rule into a hook. The prompt explains it, the hook enforces it." >> Keep the sentence too: the agent then plans around it instead of running into the wall.
- "Use a better model." >> It will break the rule less often. For deleted files, less often is not good enough.
```
