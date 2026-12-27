---
title: Fail before the first request
stage: Take in a document
file: config.py
node: store
gives: A missing key stops the start, not the customer
prod: Following the twelve-factor rule, pull configuration from environment variables and secrets from a vault, and validate all of them at boot. If a missing key only blows up on the first customer request, you debug it at 3 a.m. instead of catching it cleanly at deploy.
deep: deployment#Infrastructure | privacy-and-governance#Follow the data
repo: storage.py
probe: raise ImportError :: `storage.py` raises `ImportError` for a missing bucket name. The reader will go looking for a missing package.
---
Right now, your repo checks configuration in pieces. `database.py` refuses to boot without `DATABASE_URL` (a good example of [[fail-fast]]), while `storage.py` waits until after creating an S3 client and then raises `ImportError`, sending an on-call engineer hunting for a missing Python package instead of a missing bucket name.

Centralizing startup settings fixes both problems at once. When you validate every required variable in one place before the app accepts traffic, a deploy with a half-filled `.env` file fails immediately with a single `RuntimeError` listing *all* missing or blank keys, so you fix them in one go rather than one restart at a time, while keeping API keys and database passwords masked out of startup logs.

```predict
Q: `AWS_REGION` is missing on the server and nothing checks it. When do you find out?
- When the server starts >> Only if somebody looks at the value at that moment. Nobody does.
+ When the first customer uploads a file >> The setting is read at start and used much later. The error appears far from its cause.
- Never, there is a default >> Sometimes there is, and then files land in the wrong country without a word. That is worse.
```

```build
=== task
Collect every setting in one place. `load_settings` returns the values, or raises **one** `RuntimeError` that names **all** missing ones.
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
