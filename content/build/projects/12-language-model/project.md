---
title: A tiny language model
level: Small
summary: Predicting the next word is the core trick behind every modern language model. Build a tiny model that learns purely by counting, then wire up the exact sampling controls you pass to real LLM APIs.
teaches: Next-token prediction, softmax, temperature, top-p, perplexity
milestones: The parts that do the work :: It learns from text and writes some | The working program :: You train it on any file, save it and let it write
run: python run.py
---
```play Let it write
look :: Every word is picked from what usually follows the last ones. Nothing else happens.
text start = the cat :: Start with
pick temperature = 0:Always the likeliest, 0.7:A little freedom, 2:Wild :: How it picks
pick seed = 3:First try, 4:Second try, 5:Third try :: Try
===
from counts import learn
from generate import write
from corpus import WORDS
import view, random
model = learn(WORDS)
view.say(write(model, start.split() or ["the"], 14, temperature, 1.0, random.Random(seed)))
```

## Where you see this in real products

Even though frontier models use deep neural networks instead of count tables, the decoding loop at the very end (turning scores into the next chosen token) works the same way everywhere:

- **API parameters.** Settings like `temperature`, `top_p`, and `max_tokens` are the exact knobs you build here. (Some newer reasoning models replace the first two with an "effort" dial, though sampling still runs underneath.)
- **Predictive typing and code completion.** Phone keyboards and editor autocomplete both rank candidate next tokens from your recent context.
- **Non-deterministic replies.** When someone asks why an assistant answered differently to the same prompt twice, you can explain sampling clearly.
- **Confidence estimation.** When a provider returns token log-probabilities, teams use them to flag uncertain classifications or surprising text.

## What to look for on an engineering team

Search a codebase for `temperature`. If it appears in a dozen files set to seven different numbers, nobody chose those values deliberately. Match the setting to the job: extraction and classification want low temperature for reliability, while drafting benefits from variety. Also check whether tests assert on exact output strings. Even at `temperature=0`, floating-point quirks across hardware can make strict string comparisons flake.

## Production stack, trade-offs, and what blows up

The pure-Python count table and sampler you build here expose the exact decoding loop that runs at the tip of every frontier model; in production, teams serve neural weights through engines like `vLLM`, `SGLang`, `TensorRT-LLM`, or managed APIs (`OpenAI`, `Anthropic`, `Gemini`). The trade-off is control versus operational burden: hosted APIs give you instant scaling and frontier reasoning with zero GPU ops, while self-hosting lets you pin exact model versions, inspect full logprobs, enforce grammar-constrained decoding (`Outlines`/`xgrammar`), and keep sensitive data in-VPC.

- **Leaving `max_tokens` uncapped on high-temperature or looping prompts:** a degenerate repetition spiral burns through the full output window, blowing up per-request latency and token bills.
- **Assuming `temperature=0` guarantees deterministic outputs:** GPU batching and floating-point non-associativity still produce occasional flips, causing brittle exact-match assertions and downstream parsers to fail unpredictably.
- **Raising `temperature` or `top_p` on structured tasks:** one rare tail token breaks JSON syntax or invents a non-existent enum value, triggering silent fallback paths or retry storms.
