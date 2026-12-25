"""Runs a piece of code and writes down what every line did, so the page can replay it."""
import ast, json, sys, types

def _short(v, n=44):
    try: t = repr(v)
    except Exception: t = f"<{type(v).__name__}>"
    return t if len(t) <= n else t[: n - 1] + "…"

def _snap(v):
    kind = type(v).__name__
    if v is None or isinstance(v, (str, int, float, bool, complex)): return {"k": "v", "y": kind, "t": _short(v, 160)}
    if isinstance(v, dict): return {"k": "dict", "y": kind, "n": len(v), "i": [[_short(a, 26), _short(b)] for a, b in list(v.items())[:12]]}
    if isinstance(v, (list, tuple, set, frozenset, bytes, bytearray)) or kind == "deque":
        return {"k": "list", "y": kind, "n": len(v), "i": [_short(x, 30) for x in list(v)[:18]]}
    inside = getattr(v, "__dict__", None)
    if isinstance(inside, dict) and inside and not callable(v): return {"k": "dict", "y": kind, "n": len(inside), "i": [[a, _short(b)] for a, b in list(inside.items())[:12]]}
    return {"k": "v", "y": kind, "t": _short(v, 90)}

def _plain(v): return not isinstance(v, (types.FunctionType, types.ModuleType, type, types.BuiltinFunctionType))

def _one(space, path, expr, limit):
    steps, stack = [], []
    def note(frame, kind, extra=None):
        seen = [[k, _snap(v)] for k, v in frame.f_locals.items() if not k.startswith("__") and _plain(v)]
        steps.append({"l": frame.f_lineno, "f": frame.f_code.co_name, "d": len(stack), "e": kind, "v": seen[:12], "r": extra})
        if len(steps) >= limit: sys.settrace(None)
    def inner(frame, event, arg):
        if len(steps) >= limit: return None
        if event == "line": note(frame, "line")
        elif event == "exception": note(frame, "error", f"{arg[0].__name__}: {arg[1]}")
        elif event == "return":
            note(frame, "back", _snap(arg))
            if stack: stack.pop()
        return inner
    def outer(frame, event, arg):
        if event != "call" or frame.f_code.co_filename != path or frame.f_code.co_name.startswith("<") or len(steps) >= limit: return None
        stack.append(frame.f_code.co_name)
        return inner
    before, result = sys.gettrace(), None
    sys.settrace(outer)
    try: result = {"ok": True, "v": _snap(eval(expr, space))}
    except Exception as e: result = {"ok": False, "v": {"k": "v", "y": "error", "t": f"{type(e).__name__}: {e}"}}
    finally: sys.settrace(before)
    return steps, result

def watch(file, source, helpers, exprs, which=None, limit=400):
    path, name = f"/project/{file}", file[:-3]
    code = compile(source, path, "exec")
    helper_code = compile(helpers, "<helpers>", "exec") if helpers else None
    def fresh():
        module = types.ModuleType(name); module.__file__ = path; sys.modules[name] = module
        space = module.__dict__
        exec(code, space)
        if helper_code: exec(helper_code, space)
        return space
    if not exprs:
        fresh()
        return {"which": None, "steps": [], "result": {"ok": True, "v": _snap(None)}, "full": False}
    best = None
    for i in ([which] if which is not None else range(len(exprs))):
        steps, result = _one(fresh(), path, exprs[i], limit)
        cand = {"which": i, "steps": steps, "result": result, "full": len(steps) >= limit}
        if best is None or len(steps) > len(best["steps"]): best = cand
        if len(steps) >= 3: break
    return best

# ---------- plain words ----------
WORDS = {
 "assign": ("=", "Stores a value in a variable so you can reuse it later. Python evaluates the right-hand side first.", "total = 2 + 3\ntotal  # 5"),
 "unpack": ("Multiple assignment", "Unpacks values from a tuple or list into multiple variables at once, left to right.", "first, second = (10, 20)\nsecond  # 20"),
 "aug": ("+= and friends", "Updates a variable in place — shorthand for reading its current value, changing it, and saving it back.", "n = 5\nn += 2\nn  # 7"),
 "def": ("def", "Defines a reusable function. The indented body only runs when you call the function by name.", "def double(x):\n    return x * 2\n\ndouble(4)  # 8"),
 "hints": ("Type hints", "Annotations like `text: str` and `-> int` document expected input and return types for readers and editors. Python does not enforce them at runtime.", "def size(text: str) -> int:\n    return len(text)"),
 "default": ("Default parameter", "Provides a fallback value whenever the caller omits that argument.", "def greet(name=\"you\"):\n    return \"Hi \" + name\n\ngreet()  # 'Hi you'"),
 "star": ("*args and **kwargs", "Collects extra arguments — `*` into a tuple, `**` into a dictionary — or unpacks them when calling a function.", "def add(*numbers):\n    return sum(numbers)\n\nadd(1, 2, 3)  # 6"),
 "return": ("return", "Exits the function immediately and sends this value back to the caller.", "def one():\n    return 1\n    print(\"never reached\")"),
 "for": ("for", "Takes the items one at a time and runs the indented lines for each.", "for word in [\"a\", \"b\"]:\n    print(word)"),
 "while": ("while", "Repeats the indented lines as long as the condition is true. Something inside must change, or it never ends.", "n = 3\nwhile n > 0:\n    n -= 1"),
 "if": ("if", "Runs the indented lines only when the condition is true. `elif` tries another condition, `else` catches the rest.", "if 3 > 2:\n    print(\"yes\")"),
 "ternary": ("A if test else B", "Picks one of two values in a single line.", "\"many\" if 5 > 1 else \"one\"  # 'many'"),
 "listcomp": ("[… for … in …]", "Builds a new list: for each item, work out the part in front. An `if` at the end skips items. Read it from the `for`.", "[n * 2 for n in [1, 2, 3] if n > 1]  # [4, 6]"),
 "dictcomp": ("{key: value for …}", "Builds a dictionary, one pair per item.", "{w: len(w) for w in [\"a\", \"bcd\"]}  # {'a': 1, 'bcd': 3}"),
 "setcomp": ("{… for …}", "Builds a set: like a list, but without doubles and without order.", "{n % 2 for n in [1, 2, 3]}  # {0, 1}"),
 "genexp": ("(… for … in …)", "Like a list built on the spot, but it makes one item at a time and stores none. Often fed straight into `sum`, `any` or `max`.", "sum(n * n for n in [1, 2, 3])  # 14"),
 "slice": ("[start:end]", "Cuts out a piece. The start is included, the end is not. Leave one out to go all the way. Negative counts from the back.", "x = [10, 20, 30, 40]\nx[1:]   # [20, 30, 40]\nx[:2]   # [10, 20]\nx[-2:]  # [30, 40]"),
 "negative": ("[-1]", "Counts from the back: `-1` is the last item.", "[10, 20, 30][-1]  # 30"),
 "index": ("[…]", "Fetches one item: by position from a list, by key from a dictionary. Positions start at 0.", "[\"a\", \"b\"][0]  # 'a'\n{\"x\": 7}[\"x\"]  # 7"),
 "dict": ("{key: value}", "A dictionary: look something up by its name instead of its position.", "user = {\"name\": \"Ada\"}\nuser[\"name\"]  # 'Ada'"),
 "fstring": ("f\"…{x}…\"", "Text with values filled in. `:.2f` after the name means two decimals.", "n = 3.14159\nf\"pi is {n:.2f}\"  # 'pi is 3.14'"),
 "zip": ("zip", "Walks through two lists side by side, like a zip fastener.", "list(zip([1, 2], [\"a\", \"b\"]))  # [(1, 'a'), (2, 'b')]"),
 "enumerate": ("enumerate", "Gives each item together with its position.", "list(enumerate([\"a\", \"b\"]))  # [(0, 'a'), (1, 'b')]"),
 "range": ("range", "Counts: `range(3)` gives 0, 1, 2. The end is not included.", "list(range(2, 5))  # [2, 3, 4]"),
 "key": ("key=", "Says what to compare. `max(words, key=len)` finds the longest word, not the last in the alphabet.", "max([\"aa\", \"b\"], key=len)  # 'aa'"),
 "lambda": ("lambda", "A small function without a name, written where it is needed.", "double = lambda x: x * 2\ndouble(4)  # 8"),
 "sorted": ("sorted", "Gives a new list in order. `reverse=True` puts the largest first.", "sorted([3, 1, 2])  # [1, 2, 3]"),
 "get": (".get", "Looks up a key, but gives `None`, or the second value, instead of crashing when the key is missing.", "{\"a\": 1}.get(\"b\", 0)  # 0"),
 "join": ("\"…\".join", "Glues a list of texts together, with the text in front between them.", "\", \".join([\"a\", \"b\"])  # 'a, b'"),
 "split": (".split", "Cuts a text into a list, at spaces or at the text you give.", "\"a b c\".split()  # ['a', 'b', 'c']"),
 "append": (".append", "Adds one item to the end of a list. It changes the list itself.", "x = [1]\nx.append(2)\nx  # [1, 2]"),
 "items": (".items", "Walks through a dictionary, giving each key with its value.", "for k, v in {\"a\": 1}.items():\n    print(k, v)"),
 "try": ("try / except", "Tries the first part. If it fails with the named error, runs the `except` part instead of crashing.", "try:\n    int(\"x\")\nexcept ValueError:\n    print(\"not a number\")"),
 "raise": ("raise", "Stops with an error on purpose, so that a problem is noticed here and not three steps later.", "raise ValueError(\"The amount is missing\")"),
 "with": ("with", "Opens something and makes sure it is closed again, even after an error.", "with open(\"notes.txt\", \"w\") as f:\n    f.write(\"hi\")"),
 "class": ("class", "Defines a blueprint for objects that bundle their own state (attributes) and behavior (methods).", "class Counter:\n    def __init__(self):\n        self.n = 0"),
 "init": ("__init__", "Constructor method that runs automatically whenever a new instance of a class is created.", "class Dog:\n    def __init__(self, name):\n        self.name = name\n\nDog(\"Rex\").name  # 'Rex'"),
 "self": ("self", "Refers to the specific object instance this method was called on — `self.total` belongs to this instance alone.", "class Bill:\n    def __init__(self):\n        self.total = 0\n    def add(self, n):\n        self.total += n"),
 "dataclass": ("@dataclass", "Decorator that automatically generates `__init__`, `__repr__`, and equality checks from your field definitions.", "from dataclasses import dataclass\n\n@dataclass\nclass Point:\n    x: int\n    y: int\n\nPoint(1, 2).y  # 2"),
 "decorator": ("@decorator", "Wraps a function or class to add reusable behavior (like caching, logging, or auth) without rewriting its body.", "from functools import cache\n\n@cache\ndef slow(n):\n    return n * n"),
 "yield": ("yield", "Turns a function into a generator that pauses and streams out one value at a time — the core pattern behind token streaming.", "def count():\n    yield 1\n    yield 2\n\nlist(count())  # [1, 2]"),
 "async": ("async / await", "Lets your program pause on slow network or I/O calls (`await`) so other requests can make progress concurrently.", "import asyncio\n\nasync def main():\n    await asyncio.sleep(0.1)\n    return \"done\"\n\nawait main()"),
 "walrus": (":=", "Stores a value and uses it in the same breath.", "if (n := len(\"hello\")) > 3:\n    print(n)  # 5"),
 "or": ("a or b", "Gives `a`, unless `a` is empty, zero or None. Then it gives `b`.", "\"\" or \"unknown\"  # 'unknown'"),
 "in": ("in", "Asks whether something is inside: an item in a list, a key in a dictionary, a piece in a text.", "\"b\" in [\"a\", \"b\"]  # True"),
 "is": ("is None", "Asks whether there is no value at all. An empty text or a 0 is still a value.", "x = 0\nx is None  # False"),
 "import": ("import", "Brings in code from another file or from Python's own library.", "import math\nmath.sqrt(16)  # 4.0"),
 "counter": ("Counter", "A dictionary that counts. `.most_common(3)` gives the three most frequent.", "from collections import Counter\nCounter(\"banana\").most_common(1)  # [('a', 3)]"),
 "defaultdict": ("defaultdict", "A dictionary that creates a missing entry by itself.", "from collections import defaultdict\nd = defaultdict(list)\nd[\"x\"].append(1)\ndict(d)  # {'x': [1]}"),
 "encode": (".encode / .decode", "Turns text into bytes, the numbers a computer stores, and back.", "\"é\".encode(\"utf-8\")  # b'\\xc3\\xa9'"),
 "ord": ("ord / chr", "`ord` gives the number behind a character, `chr` the character behind a number.", "ord(\"A\")  # 65\nchr(66)  # 'B'"),
 "json": ("json", "Turns Python values into text that every other program can read (`dumps`), and back (`loads`).", "import json\njson.dumps({\"a\": 1})  # '{\"a\": 1}'"),
 "re": ("re, patterns", "Searches text by pattern. `\\d` is a digit, `\\w` a letter or digit, `+` means one or more.", "import re\nre.findall(r\"\\d+\", \"5 cats, 12 dogs\")  # ['5', '12']"),
 "sql": (".execute", "Sends a command to a database. The `?` marks are filled in safely, so a user's text can never become a command.", "import sqlite3\ndb = sqlite3.connect(\":memory:\")\ndb.execute(\"SELECT ? + ?\", (1, 2)).fetchone()  # (3,)"),
 "anyall": ("any / all", "`any`: is at least one true? `all`: are they all true?", "any(n > 2 for n in [1, 2, 3])  # True"),
 "match": ("match / case", "Compares a value with several shapes and runs the first that fits.", "match [\"add\", \"5\"]:\n    case [\"add\", n]:\n        print(int(n))"),
 "mod": ("%", "The remainder of a division. Good for \"every tenth\" and for going round in circles.", "7 % 3  # 1"),
 "floordiv": ("//", "Division, rounded down to a whole number.", "7 // 2  # 3"),
 "pow": ("**", "To the power of.", "2 ** 10  # 1024"),
 "bits": ("^ & | <<", "Work on the ones and zeros of a number. On sets, `&` keeps what is in both and `|` joins them.", "{1, 2} & {2, 3}  # {2}"),
 "compare": ("a < b < c", "Two comparisons in one: both must be true.", "1 < 5 < 10  # True"),
 "pass": ("pass", "Does nothing. It fills a place where Python expects a line.", "def later():\n    pass"),
 "breaks": ("break / continue", "`break` leaves the loop. `continue` skips to the next round.", "for n in [1, 2, 3]:\n    if n == 2:\n        break"),
 "assert": ("assert", "Stops with an error unless this is true. A promise that is checked.", "assert 1 + 1 == 2"),
}
CALLS = {n: n for n in ("zip", "enumerate", "range", "sorted")} | {"any": "anyall", "all": "anyall", "ord": "ord", "chr": "ord", "Counter": "counter", "defaultdict": "defaultdict"}
METHODS = {n: n for n in ("get", "join", "split", "append", "items")} | {"encode": "encode", "decode": "encode", "execute": "sql"}

def _cut(node, n=70):
    t = " ".join(ast.unparse(node).split())
    return t if len(t) <= n else t[: n - 1] + "…"

def _say(n):
    """The line as a plain-English sentence."""
    if isinstance(n, ast.Assign): return f"Evaluate `{_cut(n.value)}` and store it in `{_cut(n.targets[0], 40)}`."
    if isinstance(n, ast.AugAssign): return f"Update `{_cut(n.target, 40)}` in place using `{_cut(n.value)}`."
    if isinstance(n, ast.AnnAssign): return f"Declare `{_cut(n.target, 40)}` as `{_cut(n.annotation, 40)}`" + (f" initialized to `{_cut(n.value)}`." if n.value else ".")
    if isinstance(n, (ast.For, ast.AsyncFor)): return f"Loop over `{_cut(n.iter)}`, binding each item to `{_cut(n.target, 40)}`."
    if isinstance(n, ast.While): return f"Repeat this block while `{_cut(n.test)}` stays true."
    if isinstance(n, ast.If): return f"Enter this branch only if `{_cut(n.test)}` is true."
    if isinstance(n, ast.Return): return f"Return `{_cut(n.value)}` to the caller." if n.value else "Return `None` and exit the function."
    if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
        names = [a.arg for a in n.args.args + n.args.kwonlyargs if a.arg != "self"]
        return f"Define function `{n.name}`, taking " + (", ".join(f"`{x}`" for x in names) if names else "no arguments") + "."
    if isinstance(n, ast.ClassDef): return f"Define class `{n.name}` as a blueprint for objects."
    if isinstance(n, ast.Raise): return f"Raise an exception: `{_cut(n.exc)}`." if n.exc else "Re-raise the current exception."
    if isinstance(n, ast.Import): return "Import " + ", ".join(f"`{a.name}`" for a in n.names) + "."
    if isinstance(n, ast.ImportFrom): return "Import " + ", ".join(f"`{a.name}`" for a in n.names) + f" from `{n.module}`."
    if isinstance(n, ast.Try): return "Try running this block and catch errors below if anything fails."
    if isinstance(n, ast.With): return f"Open `{_cut(n.items[0].context_expr)}` and close it automatically afterward."
    if isinstance(n, ast.Break): return "Exit the loop immediately."
    if isinstance(n, ast.Continue): return "Skip the rest of this turn and jump to the next item."
    if isinstance(n, ast.Expr) and isinstance(n.value, ast.Call): return f"Call `{_cut(n.value)}`."
    if isinstance(n, ast.Expr) and isinstance(n.value, ast.Yield): return "Yield one value and pause until the caller asks for the next."
    return ""

def _keys(n):
    out, t = [], type(n)
    simple = {ast.AugAssign: "aug", ast.Return: "return", ast.For: "for", ast.While: "while", ast.If: "if", ast.IfExp: "ternary", ast.ListComp: "listcomp", ast.DictComp: "dictcomp", ast.SetComp: "setcomp", ast.GeneratorExp: "genexp", ast.JoinedStr: "fstring", ast.Lambda: "lambda", ast.Try: "try", ast.Raise: "raise", ast.With: "with", ast.Yield: "yield", ast.YieldFrom: "yield", ast.Await: "async", ast.AsyncFunctionDef: "async", ast.NamedExpr: "walrus", ast.Import: "import", ast.ImportFrom: "import", ast.Match: "match", ast.Pass: "pass", ast.Break: "breaks", ast.Continue: "breaks", ast.Assert: "assert", ast.Starred: "star"}
    if t in simple: out.append(simple[t])
    if t is ast.Assign: out.append("unpack" if isinstance(n.targets[0], (ast.Tuple, ast.List)) else "assign")
    if t is ast.For and isinstance(n.target, ast.Tuple): out.append("unpack")
    if t is ast.FunctionDef or t is ast.AsyncFunctionDef:
        a = n.args
        out.append("init" if n.name == "__init__" else "def")
        if n.returns or any(x.annotation for x in a.args): out.append("hints")
        if a.defaults or any(a.kw_defaults): out.append("default")
        if a.vararg or a.kwarg: out.append("star")
        if n.decorator_list: out.append("decorator")
    if t is ast.ClassDef: out.append("dataclass" if any("dataclass" in ast.unparse(d) for d in n.decorator_list) else "class")
    if t is ast.Dict: out.append("dict")
    if t is ast.Subscript and isinstance(n.ctx, (ast.Load, ast.Store)) and not (isinstance(n.value, ast.Name) and n.value.id in ("list", "dict", "tuple", "set")):
        s = n.slice
        out.append("slice" if isinstance(s, ast.Slice) else "negative" if isinstance(s, ast.UnaryOp) and isinstance(s.op, ast.USub) else "index")
    if t is ast.BoolOp and isinstance(n.op, ast.Or): out.append("or")
    if t is ast.Compare:
        if any(isinstance(o, (ast.In, ast.NotIn)) for o in n.ops): out.append("in")
        if any(isinstance(o, (ast.Is, ast.IsNot)) for o in n.ops): out.append("is")
        if len(n.ops) > 1: out.append("compare")
    if t is ast.BinOp: out += [k for o, k in ((ast.Mod, "mod"), (ast.FloorDiv, "floordiv"), (ast.Pow, "pow"), (ast.BitAnd, "bits"), (ast.BitXor, "bits"), (ast.LShift, "bits")) if isinstance(n.op, o)]
    if t is ast.Attribute and isinstance(n.value, ast.Name) and n.value.id == "self": out.append("self")
    if t is ast.Call:
        f = n.func
        if isinstance(f, ast.Name) and f.id in CALLS: out.append(CALLS[f.id])
        if isinstance(f, ast.Attribute):
            if isinstance(f.value, ast.Name) and f.value.id in ("json", "re"): out.append(f.value.id)
            elif f.attr in METHODS: out.append(METHODS[f.attr])
        if any(k.arg == "key" for k in n.keywords): out.append("key")
        if any(k.arg is None for k in n.keywords): out.append("star")
    return out

DULL = ["assign", "return", "index", "def", "if", "import", "for", "self", "dict"]  # known after a day, so they come last
def explain(source):
    """{line: {"say": sentence, "parts": [[title, text, example], …]}}"""
    try: tree = ast.parse(source)
    except SyntaxError as e: return {str(e.lineno or 1): {"say": f"Python cannot read this line: {e.msg}.", "parts": []}}
    lines = {}
    skip = {id(c) for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) for a in [*n.args.args, *n.args.kwonlyargs, n] for r in [getattr(a, "annotation", None) or getattr(a, "returns", None)] if r for c in ast.walk(r)}
    for n in ast.walk(tree):
        if not hasattr(n, "lineno") or id(n) in skip: continue
        spot = lines.setdefault(n.lineno, {"say": "", "keys": []})
        if isinstance(n, ast.stmt) and not spot["say"]: spot["say"] = _say(n)
        spot["keys"] += [k for k in _keys(n) if k not in spot["keys"]]
    return {str(l): {"say": s["say"], "parts": [list(WORDS[k]) for k in sorted(s["keys"], key=lambda k: DULL.index(k) + 100 if k in DULL else 0)][:5]} for l, s in lines.items()}

def report(file, source, helpers, exprs, which=None):
    out = {"words": explain(source)}
    try: out |= watch(file, source, helpers, exprs, which)
    except Exception as e: out |= {"steps": [], "stopped": f"{type(e).__name__}: {e}", "at": getattr(e, "lineno", None)}
    return json.dumps(out)
