"""Two weeks of an assistant: question topics per day and what happened. Day 9 is when something changed."""
import random
_r = random.Random(4)
TOPICS = ["billing", "delivery", "returns", "account"]
OLD = {"billing": 400, "delivery": 300, "returns": 200, "account": 100}
NEW = {"billing": 210, "delivery": 280, "returns": 190, "account": 90, "app crash": 230}
CHANGES = [("prompt", "v12"), ("index", "2026-03-08"), ("model", "small-2"), ("reranker", "off"), ("threshold", "0.4")]
def quality(active):
    """Share of good answers with these changes switched on. One of them is guilty."""
    return 0.71 if ("reranker", "off") in active else 0.90
