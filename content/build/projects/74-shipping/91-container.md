---
title: Pack it into a container
stage: Out to the users
file: container.py
gives: A Dockerfile you understand line by line, and a check for the usual mistakes
prod: A lot of container trouble starts in the Dockerfile: huge images that are slow to start, a `.env` file copied in by mistake, everything running as `root`. Use a multi-stage build, a pinned base image, a normal user and a `.dockerignore`.
deep: deployment
---
"But it works on my laptop!" "Then we will send your laptop to the customer." This is roughly what a [[container]] is. Your code, the right Python and all libraries are packed into one **image**. It runs the same everywhere.

The recipe for it is called a `Dockerfile`. This is the one for your service:

```python
from container import DOCKERFILE

print(DOCKERFILE)
```

```output
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --create-home app && chown app /app
USER app
EXPOSE 8080
CMD ["python", "run.py", "serve"]
```

Read it line by line:

- `FROM`: begin with a small system on which Python 3.13 is installed.
- `COPY requirements.txt` and `RUN pip install`: first the libraries.
- `COPY . .`: then your code.
- `USER app`: from here on as a normal user, not as the administrator `root`.
- `CMD`: this runs at the start.

## Why the libraries first?

Each line makes a **layer**. When building again, Docker uses the old layer, as long as nothing has changed in it **or in one before it**. Your code changes ten times a day, the libraries once a month. If the code came first, all the libraries would be installed again every time.

## Four more traps

- **`FROM python`** without a number, or with `:latest`, means "the newest". Today that works. In spring, there is a new one, and nothing does.
- **Keys** in `ENV` or `ARG` are in the image for ever. Whoever has the image can read them.
- **Root**: whoever breaks into the program is the administrator at once.
- **`CMD python run.py`** without brackets starts a shell first, and that one swallows the `SIGTERM`. Then all your work on the polite shutdown was for nothing.

Each of these can be recognised in the text. So write a check:

```python
for line in ["FROM python:3.13-slim", "FROM python", "ARG API_KEY"]:
    word, _, rest = line.partition(" ")
    print(word, "|", rest, "|", ":" in rest)
```

```output
FROM | python:3.13-slim | True
FROM | python | False
ARG | API_KEY | False
```

```predict
Q: Somebody writes `ENV API_KEY=abc` and in the next line removes it again. Is the key gone?
- Yes, the last line counts >> For the running program, yes. But the image consists of layers.
+ No, it is still in the layer before >> Every layer stays readable. A secret must never get in there in the first place.
- Yes, as long as the image is private >> For how long, and for whom?
```

```build
=== task
`dockerfile_problems` overlooks two cases:

1. `FROM python` without any version. Report `no fixed version` there too.
2. Keys in `ENV` **and** `ARG`, whatever they are called. The pattern `SECRET` searches for typical words in `rest`.
=== starter
import re

SECRET = re.compile(r"KEY|SECRET|TOKEN|PASSWORD", re.I)

DOCKERFILE = """FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --create-home app && chown app /app
USER app
EXPOSE 8080
CMD ["python", "run.py", "serve"]
"""

WORKFLOW = """name: check
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: {python-version: "3.13"}
      - run: pip install -r requirements.txt
      - run: python run.py check
      - run: docker build -t answers .
"""

def dockerfile_problems(text: str) -> list[str]:
    problems, user, copied = [], False, False
    for line in text.splitlines():
        word, _, rest = line.strip().partition(" ")
        if word == "FROM":
            if ":latest" in rest:
                problems.append("no fixed version")
        elif word == "USER":
            user = rest.strip() != "root"
        elif word == "ENV" and rest.startswith("PASSWORD"):
            problems.append("secret in the image")
        elif word == "COPY" and rest.startswith(". "):
            copied = True
        elif word == "RUN" and "pip install" in rest and copied:
            problems.append("code before libraries")
        elif word == "CMD" and not rest.startswith("["):
            problems.append("shell form")
    if not user:
        problems.append("runs as root")
    return problems
=== lines
elif word == "ENV" and rest.startswith("PASSWORD"): :: Images are copied to many places, and everybody who has one can read every layer. `ARG` leaves traces as well.
if ":latest" in rest: :: `FROM python` without anything also means "the latest". It builds today and breaks in April.
=== check
Ours is clean :: dockerfile_problems(DOCKERFILE) == []
The newest is not a version :: _has("FROM python\nUSER app", "no fixed version") and _has("FROM python:latest\nUSER app", "no fixed version")
Root :: _has("FROM python:3.13-slim", "runs as root")
Secrets :: _has("FROM a:1\nARG API_KEY\nUSER app", "secret in the image") and _has("FROM a:1\nENV DB_PASSWORD=x\nUSER app", "secret in the image")
Order of the layers :: _has("FROM a:1\nCOPY . .\nRUN pip install -r requirements.txt\nUSER app", "code before libraries")
Signals reach the program :: _has("FROM a:1\nUSER app\nCMD python run.py serve", "shell form")
=== helpers
def _has(text, problem): return problem in dockerfile_problems(text)
=== hint
Search for `SECRET` in `ENV` and `ARG`, and treat a `FROM` without `:` like `latest`.
=== solution
import re

SECRET = re.compile(r"KEY|SECRET|TOKEN|PASSWORD", re.I)

DOCKERFILE = """FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --create-home app && chown app /app
USER app
EXPOSE 8080
CMD ["python", "run.py", "serve"]
"""

WORKFLOW = """name: check
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: {python-version: "3.13"}
      - run: pip install -r requirements.txt
      - run: python run.py check
      - run: docker build -t answers .
"""

def dockerfile_problems(text: str) -> list[str]:
    problems, user, copied = [], False, False
    for line in text.splitlines():
        word, _, rest = line.strip().partition(" ")
        if word == "FROM":
            if ":" not in rest or ":latest" in rest:
                problems.append("no fixed version")
        elif word == "USER":
            user = rest.strip() != "root"
        elif word in ("ENV", "ARG") and SECRET.search(rest):
            problems.append("secret in the image")
        elif word == "COPY" and rest.startswith(". "):
            copied = True
        elif word == "RUN" and "pip install" in rest and copied:
            problems.append("code before libraries")
        elif word == "CMD" and not rest.startswith("["):
            problems.append("shell form")
    if not user:
        problems.append("runs as root")
    return problems
```

## What you have now

A recipe that you understand line by line, and a check that finds the usual mistakes. You will read many such files in your working life.

In the package there should be a program. Now it becomes a service.
