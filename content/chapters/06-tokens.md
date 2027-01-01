---
title: Tokens
part: Foundations
minutes: 14
summary: The unit you are billed in, limited by, and occasionally betrayed by.
book: 1:2-8; 2:51-56
terms: token tokenization vocabulary language model multilingual
---
A neural network calculates with numbers. A question about your annual leave is not a number. So before anything else happens, the text is cut into pieces, and every piece gets a number. These pieces are called **tokens**. They sound like a small detail, but a lot depends on them. They decide what you pay and how much a model can read. And they are the reason why it can't count the letters in "strawberry".

After this chapter you can:

- explain how a tokenizer learns its pieces, and train one
- predict which texts are expensive, and why
- plan the token budget of a request, and estimate its price in your head
- avoid the bugs that appear when text is cut in the wrong place

You need Python with loops and dictionaries for the exercise. The rest is arithmetic.

## Text goes in as numbers

A language model never sees letters or words. First, a program called a **tokenizer** cuts your text into pieces. It has a fixed list of them, often 50,000 to 200,000 pieces. Each piece has a number, and the model gets only these numbers.

Subword tokens exist because the two obvious alternatives both fail in practice. Using whole words blows up the vocabulary on typos, compound words, URLs, and code identifiers, leaving the model blind to anything new. Using single characters keeps the vocabulary tiny, but makes every document four or five times longer, which slows attention to a crawl. Subwords sit in the sweet spot: common English words become a single token, while unfamiliar words split into reusable pieces. In English prose one token averages roughly three quarters of a word, though that ratio shifts quickly on code, JSON, or other languages. Type a few things into the lab below and see where the cuts fall: your name, a long number, a piece of JSON, a sentence in another language. Which of them needs the most tokens for its length?

```lab tokenizer
```

## How the pieces are chosen

Who decided that "ing" is a piece and "gni" is not? Nobody. The pieces are counted out of a large amount of text.

How does this list come about? Usually with **byte-pair encoding (BPE)**. It is simpler than it sounds. You take a huge amount of text and cut it into single letters. Then you look for the two neighbours that appear together most often, and make one piece of them. You repeat that tens of thousands of times.

Here is a small example. The words are `low` (5 times), `new` (6 times) and `newer` (3 times). The pair `e w` appears in `new` and in `newer`, 9 times in all. So does `n e`, and no pair is more frequent. A tie goes to the one that comes first in the alphabet, so `ew` becomes a piece. In the next round `n` and `ew` stand side by side 9 times, and become `new`.

So whatever is common becomes one piece. Words like `the` or `running` are a single token. Rare things, such as part numbers, medical words or less common languages, stay in many small pieces. Write one such step yourself below. Real tokenizers do exactly that.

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

## Train a small tokenizer

If you put this one step into a loop, you have the whole method. The program below does it twelve times with a tiny text. The `_` marks the end of a word. That way, the `st` at the end of "newest" isn't the same as the `st` in "stop".

Then `encode` cuts up three words. Two of them weren't in the text at all. What do you think will happen to them?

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

Look at the first line: common pieces such as `new_`, `low_` and `st_` appeared by themselves. The word `"slowest"` was never in the training text, and it is still built from known pieces: `s`, `lo`, `we`, `st_`. Notice that the cuts do not follow the meaning. We would split it as "slow" and "est", but the tokenizer only knows what is frequent. `"blue"` shares nothing with the text, and it falls back to single letters without failing. That is the core beauty of BPE: a compact vocabulary with zero "unknown word" dead ends.

Real tokenizers go one step further. They don't start with letters, but with **bytes**. These are the small units in which a computer stores everything, and there are only 256 of them. So they can handle any language, any emoji and even broken files. But a rare character can turn into two, three or four tokens.

## What tokens explain

If you remember that a model sees numbers instead of letters, many of its strange mistakes suddenly make sense:

- **Counting letters** is hard for it. It gets `"strawberry"` as two or three numbers, and not as ten letters.
- **Calculating with long numbers** goes wrong easily, because they are cut up at random. `123456` may become `123` and `456`, or `12`, `345` and `6`. So give the model a calculator if the result has to be right.
- **Some languages cost much more.** Most of the text that the tokenizer learned from was English. The same sentence in Yoruba, Burmese or Amharic can take three to five times as many tokens. So these people pay more, wait longer, and have less room for their text.
- **Spaces matter.** `"apple"` and `" apple"`, with a space in front, are usually two different tokens. So a stray space in a prompt can change the answer.
- **JSON and code** burn a surprising share of tokens on repeated keys, quotes, and indentation. When passing large tables into a prompt, a clean compact format like CSV or Markdown often saves both money and context space.

## Special tokens

The model gets one long row of numbers. So how does it know where your instructions end and the user's message begins? There are **special tokens** for that. They work like signs: "from here on, the user is speaking". They never appear in ordinary text.

Two practical lessons follow directly from this:

- **A user must never be able to write such a sign themselves.** With a large provider, this is taken care of. If you run a model yourself, somebody could type `<|im_end|>` and pretend that their message is over. Make sure that it is treated as ordinary letters.
- **Each model has its own signs.** If you use the wrong ones, there is usually no error. The answers just get strangely bad. So always use the template that comes with the model, and don't build one yourself.

## Count, do not guess

All of this makes the number of tokens hard to guess from the length of a text.

A rough estimate is fine for planning, but not in your program. Each family of models has its own tokenizer. Even a new version from the same company can count 15% more. So never use one company's tokenizer for another one's model. Use the one that belongs to it, or ask the provider to count.

```python Counting with the provider
import anthropic
client = anthropic.Anthropic()
n = client.messages.count_tokens(
    model="claude-opus-5-6",
    messages=[{"role": "user", "content": open("handbook.txt").read()}],
)
print(n.input_tokens)
```

```note production Count roughly first, and exactly only if needed
Your provider can count tokens exactly for you. But each question to it takes about a tenth of a second. So do a quick count on your own computer first, with a tokenizer or a careful estimate. Most texts are far below the limit, and that is all you need to know. Ask the provider only when it is close, or if there are pictures in it.
```

```note contexttrace Words are not tokens
It is tempting to count words, with `len(text.split())`. That works for ordinary English. But a web address, a part number or a piece of code counts as one "word", and can be dozens of tokens. Then your text is suddenly too long, and the end gets cut off without a warning.

In the **Chat client**, the **Tokenizer** and **ContextTrace**, count with the real tokenizer of your model.
```

## A token budget for one request

Once you can count tokens, you can plan with them.

The numbers sound huge: a million tokens! But the room fills up faster than you would think, because **everything** has to fit into it. Your instructions, the descriptions of the tools, the documents that were found, the conversation so far, the new question. And the answer too, along with everything that the model thinks beforehand.

| Part | Example budget |
|---|---|
| System instructions | 1,200 |
| Tool definitions | 2,500 |
| Retrieved passages | 5 × 500 = 2,500 |
| Conversation so far | up to 6,000 |
| The question | 300 |
| Reserved for thinking and the answer | 4,000 |

Tools often come as a surprise. If you have twenty of them, their descriptions are sent along **every time**, and you pay for them, even if none is used. So make yourself a list like this one for your own system. You will nearly always find something that nobody remembers putting there. If you take it out, everything gets faster and cheaper.

## Price arithmetic you should do in your head

API pricing is quoted per million tokens, and output tokens almost always cost three to five times more than input tokens. You should be able to estimate a feature's daily bill in ten seconds without opening a spreadsheet. At $4 per million input tokens and $20 per million output tokens, a single request with 10,000 input tokens and 500 output tokens costs `$0.04 + $0.01 = $0.05`. Multiply that by 20,000 calls a day and you are spending $1,000 a day.

This shows you at once where you can save. In this example, 80% of the cost is for what the model **reads**. So shortening the documents helps more than asking for shorter answers. If a model writes long texts, or thinks a lot, it is the other way round.

## Where tokens bite in production

And then there are a few small mistakes that only show up with real texts:

- **Cutting in the wrong place.** If you simply cut after a number of tokens, you may cut a letter or a piece of JSON in half. So cut at the end of a sentence or paragraph, and leave some room.
- **Receiving half a character.** If an answer arrives bit by bit, an emoji can be split in two. Use a decoder that waits for the second half.
- **Random identifiers** such as `a8f3-99b1-4c7e-82d0` split into a dozen tokens and are easy for a model to miscopy by one character. Replace them in the prompt with short local aliases (`doc_1`, `doc_2`) and map them back to real IDs in your own code. You cut token spend *and* avoid a whole class of lookup bugs.
- **Hidden repeated junk**, such as inline base64 images inside pasted HTML or giant minified scripts, can blow through a context window in a single field. Strip boilerplate and binary blobs before you count or send text.

```note pitfall A wrong count can be expensive
Each family of models cuts text in its own way. If you count with the wrong tokenizer, or with "letters divided by 4", you can be far off, above all with code and other languages.

Then somebody pastes in an email with a picture hidden in it as text. Either the request fails, because it is too long. Or it just fits, and an agent sends it again at each step. A question that should cost 5 cents costs 2 dollars. So remove such things first, and set a firm upper limit.
```

```note idea Try to fool your own estimate
Take 20 messy, real texts. Estimate the tokens with "letters divided by 4", and then count them properly. Don't look at the average. Look at the worst one. That shows you how much room you need to leave.
```

## What to remember

- A tokenizer cuts text into frequent pieces, and the model sees only their numbers.
- Rare words, long numbers and many languages need more tokens. They cost more, and leave less room.
- Count with the tokenizer of the model you use. A rule of thumb is for the back of an envelope.
- Instructions, tools, history, documents and the answer share one window. Reserve room for the answer.
- Cut text at sensible borders, and give the model short names instead of long ids.

The model now has a row of numbers. In [the next chapter](#/c/transformers) you see how it works out which of them belong together. To write a complete tokenizer, build [the tokenizer project](#/b/tokenizer).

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
