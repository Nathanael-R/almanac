---
title: Save the network safely
stage: The working program
file: checkpointing.py
gives: A trained network that survives a crash and can move to another machine
prod: Big training runs save a [[checkpoint]] every few minutes, because with a thousand machines something is always breaking. Writing to a temporary file and renaming it is the usual way to avoid ending up with half a file.
deep: neural-networks | reliability
---
When your program ends, the trained weights are gone. You need to save them in a file. A trained network is just a list of numbers and its shape, so this seems easy.

## What belongs in the file

- **sizes**, for example `[2, 4, 1]`, to build the same network again,
- **weights**, all adjustable numbers in order,
- **info**, any notes, such as the epoch they come from.

A saved state of a model is called a [[checkpoint]].

## The dangerous moment

`open(path, "w")` empties the file immediately, before a single new number is written. If the power fails now, the old version is gone and the new one is incomplete. You have nothing.

The solution is an old trick. Write to a **second** file, and give it the right name only when it is complete. Renaming is done by the operating system in a single step: either it happened, or it did not.

```python
import os

with open("notes.txt", "w") as f:
    f.write("old")
with open("notes.txt.tmp", "w") as f:
    f.write("new and complete")
os.replace("notes.txt.tmp", "notes.txt")

with open("notes.txt") as f:
    print(f.read())
print(os.path.exists("notes.txt.tmp"))
```

```output
new and complete
False
```

At every moment there was one complete `notes.txt`. An operation that happens entirely or not at all is called **atomic**.

## Check when loading

`load_net` builds a network of the saved size and replaces its random weights with the saved ones, pair by pair with `zip`. But `zip` stops at the shorter list without complaining:

```python
print(list(zip(["w1", "w2", "w3"], [0.5, 0.7])))
```

```output
[('w1', 0.5), ('w2', 0.7)]
```

If the file has too few numbers, some weights would stay random and nobody would notice. So compare the lengths first.

```predict
Q: The program crashes while it writes `net.json.tmp`. What is in `net.json`?
- Half of the new version >> Nobody has written to that file.
+ The complete old version >> It is replaced only after the new file is finished. You lose the latest progress, but not everything.
- Nothing >> That is what happens if you write directly to `net.json`.
```

```build
=== task
1. In `save_net`, write to `path + ".tmp"` instead of `path`.
2. After the file is closed, move it into place with `os.replace`. Watch the indentation: it must come after the `with` block.
3. In `load_net`, raise the `ValueError` if the number of weights in the network and in the file differ.
=== starter
import json, os, random
from network import Net

def save_net(net, sizes: list[int], path: str, info: dict | None = None) -> None:
    with open(path, "w") as f:
        json.dump({"sizes": sizes, "weights": [w.value for w in net.weights()], "info": info or {}}, f)
    pass

def load_net(path: str):
    with open(path) as f:
        data = json.load(f)
    net = Net(data["sizes"], random.Random(0))
    weights = net.weights()
    if False:
        raise ValueError(f"The file has {len(data['weights'])} weights, this network needs {len(weights)}")
    for w, v in zip(weights, data["weights"]):
        w.value = v
    return net, data["info"]
=== lines
with open(path, "w") as f: :: Destroys the good file first. A crash one moment later leaves you with nothing.
pass :: The second file has to take the place of the first, in one move.
if False: :: `zip` would silently stop at the shorter list, and part of the network stays random.
=== check
Saved and loaded, same answers :: _round() is True
The notes come along :: _info() == {"epoch": 3}
A crash leaves the old file whole :: _crash() == {"epoch": 1}
Nothing left lying around :: _tidy() == ["n.json"]
A file that does not fit is refused :: _misfit() == "ValueError"
=== helpers
import random, tempfile
def _n(): return Net([2, 3, 1], random.Random(1))
def _in(fn):
    with tempfile.TemporaryDirectory() as d: return fn(os.path.join(d, "n.json"))
def _round(): return _in(lambda p: (save_net(_n(), [2, 3, 1], p), abs(load_net(p)[0]([.3, .4]).value - _n()([.3, .4]).value) < 1e-12)[1])
def _info(): return _in(lambda p: (save_net(_n(), [2, 3, 1], p, {"epoch": 3}), load_net(p)[1])[1])
def _crash():
    def go(p):
        save_net(_n(), [2, 3, 1], p, {"epoch": 1}); real = json.dump
        def boom(*a, **k): a[1].write('{"si'); raise KeyboardInterrupt
        json.dump = boom
        try: save_net(_n(), [2, 3, 1], p, {"epoch": 2})
        except KeyboardInterrupt: pass
        finally: json.dump = real
        try: return load_net(p)[1]
        except ValueError: return "broken file"
    return _in(go)
def _tidy(): return _in(lambda p: (save_net(_n(), [2, 3, 1], p), os.listdir(os.path.dirname(p)))[1])
def _misfit():
    def go(p):
        save_net(_n(), [2, 9, 1], p)
        try: load_net(p)
        except ValueError as e: return type(e).__name__
    return _in(go)
=== hint
Build the network with `Net(sizes, random.Random(0))` and then overwrite every weight.
=== solution
import json, os, random
from network import Net

def save_net(net, sizes: list[int], path: str, info: dict | None = None) -> None:
    with open(path + ".tmp", "w") as f:
        json.dump({"sizes": sizes, "weights": [w.value for w in net.weights()], "info": info or {}}, f)
    os.replace(path + ".tmp", path)

def load_net(path: str):
    with open(path) as f:
        data = json.load(f)
    net = Net(data["sizes"], random.Random(0))
    weights = net.weights()
    if len(weights) != len(data["weights"]):
        raise ValueError(f"The file has {len(data['weights'])} weights, this network needs {len(weights)}")
    for w, v in zip(weights, data["weights"]):
        w.value = v
    return net, data["info"]
```

## What you have now

A way of saving that never leaves you with half a file. Use it whenever a program replaces something valuable. Large training runs save a checkpoint every few minutes, because with thousands of machines something is always breaking.

One step is left: from a file with your data to a prediction.
