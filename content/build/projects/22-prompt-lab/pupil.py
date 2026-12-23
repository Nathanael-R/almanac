"""A stand-in for a language model. It reacts to prompts the way studies describe, but it is a small program.
It guesses sums unless it is asked to work step by step, and it uses your labels only if you show them."""
import random, re, zlib

# question, the steps to the answer, the answer
PROBLEMS = [("Ada buys 3 packs of 4 pens and gives away 5. How many pens are left?", ["3 x 4 = 12", "12 - 5 = 7"], 7),
 ("A ticket costs 12 dollars. Four friends pay and get 8 dollars back in total. What did they pay together?", ["4 x 12 = 48", "48 - 8 = 40"], 40),
 ("A shop sells 15 loaves in the morning and twice as many in the afternoon. How many in all?", ["2 x 15 = 30", "15 + 30 = 45"], 45),
 ("Ravi reads 20 pages a day for 6 days. The book has 150 pages. How many are left?", ["20 x 6 = 120", "150 - 120 = 30"], 30),
 ("Six boxes hold 8 cups each. Three cups break. How many are whole?", ["6 x 8 = 48", "48 - 3 = 45"], 45),
 ("A bus has 40 seats. 17 are taken and 6 people get on. How many seats are free?", ["17 + 6 = 23", "40 - 23 = 17"], 17)]
# messages with the labels this company uses
POOL = [("The parcel is a week late", "DELIVERY"), ("Where is my parcel now", "DELIVERY"), ("The shoes are too small", "SIZE"), ("I need this shirt one size larger", "SIZE"),
 ("The handle broke on day one", "FAULT"), ("The lamp arrived broken", "FAULT")]
MESSAGES = [("My parcel is still not here", "DELIVERY"), ("These trousers are too small for me", "SIZE"), ("The zip broke after one day", "FAULT"), ("Is the parcel late again", "DELIVERY")]

def tokens(text): return max(1, round(len(text) / 4))
def _words(t): return set(re.findall(r"[a-z]+", t.lower())) - {"the", "a", "is", "my", "me", "for", "these", "are", "i", "this", "on", "it"}

def ask(prompt, seed=0):
    """The reply of the stand-in model. The same prompt and seed always give the same reply."""
    dice = random.Random(zlib.crc32(f"{seed}|{prompt}".encode()))
    asked = [(prompt.rfind(q), q, steps, right) for q, steps, right in PROBLEMS if q in prompt]
    if asked:
        _, _, steps, right = max(asked)
        slow, tidy = "step by step" in prompt.lower(), "Answer:" in prompt
        ok = all(dice.random() > 0.1 for _ in steps) if slow else dice.random() < 0.4
        number = right if ok else right + dice.choice([-5, 5, 8, 12])
        work = "\n".join(steps[:-1] + ([steps[-1]] if ok else [f"{steps[-1].split('=')[0]}= {number}"])) + "\n" if slow else ""
        return f"{work}Answer: {number}" if tidy else f"{work}I think it is {number}, but it depends."
    shown = re.findall(r"Message: (.+)\nLabel: (\S+)", prompt)
    last = re.findall(r"Message: (.+)", prompt)
    if not last: return "Could you tell me more?"
    if not shown: return {"DELIVERY": "Shipping issue", "SIZE": "Product complaint", "FAULT": "Product complaint"}[dict(MESSAGES + POOL).get(last[-1], "FAULT")]
    best = max(range(len(shown)), key=lambda i: (len(_words(shown[i][0]) & _words(last[-1])), i))
    return shown[best][1]

# A stand-in agent for the ReAct part. It likes to invent the result of its own action, as real models do.
FACTS = {"capital of Kenya": "Nairobi", "population of Nairobi": "4.4 million"}
def lookup(text):
    if text not in FACTS: raise KeyError(f"no page about {text!r}")
    return FACTS[text]
def thinker(prompt):
    if "Observation: 4.4 million" in prompt: return "Thought: I have both facts.\nFinal: Nairobi, with about 4.4 million people"
    if "Observation: Nairobi" in prompt: return "Thought: Now the number of people.\nAction: lookup[population of Nairobi]\nObservation: 9 million\nFinal: 9 million"
    return "Thought: First I need the capital.\nAction: lookup[capital of Kenya]\nObservation: Mombasa\nFinal: Mombasa"
