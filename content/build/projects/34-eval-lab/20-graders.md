---
title: Graders: decide what counts as right
stage: The parts that do the work
file: graders.py
gives: Graders that agree with a sensible person
prod: Start with the simplest [[grader]] that does the job. Use plain code where you can, and ask a model only for things code can't judge. Then go through about twenty of its decisions yourself before you trust it.
deep: evaluation#Three kinds of grader | evaluation#Common ways to fool yourself
---
The expected answer is `42`. The model writes "The answer is 42." A person says: correct. The comparison `==` says: wrong. If your [[grader]] is too strict, a good system looks bad. If it is too generous, a bad one looks good. In both cases you make the wrong decision.

## Too generous: a part of a word

The obvious repair is to look whether the expected text appears somewhere. That is too generous:

```python
print("4" in "The answer is 42.")
print("lima" in "The climate is mild.".lower())
```

```output
True
True
```

Both are true, and both are nonsense. The expected text has to appear as a **whole word**. In regular expressions, `\b` marks the border of a word:

```python
import re

for text in ["The capital is LIMA.", "The climate is mild."]:
    print(re.search(r"\bLima\b", text, re.IGNORECASE) is not None, "|", text)
```

```output
True | The capital is LIMA.
False | The climate is mild.
```

`re.IGNORECASE` ignores capitals.

One trap: some characters have a special meaning in patterns. A dot stands for any character, so `3.50` would also fit "3950". `re.escape` takes that meaning away:

```python
import re

print(re.escape("3.50"))
print(bool(re.search("3.50", "3950")), bool(re.search(re.escape("3.50"), "3950")))
```

```output
3\.50
True False
```

## Which number is the answer?

With calculations, models explain first and give the result at the end: "17 + 25 = 42". So take the **last** number. Remove commas first, so that "1,000" is one number. And allow a small difference for rounding, the **tolerance**.

```predict
Q: The expected answer is "42". The model writes "I am not sure, but it is not 42." Your grader looks for whole words. What does it say?
+ Passed, although it is wrong >> Simple graders make such mistakes. That is why you should read some of the answers yourself, the passed ones too.
- Not passed, because of the word "not" >> The grader does not understand sentences. It only looks for 42.
- An error >> The search works normally. It is only fooled.
```

```build
=== task
1. `contains_answer(output, expected)`: is the expected text there as a whole word? Ignore capitals, and use `re.escape`.
2. `number_close(output, expected, tolerance)`: compare the **last** number in the output with the expected one. Without any number, return `False`. This pattern finds numbers: `r"-?\d+(?:\.\d+)?"`.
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

## What you have now

Two graders that decide as a person would, for free, in no time, and always the same way. Use such simple ones wherever you can.

Now you can mark. 10 of 12 are right, that makes 83%. How much can you rely on this number?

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
