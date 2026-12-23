"""A small magazine: articles, readers and what they read, oldest first. Vectors stand in for an embedding model."""
import math, random
TOPICS = ["python", "models", "search", "servers", "design", "cooking"]
_A = {"a1": ("Python in an afternoon", "python"), "a2": ("Loops you can read", "python"), "a3": ("Testing without tears", "python servers"), "a4": ("Types that help", "python"),
 "b1": ("What a language model is", "models"), "b2": ("Prompts that work", "models design"), "b3": ("Fine-tuning, honestly", "models servers"), "b4": ("Small models, big jobs", "models"),
 "c1": ("Search by meaning", "search models"), "c2": ("Ranking results", "search"), "c3": ("Vector databases compared", "search servers"), "c4": ("Why search fails", "search design"),
 "d1": ("Your first server", "servers"), "d2": ("Queues explained", "servers"), "d3": ("When the disk is full", "servers"), "d4": ("Logs worth reading", "servers python"),
 "e1": ("Forms people finish", "design"), "e2": ("Colour for engineers", "design"), "e3": ("Words on buttons", "design"), "e4": ("Fewer screens", "design"),
 "f1": ("Bread for beginners", "cooking"), "f2": ("Rice, five ways", "cooking"), "f3": ("Knives and care", "cooking design"), "f4": ("Soup from leftovers", "cooking")}
TITLES = {k: t for k, (t, _) in _A.items()}
def unit(v):
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]
def _vector(key):
    r, words = random.Random(key), _A[key][1].split()
    return unit([(1.0 if t == words[0] else 0.6 if t in words else 0.0) + r.uniform(0, 0.12) for t in TOPICS])
VECTORS = {k: _vector(k) for k in _A}
def _readers():
    r, out = random.Random(11), {}
    pairs = ["ab", "bc", "cd", "ad", "be", "ef", "bc", "ab"]
    for i in range(80):
        like = pairs[i % len(pairs)]
        own = [k for k in _A if k[0] in like]; r.shuffle(own)
        out[f"u{i + 1}"] = own[:4] + (["b1"] if "b1" not in own[:4] and r.random() < .5 else []) + [own[4], own[5]]
    return out
READERS = _readers()
RATINGS = {k: [random.Random(k + str(i)).choice([[2, 3, 4], [3, 4, 4, 5], [4, 5, 5, 5]][sum(map(ord, k)) % 3]) for i in range(random.Random(k).randint(8, 40))] for k in _A}
RATINGS["f4"] = [5]          # one happy reader
