---
title: Conversations that survive closing the window
stage: The working program
file: sessionfile.py
gives: Close the program, open it tomorrow, and go on where you stopped
prod: Claude Code, Codex and many logging tools save sessions like this, with one JSON object per line and new lines added at the end. If the program crashes, you lose the last line at most.
deep: memory | model-apis
---
The model remembers nothing. You have the history, so you must keep it. A file with **one message per line** is enough, and adding a line never touches the lines before it.

If the program dies while writing, the last line may be half a line. That must not cost the whole conversation.

```build
=== task
`add` writes one message per line, and it can add several in one go. `load` returns all whole messages. It ignores a broken **last** line, but raises `ValueError` for a broken line in the middle: that is real damage. A missing file is an empty conversation.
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
