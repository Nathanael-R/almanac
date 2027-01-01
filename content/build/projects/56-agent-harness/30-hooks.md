---
title: Hooks: rules that do not depend on the model
stage: The parts that do the work
file: hooks.py
gives: Your own code before and after every action
prod: Coding agents let you set up hooks in a config file. You could format code after each edit, block writes to the production database, or log every shell command. The model can ignore an instruction in the prompt, but it can't skip a hook.
deep: harness#Hooks: rules in code | security#Design for a fooled model
---
"Never send mail to anybody outside the company." You write this into the system prompt, and it works nearly always. The problem is the word *nearly*. After a long conversation, or because of a trick in a document, the model forgets it once, and the mail is gone.

A rule that must always hold belongs in code. In the coding agent, you asked a person before risky actions. A [[hook]] is more general: a function of your own that runs **before** or **after** each tool.

## Three possible answers

A hook before an action receives the name and the arguments, and returns one of these:

| Answer | Meaning |
|---|---|
| `None` | no objection |
| `{"deny": "reason"}` | not allowed, and why |
| `{"args": {...}}` | allowed, but with these arguments |

```python
def no_weekend(name, args):
    if name == "book_room" and args["day"] in ("Saturday", "Sunday"):
        return {"deny": "The office is closed at weekends."}

def small_letters(name, args):
    return {"args": {**args, "day": args["day"].lower()}}

print(no_weekend("book_room", {"day": "Sunday"}))
print(no_weekend("book_room", {"day": "Monday"}))
print(small_letters("book_room", {"day": "Monday"}))
```

```output
{'deny': 'The office is closed at weekends.'}
None
{'args': {'day': 'monday'}}
```

If there are several, each one sees the arguments as the one before it left them. The first refusal ends the round.

## What if the rule itself breaks?

A hook is code, and code has bugs. If it crashes, you do not know whether the action was allowed. A lock that opens when it is broken is no lock. So refuse when in doubt. This is called [[fail-closed]].

## Look at the right place

How do you recognise an address inside the company? Searching for the name of the company anywhere in the address is not enough:

```python
for to in ["ada@acme.test", "acme.test@evil.example"]:
    print(to, "| contains:", "acme.test" in to, "| ends with:", to.endswith("@acme.test"))
```

```output
ada@acme.test | contains: True | ends with: True
acme.test@evil.example | contains: True | ends with: False
```

```predict
Q: The rule "no mail to strangers" is now in a hook. Do you delete the sentence from the prompt?
- Yes, it has no function any more >> Then the agent plans to send the mail, and is only stopped at the last moment.
+ No. The prompt explains the rule, and the hook enforces it >> If the agent knows the rule, it looks for another way from the beginning.
- Yes, two rules contradict each other >> They say the same thing.
```

```build
=== task
1. In `before`, catch **every** exception, and return the arguments with a reason such as `A rule could not be checked: ...`.
2. Use the new arguments if a hook returns `"args"`.
3. In `inside_only`, check the **end** of the address, including the `@`.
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

## What you have now

Rules that hold even if the model does not want them to. Coding assistants let you configure such hooks, for example to format every changed file, or to protect the real database.

`after` does the same for results, for example to blacken a card number. Results have another problem, though: some are gigantic.

```work Bola, engineer
"I wrote in the prompt, in capitals, that it must never delete files. It deleted one."
- "Write it twice." >> Twice a wish is still a wish.
+ "Move that rule into a hook. The prompt explains it, the hook enforces it." >> Keep the sentence too: the agent then plans around it instead of running into the wall.
- "Use a better model." >> It will break the rule less often. For deleted files, less often is not good enough.
```
