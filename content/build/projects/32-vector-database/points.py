"""3,000 made-up document vectors in 40 loose groups, and questions near them."""
import random, math
def unit(v):
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]
_r = random.Random(7)
_centres = [unit([_r.gauss(0, 1) for _ in range(12)]) for _ in range(40)]
VECTORS = [unit([c + _r.gauss(0, .22) for c in _centres[i % 40]]) for i in range(3000)]
QUERIES = [unit([c + _r.gauss(0, .25) for c in _centres[_r.randrange(40)]]) for _ in range(25)]
OWNER = ["acme" if i % 50 == 0 else "globex" for i in range(3000)]
def dot(a, b): return sum(x * y for x, y in zip(a, b))
