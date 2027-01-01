---
title: Tokens
part: Foundations
minutes: 14
summary: The unit you are billed in, limited by, and occasionally betrayed by.
book: 1:2-8; 2:51-56
terms: token tokenization vocabulary language model multilingual
---
A neural network calculates with numbers. A question about your annual leave is not a number. So before anything else happens, the text is cut into pieces, and every piece gets a number. These pieces are called **tokens**. They sound like a technical detail, and they decide what you pay, how much a model can read, and why it cannot count the letters in "strawberry".

After this chapter you can:

- explain how a tokenizer learns its pieces, and train one
- predict which texts are expensive, and why
- plan the token budget of a request, and estimate its price in your head
- avoid the bugs that appear when text is cut in the wrong place

You need Python with loops and dictionaries for the exercise. The rest is arithmetic.

## Text goes in as numbers

Language models never actually see letters, spaces, or words. Before your prompt ever reaches the first layer of a neural network, a **tokenizer** slices the string into chunks called tokens from a fixed vocabulary (often 50,000 to 200,000 entries) and hands the model their integer IDs.

Subword tokens exist because the two obvious alternatives both fail in practice. Using whole words blows up the vocabulary on typos, compound words, URLs, and code identifiers, leaving the model blind to anything new. Using single characters keeps the vocabulary tiny, but makes every document four or five times longer, which slows attention to a crawl. Subwords sit in the sweet spot: common English words become a single token, while unfamiliar words split into reusable pieces. In English prose one token averages roughly three quarters of a word, though that ratio shifts quickly on code, JSON, or other languages. Type a few things into the lab below and see where the cuts fall: your name, a long number, a piece of JSON, a sentence in another language. Which of them needs the most tokens for its length?

```lab tokenizer
```

## How the pieces are chosen

Who decided that "ing" is a piece and "gni" is not? Nobody. The pieces are counted out of a large amount of text.

The most common way to build that vocabulary is **byte-pair encoding (BPE)**. The algorithm is surprisingly down-to-earth: start by breaking every word in a huge training corpus into individual characters, find the adjacent pair of pieces that appears most often, and merge them into a single new piece. Repeat tens of thousands of times until you hit your target vocabulary size.

Here is a small example. The words are `low` (5 times), `new` (6 times) and `newer` (3 times). The pair `e w` appears in `new` and in `newer`, 9 times in all. So does `n e`, and no pair is more frequent. A tie goes to the one that comes first in the alphabet, so `ew` becomes a piece. In the next round `n` and `ew` stand side by side 9 times, and become `new`.

Because merges follow frequency, the vocabulary mirrors whatever was common in the training text. Everyday English words like `the` or `running` quickly collapse into one token, while rare product codes, medical terms, or under-represented languages remain broken into small fragments. Try writing a single merge step below; it is the exact engine inside real tokenizers.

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

Put the single-step merge from the exercise inside a loop and you have the complete BPE algorithm. The program below does twelve merges on a tiny text. The `_` marks the end of a word, so that the `st` at the end of "newest" is not the same piece as the `st` in "stop". Afterwards, `encode` cuts up three words. Two of them were not in the text at all. What do you expect to happen to them?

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

Production tokenizers push this one step further by starting from raw UTF-8 **bytes** instead of characters. Because there are only 256 possible bytes, any script, emoji, mathematical symbol, or mangled file can be represented without crashing. The trade-off is that a character outside the tokenizer's high-frequency merges may expand into two, three, or four byte tokens on its own.

## What tokens explain

Once you remember that a model reads token IDs rather than characters, half a dozen famous LLM quirks stop looking like magic flaws and start making total mechanical sense:

- **Spelling and counting letters** are surprisingly hard because the model receives `"strawberry"` as two or three opaque integer IDs, not ten individual letters.
- **Arithmetic on long numbers** wobbles because digits get grouped arbitrarily (`123456` might become `123` and `456`, or `12`, `345`, and `6`). Whenever exact maths matters, hand the model a calculator or code tool instead of hoping it aligns columns in its head.
- **Some languages cost far more.** Because training corpora skew heavily towards English and a few major languages, the exact same sentence in Yoruba, Burmese, or Amharic can take three to five times as many tokens. That means higher bills, slower responses, and much less effective context room for those users.
- **Trailing spaces and odd whitespace** shift token boundaries in subtle ways. `"apple"` and `" apple"` are usually different tokens altogether, which is why messy prompt templates occasionally change model behaviour.
- **JSON and code** burn a surprising share of tokens on repeated keys, quotes, and indentation. When passing large tables into a prompt, a clean compact format like CSV or Markdown often saves both money and context space.

## Special tokens

If a model only ever reads a flat stream of integers, how does it know where your system instructions end, where the user's message begins, or when a tool returned data? Through **special tokens**: reserved vocabulary entries that never come from ordinary text and act like structural punctuation for the conversation.

Two practical lessons follow directly from this:

- **User text must never be able to produce special tokens.** Hosted APIs escape or separate roles for you, so you rarely have to worry there. If you self-host an open model and assemble prompt strings yourself, make sure a user typing `<|im_end|>` is encoded as harmless plain characters rather than a real control token that ends the turn early.
- **Every model expects its own chat template.** Formatting messages with the wrong special tokens rarely throws a tidy error; instead, the model starts giving strangely degraded, rambling, or off-format answers. Always use the model's official tokenizer template rather than hand-rolling role headers.

## Count, do not guess

All of this makes the number of tokens hard to guess from the length of a text.

A character-count rule of thumb is fine for a rough napkin estimate, but dangerous in production code. Every model family ships its own tokenizer, and even a new generation from the same provider can change its vocabulary and shift token counts by 15% or more. Never estimate one provider's bill or truncation limit using another provider's tokenizer library. Use the provider's own counting endpoint or official tokenizer before you send oversized inputs.

```python Counting with the provider
import anthropic
client = anthropic.Anthropic()
n = client.messages.count_tokens(
    model="claude-opus-5-6",
    messages=[{"role": "user", "content": open("handbook.txt").read()}],
)
print(n.input_tokens)
```

```note production Local tokenizers vs provider count APIs
Calling a provider's `count_tokens` endpoint on every request adds 50–150 ms of network latency before generation even starts. In production, use a fast local check on the hot path (`tiktoken` for OpenAI, Hugging Face's Rust `tokenizers` for open models, or a conservative `len(text) / 2.5` byte guard for fast rejection) and reserve the provider's exact count endpoint for prompts sitting near the context ceiling, multimodal inputs (images and PDFs), and offline billing audits.
```

```note contexttrace Words are not tokens
Whether you are trimming conversation history in a **Chat client**, building a BPE **Tokenizer**, or sizing RAG chunks in **ContextTrace**, capping text by `len(text.split())` works only on plain English prose. Once a user pastes URLs, stack traces, part numbers, or dense JSON, a single whitespace-delimited string can split into dozens of subword tokens, blowing past a context window or causing an embedding API to truncate the tail. Count with the target model's real tokenizer (or a conservative byte guard) at every ingestion and history-trimming boundary.
```

## A token budget for one request

Once you can count tokens, you can plan with them.

Modern context windows sound enormous on paper, yet real production prompts fill them much faster than teams expect. The crucial mental model is that the context window is one shared pool for *everything*: system instructions, tool schemas, retrieved documents, chat history, the new question, and the tokens the model needs to think and reply.

| Part | Example budget |
|---|---|
| System instructions | 1,200 |
| Tool definitions | 2,500 |
| Retrieved passages | 5 × 500 = 2,500 |
| Conversation so far | up to 6,000 |
| The question | 300 |
| Reserved for thinking and the answer | 4,000 |

Tool definitions catch almost every team off guard: twenty tools with chatty descriptions and nested JSON schemas get billed and processed on *every single turn*, whether the model calls any of them or not. Print a breakdown like this for your own system once early on. Nearly every time you do, you discover a bloated chunk of context nobody remembers adding, and trimming it immediately improves both speed and cost.

## Price arithmetic you should do in your head

API pricing is quoted per million tokens, and output tokens almost always cost three to five times more than input tokens. You should be able to estimate a feature's daily bill in ten seconds without opening a spreadsheet. At $4 per million input tokens and $20 per million output tokens, a single request with 10,000 input tokens and 500 output tokens costs `$0.04 + $0.01 = $0.05`. Multiply that by 20,000 calls a day and you are spending $1,000 a day.

That quick split tells you immediately where optimisation effort pays off. In this RAG-style example, *input* accounts for 80% of the bill, so trimming noisy context or enabling prompt caching cuts costs far more than asking the model for shorter replies. In a long-form drafting or deep-reasoning assistant, output dominates instead and the priority flips.

## Where tokens bite in production

Even after you get budgeting right, token boundaries have a habit of causing quiet, annoying bugs once messy real-world traffic arrives:

- **Cutting text blindly at a token limit** can slice a multi-byte UTF-8 character or a JSON object right in half, producing broken text or invalid syntax. Always truncate at natural record, paragraph, or sentence boundaries with margin to spare.
- **Streaming responses** can split a multi-byte character or emoji across two network chunks. Always feed streamed bytes through an incremental decoder that holds incomplete sequences until the next chunk arrives.
- **Random identifiers** such as `a8f3-99b1-4c7e-82d0` split into a dozen tokens and are easy for a model to miscopy by one character. Replace them in the prompt with short local aliases (`doc_1`, `doc_2`) and map them back to real IDs in your own code. You cut token spend *and* avoid a whole class of lookup bugs.
- **Hidden repeated junk**, such as inline base64 images inside pasted HTML or giant minified scripts, can blow through a context window in a single field. Strip boilerplate and binary blobs before you count or send text.

```note pitfall Wrong tokenizer plus unstripped blobs blows limits and bills
Estimating Claude or Gemini prompts with `tiktoken` or a flat `chars / 4` rule can undercount non-English prose, dense JSON, or code by 30% to 300%. One user pasting an email with an inline base64 logo or a giant CSV then sails past your guard and triggers a hard `400` context-length outage, or, if it barely fits inside an agent loop, gets resent on every turn and turns a $0.05 ticket into a $2.00 spike. Strip binary blobs and enforce hard input caps before calling the API.
```

```note idea Try to fool your own estimate
Grab 20 messy real inputs from your domain. Estimate each one's token count as characters ÷ 4, then check the real count with your provider. Pay attention to the worst ratio, not the average: that worst-case multiplier is the safety margin your truncation guards actually need.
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
