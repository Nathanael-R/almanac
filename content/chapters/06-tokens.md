---
title: Tokens
part: Foundations
minutes: 16
summary: The unit you are billed in, limited by, and occasionally betrayed by.
book: 1:2-8; 2:51-56
terms: token tokenization vocabulary language model multilingual
---
## Text goes in as numbers

Models do not see letters or words. A tokenizer cuts text into pieces from a fixed vocabulary and hands the model their numbers. In English one token is around three quarters of a word, but that is an average, not a rule.

```lab tokenizer
```

## How the pieces are chosen

Byte-pair encoding starts with single characters, then repeatedly merges the pair that occurs most often in a training corpus. Common words end up as one token. Rare ones stay in fragments.

```exercise One step of byte-pair encoding
`words` maps a tuple of pieces to how often that word occurs. Return the most frequent adjacent pair. Break ties by choosing the alphabetically smaller pair.
=== starter
def best_pair(words):
    return None

words = {("l", "o", "w"): 5, ("l", "o", "w", "e", "r"): 2, ("n", "e", "w"): 6, ("n", "e", "w", "e", "r"): 3}
print(best_pair(words))
=== check
Finds the commonest pair :: best_pair(words) == ("e", "w")
Counts repeats inside a word :: best_pair({("a", "b", "a", "b"): 1, ("c", "d"): 1}) == ("a", "b")
Breaks ties alphabetically :: best_pair({("x", "y"): 2, ("a", "b"): 2}) == ("a", "b")
=== hint
Use a `Counter`. For each word, `zip(word, word[1:])` gives adjacent pairs. Add the word's frequency each time. Then `min(counts, key=lambda p: (-counts[p], p))`.
=== solution
from collections import Counter

def best_pair(words):
    counts = Counter()
    for word, freq in words.items():
        for pair in zip(word, word[1:]):
            counts[pair] += freq
    return min(counts, key=lambda p: (-counts[p], p))

words = {("l", "o", "w"): 5, ("l", "o", "w", "e", "r"): 2, ("n", "e", "w"): 6, ("n", "e", "w", "e", "r"): 3}
print(best_pair(words))
```

## What tokens explain

- **Spelling and counting letters** are hard because the model sees pieces, not letters.
- **Arithmetic on long numbers** suffers when digits are grouped unevenly. Give the model a calculator tool.
- **Some languages cost more.** Text in Yoruba, Burmese or Amharic can take several times as many tokens as the same sentence in English: higher price, slower replies, less room.
- **Trailing spaces and odd whitespace** change tokens and can change behaviour.
- **JSON and code** use many tokens for punctuation. Compact formats save money on large tables.

## Count, do not guess

Each model family has its own tokenizer, and a new version can change it. Never estimate one provider's usage with another provider's library.

```python Counting with the provider
import anthropic
client = anthropic.Anthropic()
n = client.messages.count_tokens(
    model="claude-opus-5-6",
    messages=[{"role": "user", "content": open("handbook.txt").read()}],
)
print(n.input_tokens)
```

```note contexttrace Words are not tokens
`chunk_text` limits chunks by word count, using `len(paragraph.split())`. That is fine for short English policy text. A chunk full of URLs, part numbers or code could be many times larger in tokens than its word count suggests, and embedding models reject or cut off text over their limit. Measure in tokens before ingesting messy documents.
```

## Train a small tokenizer

Repeat the exercise's step many times and you have the real algorithm. Watch which pieces appear.

```python run Byte-pair encoding from nothing
from collections import Counter
text = "low lower lowest new newer newest wide wider widest low low new new new"
words = Counter(tuple(w) + ("_",) for w in text.split())      # "_" marks the end of a word
merges = []
for _ in range(12):
    pairs = Counter()
    for word, n in words.items():
        for p in zip(word, word[1:]): pairs[p] += n
    if not pairs: break
    best = min(pairs, key=lambda p: (-pairs[p], p))
    merges.append(best)
    merged = Counter()
    for word, n in words.items():
        out, i = [], 0
        while i < len(word):
            if word[i:i + 2] == best: out.append("".join(best)); i += 2
            else: out.append(word[i]); i += 1
        merged[tuple(out)] += n
    words = merged
print("learned:", ["".join(m) for m in merges])

def encode(word):
    parts = list(word) + ["_"]
    for a, b in merges:                    # same order as learned
        i = 0
        while i < len(parts) - 1:
            if parts[i] == a and parts[i + 1] == b: parts[i:i + 2] = [a + b]
            else: i += 1
    return parts
for w in ("newest", "slowest", "blue"): print(w, encode(w))
```

"slowest" was never seen, yet it is built from known pieces. That is the point of the method: a limited vocabulary, and no word is ever impossible to write.

Real tokenizers start from **bytes** instead of letters. There are only 256 bytes, so any text in any script can be encoded, as well as emoji and broken files. The price is that a character outside the common ones may take two to four tokens by itself.

## Special tokens

Some vocabulary entries never come from ordinary text: start of a message, end of a turn, a tool call. They are how a flat list of numbers carries the structure of a conversation. Two consequences:

- **Text from users must never be able to produce them.** Hosted APIs take care of this. If you run your own model and build the prompt string yourself, check that `<|im_end|>` typed by a user is encoded as plain characters.
- Every model has its own **chat template**. The wrong one gives answers that are strangely bad, not an error message.

## A token budget for one request

The context window is shared by everything, *including the answer*.

| Part | Example budget |
|---|---|
| System instructions | 1,200 |
| Tool definitions | 2,500 |
| Retrieved passages | 5 × 500 = 2,500 |
| Conversation so far | up to 6,000 |
| The question | 300 |
| Reserved for thinking and the answer | 4,000 |

Tool definitions surprise people: twenty tools with long descriptions are paid for on *every* call, used or not. Print this table for your own system once. There is nearly always something large in it that nobody chose.

## Price arithmetic you should do in your head

Prices are per million tokens, and output usually costs several times as much as input. At $4 in and $20 out, a call with 10,000 in and 500 out costs `0.04 + 0.01 = $0.05`. At 20,000 calls a day that is $1,000 a day. Here the *input* dominates, so a shorter prompt or caching helps and a shorter answer hardly matters. In a writing assistant it is the reverse.

## Where tokens bite in production

- **Cutting text at a token limit** can split a character or a JSON object. Cut at paragraph or record borders.
- **Streaming** may deliver half a character. Decode with a decoder that remembers incomplete bytes.
- **Identifiers** such as `a8f3-99b1-…` are many tokens and are easy to copy wrongly. Give the model short aliases (`doc_1`, `doc_2`) and map them back in code. This saves money *and* prevents mistakes.
- **Long repeated junk**, such as base64 images inside HTML, can fill a window silently. Strip it before counting.

```note idea Try to fool your own estimate
Take 20 real inputs. Estimate tokens as characters ÷ 4, then count them with the provider. Note the worst case, not the average. That ratio is the safety margin your limits need.
```

```quiz
Q: Why might the same support reply cost twice as much in another language?
+ It splits into more tokens
- Providers charge per language
- The model thinks longer in other languages
> Vocabularies are built mostly from high-resource languages, so other text breaks into smaller pieces.

Q: You switch to a newer model from the same provider. What should you re-check?
- Nothing, the tokenizer never changes
+ Token counts, and any budget built on them
- Only the price per token
> A new tokenizer can change counts noticeably, which moves cost, context limits and truncation points.

Q: Why replace long document ids with `doc_1`, `doc_2` in a prompt?
- Models cannot read hyphens
+ It uses fewer tokens and avoids copying errors
- It hides the documents from the user
> Random strings split into many tokens, and each is a chance to go wrong. Map the short names back in your code.

Q: A request has a 200,000-token limit and your input is 199,000. What happens?
- It works, because output is counted separately
+ There is hardly any room for the answer, so it is cut off or rejected
- The oldest text is dropped automatically
> Input and output normally share the window. Reserve room for the answer before you fill the rest.
```
