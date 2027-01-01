---
title: Tokenizer from scratch
level: Small
summary: A language model never sees letters or words. It only sees numbers, called tokens. You build the program that makes them, as it is done for GPT and Llama. Then you use it to work out what a request costs, and if it fits.
teaches: Tokens, UTF-8, byte pair encoding, special tokens, token budgets
milestones: The parts that do the work :: You can turn any text into numbers and back | The working program :: You train, save and use your own tokenizer from the command line
run: python run.py
---
```play Your tokenizer
text words = The manager approved my token request. 👋 :: Type anything
===
from encoder import encode
from trainer import train
from decoder import build_vocab
from corpus import TEXT
import view
merges = train(TEXT, 256 + 120)
vocab = build_vocab(merges)
ids = encode(words, merges)
view.tokens([vocab[i].decode("utf-8", "replace") for i in ids])
view.figures([("Tokens", len(ids)), ("Bytes", len(words.encode())), ("Characters", len(words))])
```

## What you will build

A [[tokenizer]]: a program that turns text into numbers for a language model, and turns the model's numbers back into text. You train it on a text, save it in a file, and use it from the command line.

## Before you start

You should be comfortable with functions, loops, lists, dictionaries and classes in Python. If not, do **Your first program** first. You need no knowledge of AI.

## How the lessons connect

1. **Text as numbers.** Every text can be written as bytes, but that gives far too many of them (lesson 1).
2. **Shorter by merging.** You find pairs that often stand together and give each its own number. Doing that repeatedly is called training (lessons 2 and 3).
3. **There and back.** You apply the learned rules to new text, and turn numbers into text again (lessons 4 and 5).
4. **Using it with a model.** You mark who is speaking in a chat, and work out cost and length before you send anything (lessons 6 and 7).
5. **A finished tool.** You make training fast, put everything in one object, and add commands (lessons 8 to 10).

## Why this matters at work

- **Price and speed.** Providers charge per token, for what you send and for what you get back.
- **Limits.** A "200,000 token context window" or a limit of tokens per minute is counted in tokens, not in words.
- **Splitting documents.** Search systems cut documents into passages, and the models behind them accept only so many tokens at once.
- **Fine-tuning.** Training data has to be prepared with exactly the tokenizer the model was made with.

## In production

Teams rarely write their own tokenizer. They use `tiktoken`, `sentencepiece` or Hugging Face `tokenizers`, which do the same as yours but in Rust or C++, and therefore much faster. Look for a file called `tokenizer.json`. Two questions are worth asking in a new team: *does our token counter belong to the model we call?* and *do we count before we send?*

What goes wrong most often:

- **The model was changed, the tokenizer was not.** All counts are off, and long documents suddenly fail with `context_length_exceeded`.
- **Text is cut by characters.** A cut in the middle of an emoji leaves a broken character, and a cut in the middle of a sentence confuses the model.
- **The beginning of the prompt changes on every call.** Providers can reuse work for a beginning they have seen before. One different token at the front makes that impossible.
