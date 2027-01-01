---
title: Settings that fail early
stage: Fit for a server
file: appconfig.py
gives: One place for all settings, checked before the first request
prod: If you don't check your settings at startup, you find out about a missing key when the first real request comes in, probably at 3 a.m. Keep keys out of the logs too. Once one has been logged, you have to replace it everywhere.
deep: python-and-services | security#Secrets and system prompts
---
The same program runs in three places: on your laptop, on a test server, and in production. The code is the same everywhere. What differs are the **settings**: which model, which key, how long to wait.

They do not belong in the code, but come from outside, as **environment variables**. These are texts that the system gives to a program when it starts. In Python they are in `os.environ`, which behaves like a dictionary.

## Everything is a text

```python
env = {"TIMEOUT": "20"}
print(repr(env.get("TIMEOUT")), repr(env.get("MAX_TOKENS", "1024")))
for text in ["20", "0", "soon", "-5"]:
    print(repr(text), text.isdecimal() and int(text) > 0)
```

```output
'20' '1024'
'20' True
'0' False
'soon' False
'-5' False
```

Nobody has checked these values. `isdecimal` is true if a text consists only of digits, so `"-5"` and `"soon"` fail.

## Three rules

**Check at the start.** If you do not, you notice a missing key only when the first customer arrives, perhaps at three in the morning. A program that does not start at all is noticed by the person who has just installed it. This is called [[fail-fast]].

**Name all problems at once.** Three mistakes in the settings, and a program that stops at the first: then somebody restarts it three times. Collect them in a list, and raise one error at the end.

**A [[secret]] never appears in a log.** This happens faster than you think, because somebody prints the settings to find a mistake:

```python
from dataclasses import dataclass, field

@dataclass
class Open:
    model: str
    api_key: str

@dataclass
class Careful:
    model: str
    api_key: str = field(repr=False)

print(Open("m", "s3cret"))
print(Careful("m", "s3cret"))
```

```output
Open(model='m', api_key='s3cret')
Careful(model='m')
```

With `repr=False`, the field exists as usual, but is left out when printing.

```predict
Q: The key was in the log for one hour. Then somebody deleted the line. Is everything all right again?
- Yes, it is no longer there >> Logs are copied, sent on and stored in backups.
+ No, the key must be replaced >> You do not know who has seen it. A key that was once somewhere open counts as stolen.
- Yes, if only colleagues read the log >> Do you know that? And do they need this key?
```

```build
=== task
`load_config` nearly works:

1. It stops at the first wrong number. Add the text to `problems` instead, so that all of them are reported together.
2. If you print a `Config`, the key is in it. Leave it out with `field(repr=False)`.
=== starter
from dataclasses import dataclass, field

@dataclass(frozen=True)
class Config:
    model: str
    api_key: str
    max_tokens: int
    timeout: int

def load_config(env: dict) -> Config:
    problems, numbers = [], {}
    model, key = env.get("MODEL", "stand-in"), env.get("ANTHROPIC_API_KEY", "")
    if model != "stand-in" and not key:
        problems.append(f"ANTHROPIC_API_KEY is missing, and {model} needs it")
    for name, default in (("MAX_TOKENS", "1024"), ("TIMEOUT", "60")):
        text = env.get(name, default)
        if text.isdecimal() and int(text) > 0:
            numbers[name] = int(text)
        else:
            raise ValueError(f"{name} must be a whole number above 0, not {text!r}")
    if problems:
        raise ValueError("Settings are wrong: " + "; ".join(problems))
    return Config(model, key, numbers["MAX_TOKENS"], numbers["TIMEOUT"])
=== lines
raise ValueError(f"{name} must be a whole number above 0, not {text!r}") :: This stops at the first mistake. Collect them, and raise at the end.
api_key: str :: `print(config)` now shows the key, and logs are read by many people. `repr=False` leaves it out.
=== check
Works without any settings :: load_config({}) == Config("stand-in", "", 1024, 60)
Reads settings :: load_config({"MODEL": "claude-opus-5-6", "ANTHROPIC_API_KEY": "k", "TIMEOUT": "20"}).timeout == 20
A real model needs a key :: "ANTHROPIC_API_KEY" in _err({"MODEL": "claude-opus-5-6"})
Names all problems :: all(w in _err({"MODEL": "claude-opus-5-6", "TIMEOUT": "soon", "MAX_TOKENS": "0"}) for w in ("ANTHROPIC_API_KEY", "TIMEOUT", "MAX_TOKENS")) :: collect in `problems`
Never prints the key :: "s3cret" not in repr(load_config({"ANTHROPIC_API_KEY": "s3cret"})) :: `field(repr=False)`
=== helpers
def _err(env):
    try: load_config(env)
    except ValueError as e: return str(e)
    return ""
=== hint
`problems.append(...)` instead of `raise`, and `field(repr=False)` for the key.
=== solution
from dataclasses import dataclass, field

@dataclass(frozen=True)
class Config:
    model: str
    api_key: str = field(repr=False)
    max_tokens: int
    timeout: int

def load_config(env: dict) -> Config:
    problems, numbers = [], {}
    model, key = env.get("MODEL", "stand-in"), env.get("ANTHROPIC_API_KEY", "")
    if model != "stand-in" and not key:
        problems.append(f"ANTHROPIC_API_KEY is missing, and {model} needs it")
    for name, default in (("MAX_TOKENS", "1024"), ("TIMEOUT", "60")):
        text = env.get(name, default)
        if text.isdecimal() and int(text) > 0:
            numbers[name] = int(text)
        else:
            problems.append(f"{name} must be a whole number above 0, not {text!r}")
    if problems:
        raise ValueError("Settings are wrong: " + "; ".join(problems))
    return Config(model, key, numbers["MAX_TOKENS"], numbers["TIMEOUT"])
```

## What you have now

A program that either starts correctly, or says in one sentence what is missing. All settings are in one place, and the key does not reveal itself.

One of the settings is the model. Now you talk to it.
