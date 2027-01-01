---
title: Put it together: a program you can run
stage: A program that works
file: cli.py
gives: A help desk that you start from the command line
prod: AI engineers use the command line every day to start servers, training runs and evaluations. It also means a machine can run your program overnight without anyone clicking a button.
deep: python-and-services
---
You have written eleven small files, and each one does a single job. This lesson connects them into a program that you start from a **command line**, the window where you type commands instead of clicking.

## What the user types

`python run.py ask "Where is the canteen?"` starts your program. The words after `run.py` arrive as a list of strings, traditionally called `argv`:

```python
argv = ["ask", "Where is the canteen?"]
print(len(argv) == 2 and argv[0] == "ask")
print(argv[1])
```

```output
True
Where is the canteen?
```

So your program looks at the first word to see which **command** is wanted. If it does not recognise it, it shows how it can be used.

`main` also returns a number. By agreement, **0** means "all went well" and anything else means "something was wrong". People rarely look at it, but other programs do.

## When something outside goes wrong

Your code can be perfect and the program can still fail, because a file is missing or a disk is full. `try` runs some lines, and `except` says what to do if a certain error happens in them:

```python
def read(path):
    try:
        with open(path, encoding="utf-8") as file:
            return file.read()
    except FileNotFoundError:
        return "(no such file, using the built-in text)"

print(read("does-not-exist.txt"))
```

```output
(no such file, using the built-in text)
```

`with open(...) as file` opens a file and closes it again afterwards, even if something goes wrong in between.

Name the error you expect. An `except` that catches everything would also hide your own mistakes.

## How the pieces fit

Before you change anything, find these four functions in the editor:

| Function | What it does | Uses |
|---|---|---|
| `load` | Reads `faq.txt`, or the built-in answers if there is no such file | `read_faq` |
| `answer_all` | Answers each question and writes down the unknown ones | `reply`, `OpenList` |
| `main` | Looks at the command and starts the right thing | everything |
| `USAGE` | Not a function, but the help text for a wrong command | |

```predict
Q: A user has no `faq.txt`. The code says `except ZeroDivisionError:`. What do they see?
- The built-in answers >> Only if the `except` names the error that really happens.
+ A long error message ending in `FileNotFoundError` >> The error does not match the one being caught, so it goes straight through and stops the program.
- Nothing >> Python never swallows an error unless you ask it to.
```

```build
=== task
The program is written, but two lines are wrong:

1. `load(path)` should use the built-in answers in `TEXT` when the file does not exist.
2. `answer_all(questions, faq, waiting)` should add the questions it could **not** answer to `waiting`.

Then read `main` and check that you can explain each command: `demo`, `list`, `ask QUESTION`, and what happens for anything else.
=== starter
from entries import question_texts
from faqfile import read_faq
from handbook import TEXT
from hello import greeting
from menu import menu
from names import title_line
from openlist import OpenList
from replies import UNKNOWN, reply

USAGE = """python run.py demo              a short tour
python run.py list              the questions it knows
python run.py ask QUESTION      one question
Put your own answers in faq.txt, as lines that begin with Q: and A:"""

def load(path: str) -> list[dict]:
    try:
        with open(path, encoding="utf-8") as file:
            return read_faq(file.read())
    except ZeroDivisionError:
        return read_faq(TEXT)

def answer_all(questions: list[str], faq: list[dict], waiting: OpenList) -> list[str]:
    answers = []
    for question in questions:
        said = reply(question, faq)
        if said != UNKNOWN:
            waiting.add(question)
        answers.append(said)
    return answers

def main(argv: list[str]) -> int:
    faq = load("faq.txt")
    waiting = OpenList()
    if argv == ["demo"]:
        print(title_line("HR", "Oslo"))
        print(greeting("Ada"))
        questions = ["How do I reset my password?", "I am ill, what now?", "Can I bring my dog?", "can I bring my dog"]
        for question, said in zip(questions, answer_all(questions, faq, waiting)):
            print(f"\n> {question}\n{said}")
        print(f"\nStill open: {waiting.top(3)}")
        return 0
    if argv == ["list"]:
        for line in menu(question_texts(faq)):
            print(line)
        return 0
    if len(argv) == 2 and argv[0] == "ask":
        print(answer_all([argv[1]], faq, waiting)[0])
        return 0
    print(USAGE)
    return 2
=== lines
if said != UNKNOWN: :: `!=` means "is not the same". This writes down every question it **could** answer.
except ZeroDivisionError: :: Dividing by zero cannot happen here. Name the error for a missing file.
=== check
Answers in order :: answer_all(["reset password", "vacation ask"], FAQ, OpenList()) == ["Press \"Forgot password\" on the login page.", "Ask in the HR portal, two weeks ahead."]
Notes what is missing :: _missing(["dogs?", "dogs", "reset password"]) == [("dogs", 2)]
Uses the built-in answers when there is no file :: len(load("no-such-file.txt")) == 4
The demo runs :: main(["demo"]) == 0
Lists what it knows :: main(["list"]) == 0
Unknown command :: main(["dance"]) == 2
=== helpers
FAQ = read_faq(TEXT)
def _missing(qs): w = OpenList(); answer_all(qs, FAQ, w); return w.top(5)
=== hint
`if said == UNKNOWN: waiting.add(question)`, and `except FileNotFoundError:`.
=== solution
from entries import question_texts
from faqfile import read_faq
from handbook import TEXT
from hello import greeting
from menu import menu
from names import title_line
from openlist import OpenList
from replies import UNKNOWN, reply

USAGE = """python run.py demo              a short tour
python run.py list              the questions it knows
python run.py ask QUESTION      one question
Put your own answers in faq.txt, as lines that begin with Q: and A:"""

def load(path: str) -> list[dict]:
    try:
        with open(path, encoding="utf-8") as file:
            return read_faq(file.read())
    except FileNotFoundError:
        return read_faq(TEXT)

def answer_all(questions: list[str], faq: list[dict], waiting: OpenList) -> list[str]:
    answers = []
    for question in questions:
        said = reply(question, faq)
        if said == UNKNOWN:
            waiting.add(question)
        answers.append(said)
    return answers

def main(argv: list[str]) -> int:
    faq = load("faq.txt")
    waiting = OpenList()
    if argv == ["demo"]:
        print(title_line("HR", "Oslo"))
        print(greeting("Ada"))
        questions = ["How do I reset my password?", "I am ill, what now?", "Can I bring my dog?", "can I bring my dog"]
        for question, said in zip(questions, answer_all(questions, faq, waiting)):
            print(f"\n> {question}\n{said}")
        print(f"\nStill open: {waiting.top(3)}")
        return 0
    if argv == ["list"]:
        for line in menu(question_texts(faq)):
            print(line)
        return 0
    if len(argv) == 2 and argv[0] == "ask":
        print(answer_all([argv[1]], faq, waiting)[0])
        return 0
    print(USAGE)
    return 2
```

## What you have built

A complete program: it reads its knowledge from a file, understands different wordings, knows when to stay quiet, and collects what it is missing. Along the way you learned most of the Python this course uses. When a later project needs something new, its lesson explains it first.

Now for the limit you noticed in lesson 5. Read what a colleague reports below, and think about what you would answer. The next project, a tokenizer, is the first step towards the solution: it shows how a language model reads text in the first place.

```work A colleague tries it
"It knows *How do I ask for vacation?* But when I type *I need time off*, it says it doesn't know. Is it broken?"
- "Yes, I'll add the word 'time off' to the list." >> You can, and next week someone writes "holiday" and then "PTO". The list never ends.
+ "No. It only compares words, and those two sentences share none." >> Exactly the limit of this program. To see that *time off* and *vacation* are close, it needs meaning instead of letters: an [[embedding]]. You build with those soon.
- "I'll lower the limit to 1 word." >> They share zero words, so no limit helps. And with 1, it answers nonsense.
```
