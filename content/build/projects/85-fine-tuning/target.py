"""A frozen weight matrix, and the behaviour we would like instead. The difference has a simple structure (rank 2)."""
import random
_r = random.Random(5)
FROZEN = [[_r.gauss(0, 1) for _ in range(8)] for _ in range(8)]
_u = [[_r.gauss(0, .8) for _ in range(2)] for _ in range(8)]; _v = [[_r.gauss(0, .8) for _ in range(8)] for _ in range(2)]
WANTED = [[FROZEN[i][j] + sum(_u[i][k] * _v[k][j] for k in range(2)) for j in range(8)] for i in range(8)]
