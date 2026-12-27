---
title: What the model really sees
stage: The parts that do the work
file: chatformat.py
gives: Training examples in the right form, learning only the answer
prod: In `trl` you'd turn on "train on assistant messages only". Check the [[chat-template]] as well. If it's wrong, training looks fine, and then the model won't stop talking when you use it.
deep: fine-tuning#What one training example really is | how-models-are-made
---
A chat is, in the end, one long text with special marks between the speakers. The model is trained to predict every next token. But it should learn to write **answers**, not customers' questions. So the question's tokens are masked: they are read, but do not count in the [[loss]].

```build
=== task
Return `(tokens, labels)`. Tokens: `<user>`, the prompt's words, `<assistant>`, the answer's words, `<end>`. Labels are the same tokens, but `None` for everything up to and including `<assistant>`. If longer than `limit`, drop words from the **start of the prompt**.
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
