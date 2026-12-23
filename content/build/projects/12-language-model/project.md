---
title: A tiny language model
level: Small
summary: "Predict the next word" is the whole trick behind ChatGPT. Build a model that does it by counting, then control how it picks. The dials are the same ones you set in every API call.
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

## Where you meet it

- **`temperature`, `top_p` and `max_tokens`** in API calls are the dials you build here. Some new models no longer accept the first two and take an "effort" setting instead.
- **Autocomplete** on phones and in editors is this idea with a better model.
- **"Why did it say something different this time?"** is a support question you can answer after step 2.
- **Log-probabilities**, where a provider offers them, are used to spot unsure answers.

## If you join a team that uses it

Search the code for `temperature`. If it is set in twelve places to seven values, nobody chose it. Ask what the task is: extraction and classification want the most likely answer, writing wants variety. And ask whether tests expect identical text, because they will fail at random.
