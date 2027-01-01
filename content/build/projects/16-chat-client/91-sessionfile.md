---
title: Save the conversation to a file
stage: The working program
file: sessionfile.py
gives: Close the program, open it tomorrow, and continue
prod: Claude Code, Codex and many logging tools save sessions like this, with one JSON object per line and new lines added at the end. If the program crashes, you lose the last line at most.
deep: memory | model-apis
---
The history lives in a variable. When the program ends, it is gone. So it needs a file, and the way you write it decides what happens in a crash.

## One message per line

You could write the whole conversation as one JSON list. Then every new message means writing everything again. It is better to give each message its own line, in a format called **JSON Lines**. A new message is simply added at the end, and the lines before it are never touched:

```python
import json

with open("chat.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps({"role": "user", "content": "hi\nthere"}) + "\n")
with open("chat.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps({"role": "assistant", "content": "hello"}) + "\n")

with open("chat.jsonl", encoding="utf-8") as f:
    print(f.read())
```

```output
{"role": "user", "content": "hi\nthere"}
{"role": "assistant", "content": "hello"}
```

The second argument of `open` is the **mode**. `"a"` means *append*, so it adds at the end. `"w"` means *write* and empties the file first.

A line break inside a message is no problem. JSON writes it as `\n`, so each message stays on one line.

## Two kinds of damage

If the program dies while writing, the **last** line may be incomplete. That can happen, and it should not cost the whole conversation. So you ignore that line and write the good ones back. Otherwise the next message would be attached to the broken half.

A broken line in the **middle** cannot come from a crash like that. Something else has damaged the file. If you skipped it silently, the conversation would have a hole that nobody knows about. So here you report an error.

```predict
Q: Why does `load` treat a missing file as an empty conversation and not as an error?
- To hide the mistake >> There is no mistake to hide.
+ The very first start is normal, and there is no file yet >> An expected situation needs a sensible answer, not an error message.
- Because `open` creates it >> Not for reading. `open` raises `FileNotFoundError`, and `load` catches it.
```

```build
=== task
Two lines are wrong. Read `load` as a whole first.

1. `add` should append to the file instead of replacing it.
2. In `load`, only a broken **last** line may be ignored. `i` is the number of the current line, and counting starts at 0. In all other cases the `ValueError` below has to be raised.
=== starter
import json

class Session:
    def __init__(self, path: str):
        self.path = path

    def add(self, *messages: dict) -> None:
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in messages))

    def load(self) -> list[dict]:
        try:
            with open(self.path, encoding="utf-8") as f:
                lines = f.read().splitlines()
        except FileNotFoundError:
            return []
        out = []
        for i, line in enumerate(lines):
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                if True:
                    self._rewrite(out)
                    return out
                raise ValueError(f"Line {i + 1} of {self.path} is damaged") from None
        return out

    def _rewrite(self, messages: list[dict]) -> None:
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in messages))
=== lines
with open(self.path, "w", encoding="utf-8") as f: :: `w` empties the file first. Every message erases the conversation.
if True: :: Skips damage anywhere, and a conversation with a hole confuses the model. Only the last line may be broken.
=== check
Comes back in order :: _two() == ["hi", "hello"]
A missing file is a new chat :: Session("no-such-file.jsonl").load() == []
A line break in a message is fine :: _in(lambda s: (s.add({"role": "user", "content": "a\nb"}), s.load()[0]["content"])[1]) == "a\nb"
A half-written last line is ignored :: _torn("end") == ["hi", "hello"]
You can go on after that :: _in(_after) == ["hi", "hello", "again"]
Damage in the middle is reported :: _torn("middle") == "ValueError"
=== helpers
import os, tempfile
def _in(fn):
    with tempfile.TemporaryDirectory() as d: return fn(Session(os.path.join(d, "s.jsonl")))
def _fill(s): s.add({"role": "user", "content": "hi"}); s.add({"role": "assistant", "content": "hello"})
def _words(s): return [m["content"] for m in s.load()]
def _two(): return _in(lambda s: (_fill(s), _words(s))[1])
def _after(s):
    _fill(s)
    with open(s.path, "a") as f: f.write('{"role": "us')
    s.load(); s.add({"role": "user", "content": "again"}); return _words(s)
def _torn(where):
    def go(s):
        _fill(s)
        with open(s.path) as f: t = f.read()
        with open(s.path, "w") as f: f.write(t + '{"role": "us' if where == "end" else '{"role\n' + t)
        try: return _words(s)
        except ValueError as e: return "ValueError"
    return _in(go)
=== hint
When `load` finds a broken last line, write the good lines back. Otherwise the next message is glued to the broken half.
=== solution
import json

class Session:
    def __init__(self, path: str):
        self.path = path

    def add(self, *messages: dict) -> None:
        with open(self.path, "a", encoding="utf-8") as f:
            f.write("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in messages))

    def load(self) -> list[dict]:
        try:
            with open(self.path, encoding="utf-8") as f:
                lines = f.read().splitlines()
        except FileNotFoundError:
            return []
        out = []
        for i, line in enumerate(lines):
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                if i == len(lines) - 1:
                    self._rewrite(out)
                    return out
                raise ValueError(f"Line {i + 1} of {self.path} is damaged") from None
        return out

    def _rewrite(self, messages: list[dict]) -> None:
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in messages))
```

## What you have now

A conversation that survives a restart, and even a crash. Coding assistants such as Claude Code keep their sessions in files like this one, one JSON object per line.

Now you have four separate parts and a file. The next lesson connects them, and the order in which they work together turns out to matter.
