---
title: Tokenizer from scratch
level: Small
summary: A language model never sees letters or words. A tokenizer turns text into numbers first. Build the same kind GPT and Llama use, and cost, limits and odd mistakes stop being mysterious.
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

## Where you meet it

- **Every bill.** Providers charge per token, input and output separately.
- **Every limit.** A context window of 200,000 is counted in tokens, and so are rate limits.
- **Every chunker.** Text for search is cut to a number of tokens, because the embedding model has a limit too.
- **Every fine-tune.** The training file must use the model's own tokenizer and special tokens.

## If you join a team that uses it

Look for `tiktoken`, `sentencepiece`, `tokenizer.json`, or `AutoTokenizer`. Nobody writes their own for production. The questions to ask are: *which model's tokenizer is this*, and *do we count before we send?* Counting with the wrong one is a common cause of "context length exceeded" on a few long documents.
