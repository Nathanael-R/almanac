---
title: Check all settings at the start
stage: Take in a document
file: config.py
node: store
gives: A missing key stops the start, not the customer
prod: Read your settings from environment variables, keep secrets in a vault, and check all of them when the app starts. It's much nicer to have a deploy fail than to find out about a missing key at 3 a.m. from a customer.
deep: deployment#Infrastructure | privacy-and-governance#Follow the data
repo: storage.py
probe: raise ImportError :: `storage.py` raises `ImportError` for a missing bucket name. The reader will go looking for a missing package.
---
Your program needs settings: the address of the database, the name of the file store, a key for the embedding service. They are different on your laptop and on the server, and keys do not belong in the code. So they come from outside, as **environment variables**.

What if one of them is missing on the server? Without a check, the program starts and looks healthy. Hours later the first customer uploads a file, and only then does it fail, far away from the real cause.

It is much better if it does not start at all. This is called [[fail-fast]]: a mistake should show itself as early as possible, while the person who made it is still watching.

## Collect everything, then complain once

If you stop at the first missing setting, somebody adds it, starts again, sees the next one, adds it, and so on. Collect all of them, and report them together. Empty values count as missing too, since a half-filled settings file is a very common mistake:

```python
env = {"DATABASE_URL": "postgres://...", "AWS_REGION": ""}
needed = ["DATABASE_URL", "AWS_REGION", "OPENAI_API_KEY"]
print([name for name in needed if name not in env])
print([name for name in needed if not env.get(name)])
```

```output
['OPENAI_API_KEY']
['AWS_REGION', 'OPENAI_API_KEY']
```

The first line overlooks the empty value. The second one finds it, because an empty text counts as false.

## Secrets do not belong in the log

At the start, programs like to print their settings. That is useful, but logs are copied, searched and kept for months. A [[secret]] in a log must be treated as stolen. So for keys and addresses with passwords, print only that they are set:

```python
settings = {"OPENAI_API_KEY": "sk-123", "AWS_REGION": "eu-west-1"}
print(", ".join(f"{k}=set" if "KEY" in k else f"{k}={v}" for k, v in settings.items()))
```

```output
OPENAI_API_KEY=set, AWS_REGION=eu-west-1
```

```predict
Q: `AWS_REGION` is missing on the server, and nothing checks it. When do you find out?
- When the server starts >> Only if somebody looks at the value at that moment, and nobody does.
+ When the first customer uploads a file >> The setting is needed only then. The error appears far away from its cause.
- Never, there is a default value >> Sometimes there is one, and then the files end up in the wrong country without a word. That is worse.
```

```build
=== task
1. `load_settings(env)` should collect **all** missing or empty names from `REQUIRED`, and raise one `RuntimeError` that lists them.
2. `describe(settings)` should show `set` instead of the value if the name contains `KEY` or `URL`.
=== starter
REQUIRED = ["DATABASE_URL", "AWS_BUCKET_NAME", "AWS_REGION", "OPENAI_API_KEY"]

def load_settings(env: dict) -> dict:
    for name in REQUIRED:
        if name not in env:
            raise ImportError(name)
    return {name: env[name] for name in REQUIRED}

def describe(settings: dict) -> str:
    """For the log at start-up."""
    return ", ".join(f"{k}={v}" for k, v in settings.items())
=== lines
REQUIRED :: **Environment variables** keep what differs between your laptop and the server out of the code. The same build then runs in both places. That idea is often called *twelve-factor*.
raise ImportError :: Python means "a module could not be loaded" by this. An exception's type is a message to the next person at 3 a.m. `RuntimeError` with a clear sentence saves them ten minutes.
if name not in env :: An empty value is just as bad as a missing one, and more common. A half-filled `.env` file does it.
def describe :: Logs are copied to other systems, searched by many people and kept for months. A [[secret]] in a log is a leaked secret: you must replace it, not just delete the line.
=== check
Works when all are set :: load_settings({n: "x" for n in REQUIRED})["AWS_REGION"] == "x"
Names every missing one at once :: all(n in _error({"DATABASE_URL": "x", "AWS_BUCKET_NAME": "b"}) for n in ("AWS_REGION", "OPENAI_API_KEY")) :: Collect them in a list first, then raise once.
Empty counts as missing :: "AWS_REGION" in _error({**{n: "x" for n in REQUIRED}, "AWS_REGION": ""}) :: `if not env.get(name)` catches both cases.
Uses RuntimeError :: _error({}).startswith("RuntimeError")
Hides the secrets :: "sk-123" not in describe({"OPENAI_API_KEY": "sk-123", "AWS_REGION": "eu"}) and "eu" in describe({"OPENAI_API_KEY": "sk-123", "AWS_REGION": "eu"}) :: Show a value only if its name does not contain KEY or URL. A database URL has a password in it.
=== helpers
def _error(env):
    try:
        load_settings(env); return ""
    except Exception as e:
        return f"{type(e).__name__}: {e}"
=== hint
`missing = [n for n in REQUIRED if not env.get(n)]`. In `describe`, print `set` for names containing `KEY` or `URL`.
=== solution
REQUIRED = ["DATABASE_URL", "AWS_BUCKET_NAME", "AWS_REGION", "OPENAI_API_KEY"]

def load_settings(env: dict) -> dict:
    missing = [name for name in REQUIRED if not env.get(name)]
    if missing:
        raise RuntimeError(f"Missing settings: {', '.join(missing)}. Add them to .env")
    return {name: env[name] for name in REQUIRED}

def describe(settings: dict) -> str:
    """For the log at start-up."""
    return ", ".join(f"{k}=set" if "KEY" in k or "URL" in k else f"{k}={v}" for k, v in settings.items())
```

## What you have now

A program that either starts correctly, or says in one sentence what is missing. The first stage is complete: files come in safely.

But a whole handbook is not a good search result. In the next stage you cut it into pieces.

```play Start the server
check db = on :: DATABASE_URL
check bucket = on :: AWS_BUCKET_NAME
check region = off :: AWS_REGION
check key = off :: OPENAI_API_KEY
===
from config import load_settings, describe
import view
env = {n: v for n, v, on in (("DATABASE_URL", "postgresql://ct:pw@db/ct", db), ("AWS_BUCKET_NAME", "ct-docs", bucket), ("AWS_REGION", "eu-north-1", region), ("OPENAI_API_KEY", "sk-live-9f3a", key)) if on}
try:
    view.message("server", "Started. " + describe(load_settings(env)), "good")
except Exception as e:
    view.message("server", f"{type(e).__name__}: {e}", "bad")
```

```work Dele, platform
"Your pod is in a crash loop: missing settings. Did you add the [[secret]] to the manager?"
- "Can you remove the check so it starts?" >> Then it starts and fails for customers instead. The crash is doing its job.
+ "No, my mistake. The message lists both names, adding them now." >> A crash loop with a good message is a two-minute fix.
- "I'll put the key in the Dockerfile." >> Anyone who can pull the image can then read the key.
```
