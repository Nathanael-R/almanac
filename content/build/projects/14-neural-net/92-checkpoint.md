---
title: Save the network, even if the power fails
stage: The working program
file: checkpointing.py
gives: Hours of training survive a crash, and the model can move to another machine
prod: Large training runs save a [[checkpoint]] every few minutes, because with a thousand machines one of them always breaks. The atomic rename you write here is the standard trick for any file that must never be half written.
deep: neural-networks | reliability
---
A trained network is a list of numbers plus its shape. Saving it is one line, and that line has a hole: if the process dies while writing, the old file is gone and the new one is half a file.

So write to a **second** file and rename it at the end. A rename is all or nothing.

```build
=== task
`save_net` writes sizes, weights and `info` as JSON to `path + ".tmp"`, then moves it over `path` with `os.replace`. `load_net` returns `(net, info)`. It raises `ValueError` when the number of weights does not fit the sizes.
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
