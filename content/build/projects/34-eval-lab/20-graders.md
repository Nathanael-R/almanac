---
title: Decide what counts as right
stage: The parts that do the work
file: graders.py
gives: Graders that agree with a sensible person
prod: Use the simplest [[grader]] that works: code first, a model as judge only for what code cannot see. Before trusting any grader, read twenty of its decisions.
deep: evaluation#Three kinds of grader | evaluation#Common ways to fool yourself
---
"The answer is 42." Is that equal to "42"? Not for `==`. A grader that is too strict makes a good system look bad. One that is too loose passes "It is not 42".

```build
=== task
`contains_answer`: ignore case, accents stay, and look for the expected text as a **whole word** in the output. `number_close` compares the **last** number in the output with the expected one, within `tolerance`.
=== starter
import re

def contains_answer(output: str, expected: str) -> bool:
    return expected in output

def number_close(output: str, expected: str, tolerance: float = 0.01) -> bool:
    return output == expected
=== lines
return expected in output :: "4" is in "42", and "Lima" is in "climate" once you ignore case. `re.search(rf"\b{re.escape(expected)}\b", ...)` demands word borders. `re.escape` matters when the expected text contains a dot or a bracket.
return output == expected :: Models explain first and answer last: "17 + 25 = 42". So take the last number. Remove thousands separators before you look: 1,000 is one number.
=== check
Ignores case :: contains_answer("it is NAIROBI.", "Nairobi")
Whole words only :: not contains_answer("The climate is mild", "Lima") and not contains_answer("42", "4")
Special characters :: contains_answer("costs 3.50 now", "3.50") and not contains_answer("costs 3950 now", "3.50") :: `re.escape`
Last number wins :: number_close("17 + 25 = 42", "42")
Thousands and rounding :: number_close("About 1,000.004 euros", "1000") and not number_close("999", "1000")
No number at all :: number_close("I don't know", "5") is False
=== hint
`numbers = re.findall(r"-?\d+(?:\.\d+)?", output.replace(",", ""))`
=== solution
import re

def contains_answer(output: str, expected: str) -> bool:
    return re.search(rf"\b{re.escape(expected)}\b", output, re.IGNORECASE) is not None

def number_close(output: str, expected: str, tolerance: float = 0.01) -> bool:
    numbers = re.findall(r"-?\d+(?:\.\d+)?", output.replace(",", ""))
    return bool(numbers) and abs(float(numbers[-1]) - float(expected)) <= tolerance
```

```play Which grader is fair?
text output = The answer is 42, not 41. :: What the model said
text expected = 42 :: What we expect
===
from graders import contains_answer, number_close
import view
def num():
    try: return number_close(output, expected)
    except ValueError: return "expected is not a number"
view.table(["Grader", "Says"], [["exactly equal", output == expected], ["contains the answer", bool(expected) and contains_answer(output, expected)], ["last number is close", num()]])
view.say("Try to fool them. Every grader has a hole, and you should know which.")
```
