"""A tiny repository with a bug, and a scripted model that behaves like a coding agent."""
FILES = {"src/price.py": "def total(prices, discount):\n    return sum(prices) - discount\n",
         "tests/test_price.py": "from price import total\ndef test_percent():\n    assert total([100, 50], 10) == 135\n",
         "README.md": "Discounts are given in percent.\n"}
def run_tests(files):
    ns = {}
    try:
        exec(files["src/price.py"], ns)
        got = ns["total"]([100, 50], 10)
    except Exception as e: return f"FAILED: {type(e).__name__}: {e}"
    return "1 passed" if got == 135 else f"FAILED test_percent: expected 135, got {got}"
def scripted_model(messages):
    """Chooses its next step from what it has seen, like a model would. Makes one mistake on the way."""
    seen = [m["content"] for m in messages if m["role"] == "tool"]
    plan = [("run_tests", {}), ("read_file", {"path": "src/price.py"}), ("read_file", {"path": "README.md"}),
            ("edit_file", {"path": "src/price.py", "old": "return sum(prices) - discount%", "new": "x"}),
            ("edit_file", {"path": "src/price.py", "old": "sum(prices) - discount", "new": "sum(prices) * (100 - discount) / 100"}), ("run_tests", {})]
    if len(seen) < len(plan): n, a = plan[len(seen)]; return {"tool": n, "args": a}
    return {"text": "Fixed: the discount is a percentage, and the test passes."}
