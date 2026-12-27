---
title: Settings that fail early
stage: Fit for a server
file: appconfig.py
gives: One place for all settings, checked before the first request
prod: If you don't check your settings at startup, you find out about a missing key when the first real request comes in, probably at 3 a.m. Keep keys out of the logs too. Once one has been logged, you have to replace it everywhere.
deep: python-and-services | security#Secrets and system prompts
---
The same program runs on your laptop, on a test server and in production. The code is the same, the **settings** differ. They come from outside, as **environment variables**: texts that the system hands to a program at the start.

Three rules save you later:

- Check everything at the start, and stop if something is wrong. That is [[fail-fast]].
- Name **all** problems at once. Otherwise somebody restarts five times to find five mistakes.
- A [[secret]] never appears in a print or a log.

```build
=== task
`load_config(env)` returns a `Config`. `MODEL` defaults to `stand-in`. Any other model needs `ANTHROPIC_API_KEY`. `MAX_TOKENS` (default 1024) and `TIMEOUT` (default 60) must be whole numbers above 0. Collect all problems, then raise one `ValueError`. Printing the config must not show the key.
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
