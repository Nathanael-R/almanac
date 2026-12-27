---
title: Put it together
stage: A program that works
file: cli.py
gives: A help desk that you start from the command line
prod: AI engineers use the command line every day to start servers, training runs and evaluations. It also means a machine can run your program overnight without anyone clicking a button.
deep: python-and-services
---
Now all your files work together. `from replies import reply` fetches a function out of another file. This is how large programs are built: small files, each with one job.

What someone types after `python run.py` arrives as a list of texts. `python run.py ask "Where is the canteen?"` becomes `["ask", "Where is the canteen?"]`.

Things go wrong outside your program: a file is missing, someone made a typo. `try` and `except` catch such an error, so that people see a sentence and not twenty lines of Python.

```build
=== task
`answer_all(questions, faq, waiting)` answers each question and adds the unknown ones to `waiting`. `main(argv)` knows `demo` and `ask QUESTION`. It returns 0 when all went well and 2 when the command is unknown. That number is how other programs learn whether yours succeeded.
=== starter
from faqfile import read_faq
from handbook import TEXT
from hello import greeting
from openlist import OpenList
from replies import UNKNOWN, reply

USAGE = """python run.py demo              a short tour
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
        print(greeting("Ada"))
        questions = ["How do I reset my password?", "I am ill, what now?", "Can I bring my dog?", "can I bring my dog"]
        for question, said in zip(questions, answer_all(questions, faq, waiting)):
            print(f"\n> {question}\n{said}")
        print(f"\nStill open: {waiting.top(3)}")
        return 0
    if len(argv) == 2 and argv[0] == "ask":
        print(answer_all([argv[1]], faq, waiting)[0])
        return 0
    print(USAGE)
    return 2
=== lines
if said != UNKNOWN: :: `!=` means "is not the same". This writes down everything it **could** answer.
except ZeroDivisionError: :: Catch the error that can really happen here: the file is not there. Everything else should stay loud.
=== check
Answers in order :: answer_all(["reset password", "vacation ask"], FAQ, OpenList()) == ["Press \"Forgot password\" on the login page.", "Ask in the HR portal, two weeks ahead."]
Notes what is missing :: _missing(["dogs?", "dogs", "reset password"]) == [("dogs", 2)]
Uses the built-in answers when there is no file :: len(load("no-such-file.txt")) == 4
The demo runs :: main(["demo"]) == 0
Unknown command :: main(["dance"]) == 2
=== helpers
FAQ = read_faq(TEXT)
def _missing(qs): w = OpenList(); answer_all(qs, FAQ, w); return w.top(5)
=== hint
`if said == UNKNOWN: waiting.add(question)`, and `except FileNotFoundError:`.
=== solution
from faqfile import read_faq
from handbook import TEXT
from hello import greeting
from openlist import OpenList
from replies import UNKNOWN, reply

USAGE = """python run.py demo              a short tour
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
        print(greeting("Ada"))
        questions = ["How do I reset my password?", "I am ill, what now?", "Can I bring my dog?", "can I bring my dog"]
        for question, said in zip(questions, answer_all(questions, faq, waiting)):
            print(f"\n> {question}\n{said}")
        print(f"\nStill open: {waiting.top(3)}")
        return 0
    if len(argv) == 2 and argv[0] == "ask":
        print(answer_all([argv[1]], faq, waiting)[0])
        return 0
    print(USAGE)
    return 2
```

```work A colleague tries it
"It knows *How do I ask for vacation?* But when I type *I need time off*, it says it doesn't know. Is it broken?"
- "Yes, I'll add the word 'time off' to the list." >> You can, and next week someone writes "holiday" and then "PTO". The list never ends.
+ "No. It only compares words, and those two sentences share none." >> Exactly the limit of this program. To see that *time off* and *vacation* are close, it needs meaning instead of letters: an [[embedding]]. You build with those soon.
- "I'll lower the limit to 1 word." >> They share zero words, so no limit helps. And with 1, it answers nonsense.
```
