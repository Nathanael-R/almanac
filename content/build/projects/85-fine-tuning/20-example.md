---
title: Chat templates and labels: what the model sees
stage: The parts that do the work
file: chatformat.py
gives: Training examples in the right form, learning only the answer
prod: In `trl` you'd turn on "train on assistant messages only". Check the [[chat-template]] as well. If it's wrong, training looks fine, and then the model won't stop talking when you use it.
deep: fine-tuning#What one training example really is | how-models-are-made
---
For a model, a conversation is one single text, with special marks in between that show who is speaking. The rule for this is the [[chat-template]]. In training, it reads such a text and predicts the next token at each place.

But at **which** places should it learn? It should learn to write good answers. It should not learn to write questions like a customer.

## Labels

So there is a second list of the same length. For each token it says what should have been predicted. `None` means: read this, but it does not count for the [[loss]]:

```python
from chatformat import training_example

tokens, labels = training_example("Reset my password", "Done.")
for t, l in zip(tokens, labels):
    print(f"{t:12} {l}")
```

```output
<user>       None
Reset        None
my           None
password     None
<assistant>  None
Done.        Done.
<end>        <end>
```

Only the answer counts, and the mark `<end>`.

## Why is the end so important?

```predict
Q: Somebody forgets `<end>` in all the examples. The training runs well, and the loss goes down. What happens when the model is used?
- Nothing, it stops when it has finished >> How does it know what "finished" looks like?
+ It never stops >> It has never seen an end. After its answer it invents the next message from the customer, answers that too, and so on. Such mistakes show up only when the model is used.
- It answers more briefly >> Rather the opposite.
```

## If it is too long

A model can only process a limited number of tokens. If an example is longer, something must go. If you simply cut at the end, you lose the answer, the only thing it should learn from. So shorten the **beginning of the question**:

```python
words = "I have been waiting for three weeks now".split()
room = 3
print(words[max(0, len(words) - room):])
```

```output
['three', 'weeks', 'now']
```

The three marks also need room. If not even the answer fits, leave out the whole example. Half an answer teaches the model to stop in the middle of a sentence.

```build
=== task
`training_example(prompt, answer, limit)`:

1. The tokens are `<user>`, the words of the question, `<assistant>`, the words of the answer, and `<end>`.
2. The labels are the same, but `None` for everything up to and including `<assistant>`.
3. If it is longer than `limit`, take away words from the beginning of the question. If there is not enough room for the answer and the three marks, raise a `ValueError`.
=== starter
def training_example(prompt: str, answer: str, limit: int = 100) -> tuple[list[str], list[str | None]]:
    tokens = ["<user>"] + prompt.split() + ["<assistant>"] + answer.split()
    return tokens[:limit], tokens[:limit]
=== lines
["<assistant>"] + answer.split() :: The `<end>` is missing. A model that never saw an end does not know how to finish. It invents the customer's next message, and answers that too.
tokens[:limit] :: Cuts off the end, which is the answer, the only part that counts. Cut the prompt instead. If even the answer is too long, raise `ValueError`: better no example than half of one.
=== check
The right order :: training_example("a b", "c")[0] == ["<user>", "a", "b", "<assistant>", "c", "<end>"]
Only the answer counts :: training_example("a b", "c")[1] == [None, None, None, None, "c", "<end>"]
Cuts the prompt :: training_example("a b c d", "x", 5)[0] == ["<user>", "d", "<assistant>", "x", "<end>"]
Refuses half answers :: _raises()
=== helpers
def _raises():
    try: training_example("a", "x y z", 4)
    except ValueError: return True
    return False
=== hint
`room = limit - 3 - len(answer.split())`. If negative, raise. `words = words[len(words) - room:]` if there are more than `room`.
=== solution
def training_example(prompt: str, answer: str, limit: int = 100) -> tuple[list[str], list[str | None]]:
    words, reply = prompt.split(), answer.split()
    room = limit - 3 - len(reply)
    if room < 0:
        raise ValueError("The answer does not fit")
    words = words[max(0, len(words) - room):]
    tokens = ["<user>", *words, "<assistant>", *reply, "<end>"]
    read = len(words) + 2
    return tokens, [None] * read + tokens[read:]
```

## What you have now

Examples from which the model learns the right thing. In the real libraries this is one setting, "train on assistant messages only". Now you know what it does, and why you should check it.

The data is ready. The model has eight billion numbers. Do you have to change all of them?
