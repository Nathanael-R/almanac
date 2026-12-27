---
title: Tokenizer from scratch
level: Small
summary: Language models never actually read letters or words. They read integer IDs produced by a tokenizer. Build the same byte-pair encoder used inside GPT and Llama, and token bills, context limits, and strange model blind spots immediately click into place.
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

## Where you see this in real products

Once you know how text gets sliced into tokens, a surprising number of everyday AI engineering details suddenly make sense:

- **API bills and latency.** Model providers meter both input and output in tokens, and languages or formats that split into more pieces (like non-Latin scripts, URLs, or dense JSON) cost more and run slower.
- **Context windows and rate limits.** A "200k context window" or a "tokens-per-minute" quota is counted in tokens, not words or characters, so a single pasted log file can burn through your budget faster than expected.
- **Document chunking for search.** Every embedding model has a hard token ceiling, which is why retrieval pipelines slice documents by token count rather than character length.
- **Fine-tuning pipelines.** Training data has to be encoded with the exact tokenizer and special control tokens the base model was pretrained with, or the model cannot tell where a user turn ends and an assistant turn begins.

## What to look for on an engineering team

In production codebases, teams rarely maintain a custom tokenizer: you will usually see `tiktoken`, `sentencepiece`, `tokenizer.json`, or Hugging Face's `AutoTokenizer`. When you join a team, two questions save hours of debugging: *does our token counter match the exact model we are calling*, and *do we count tokens before sending the request?* Estimating with the wrong tokenizer (or using a rough word-count heuristic) is one of the most common reasons long customer documents crash in production with a "context length exceeded" error.

## Production stack, trade-offs, and what blows up

The pure-Python byte-pair encoder you build here is clear enough to trace line by line, but far too slow for live traffic; production stacks run compiled Rust or C++ implementations such as `tiktoken`, Hugging Face `tokenizers`, or `SentencePiece`. The trade-off is throughput and exactness versus portability: native tokenizers encode megabytes per second and match provider billing to the exact integer, whereas lightweight JS/Python approximations or character heuristics are easier to bundle in edge runtimes but drift wildly on code, JSON, and non-Latin scripts.

- **Swapping models without swapping the tokenizer:** token budgets, chunk boundaries, and rate-limit pre-checks silently drift off by 20–40%, causing sudden `context_length_exceeded` 400s on long documents.
- **Mutating the prompt prefix or control tokens between calls:** changing even a single leading token invalidates provider prompt caching, multiplying input costs and time-to-first-token across every turn.
- **Slicing strings by character or byte instead of tokens:** splitting mid-UTF-8 sequence corrupts emoji and multilingual text, while splitting mid-word degrades retrieval quality and fine-tuning loss.
