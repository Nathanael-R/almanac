"""A small test set, two versions of an assistant, and one that crashes."""
CASES = [{"id": f"c{i}", "input": q, "expected": a, "tags": t} for i, (q, a, t) in enumerate([
 ("What is 17 + 25?", "42", ["maths"]), ("What is 12 * 12?", "144", ["maths"]), ("What is 100 - 37?", "63", ["maths"]), ("What is 9 * 8?", "72", ["maths"]), ("What is 15 + 27?", "42", ["maths"]),
 ("Capital of Kenya?", "Nairobi", ["facts"]), ("Capital of Japan?", "Tokyo", ["facts"]), ("Capital of Peru?", "Lima", ["facts"]), ("Capital of Norway?", "Oslo", ["facts"]), ("Capital of Ghana?", "Accra", ["facts"]),
 ("Capital of France? Answer in Spanish.", "París", ["facts", "spanish"]), ("¿Capital de Italia?", "Roma", ["facts", "spanish"])])]
_facts = {"Kenya": "Nairobi", "Japan": "Tokyo", "Peru": "Lima", "Norway": "Oslo", "Ghana": "Accra", "France": "Paris", "Italia": "Rome"}
def _maths(q):
    a, op, b = q.replace("What is ", "").rstrip("?").split()
    return {"+": int(a) + int(b), "-": int(a) - int(b), "*": int(a) * int(b)}[op]
def version_a(q):
    if q.startswith("What is"): return f"The answer is {_maths(q) + (1 if '*' in q else 0)}."
    return next(f"It is {c}." for k, c in _facts.items() if k in q)
def version_b(q):
    if q.startswith("What is"): return f"{_maths(q)}"
    c = next(c for k, c in _facts.items() if k in q)
    return {"Paris": "París", "Rome": "Roma"}.get(c, c) if "Spanish" in q or "¿" in q else ("I believe it is Cusco." if "Peru" in q else c)
def version_broken(q):
    if "*" in q: raise TimeoutError("no answer")
    return version_b(q)
