---
title: Pack it into a container
stage: Out to the users
file: container.py
gives: A Dockerfile you understand line by line, and a check for the usual mistakes
prod: Most container incidents (multi-gigabyte images that slow autoscaling, baked-in `.env` secrets, or running as `root`) show up right in the Dockerfile. Production teams use multi-stage builds, pinned base digests, non-root users, and `.dockerignore` so cold starts stay fast and blast radius stays small.
deep: deployment
---
"But it works on my laptop!" "Then we'll ship your laptop." That is a [[container]]: your code, the right Python and all libraries, packed into one **image**. It runs the same everywhere.

A `Dockerfile` is the recipe. Each line makes a **layer**, and unchanged layers are reused. That is why the libraries come before the code: your code changes all day, the libraries once a month.

Read `DOCKERFILE` in the solution. You will write files like it for the rest of your career.

```build
=== task
`dockerfile_problems(text)` returns a list with a short text for each of these: `no fixed version` (FROM without a tag, or `latest`), `runs as root` (no USER line), `secret in the image` (ENV or ARG with KEY, SECRET, TOKEN or PASSWORD), `code before libraries` (`COPY .` before `pip install`), `shell form` (CMD not as a list, so SIGTERM never reaches Python).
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
