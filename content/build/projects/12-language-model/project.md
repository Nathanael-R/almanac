---
title: A tiny language model
level: Small
summary: Every chatbot is built on one question: which token comes next? Build a small model that answers it by counting, make it write text, and learn what the settings temperature and top-p really do.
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

## What you will build

A [[language-model]] that learns from a text and then writes sentences of its own. It is tiny, and it learns by counting instead of with a neural network. But the part that turns its predictions into text is the same one that runs in every chatbot.

## Before you start

You need the Python from **Your first program**. The **Tokenizer** project explains why models work with tokens. To keep things readable, one token here is simply one word.

## How the lessons connect

1. **Predict.** You count which word follows which, and turn the counts into probabilities (lesson 1).
2. **Choose.** A model gives probabilities, but text needs a decision. Temperature and top-p steer that decision (lessons 2 and 3).
3. **Write.** You repeat predict and choose, and text appears (lesson 4).
4. **Judge.** You measure with one number how good the model is (lesson 5).
5. **A better model as a tool.** You let it look back further than one word, and train it on files of your own (lessons 6 and 7).

## Why this matters at work

- **Settings.** `temperature`, `top_p` and `max_tokens` in a model API are the things you build here.
- **Different answers to the same question.** After this project you can explain to anyone why that happens.
- **How sure is the model?** Some providers return the probability of each token. Teams use it to find doubtful answers.

## In production

Real models predict with a neural network with billions of numbers, run by software such as `vLLM` or `SGLang`, or behind an API from OpenAI, Anthropic or Google. Look for `temperature` in the code of your team. If you find seven different values in twelve files, nobody chose them on purpose. Extracting data calls for a low value. Drafting text can use more variety. Some newer reasoning models replace the setting with an "effort" level.

What goes wrong most often:

- **No limit on the length.** A model that starts repeating itself writes until the maximum, and you pay for all of it.
- **Trusting `temperature=0` to be exact.** Answers can still differ now and then, so a test that compares whole sentences will fail at random.
- **High temperature for structured data.** One unlikely token is enough to break a JSON answer.
