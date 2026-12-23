---
title: Attention, by hand
level: Medium
summary: The transformer is the machine inside every current language model. Build its one new idea, attention, and the parts around it, on numbers small enough to check yourself.
teaches: Queries, keys and values, causal masks, positions, transformer blocks, KV cache
milestones: The parts that do the work :: Attention works on numbers you can check | The working program :: A complete GPT runs, slow and fast, and you can size any model
run: python run.py
---
```play Who looks at whom?
select last = tired, wide :: The sentence ends with
check mask = off :: Words may only look back
===
from selfattend import weights
from tinywords import vectors
import view
text = f"the animal did not cross the street because it was too {last}"
ws = text.split(); w = weights(vectors(text), causal=mask)
keep = [1, 6, 8, 11]  # animal, street, it, and the last word
view.grid([[w[i][j] for j in keep] for i in keep], [ws[j] for j in keep], [ws[i] for i in keep], "Each row: where this word looks")
view.say(f"“{last}” looks at the {ws[max((1, 6), key=lambda j: w[11][j])]}. “It” cannot decide yet: only in a second layer, after “{last}” has passed on what it found, would it know. The vectors are hand-made here and learned in a real model.")
```

## Where you meet it

- **Model specifications**: "32 layers, 8 heads, 128k context" describes exactly these parts.
- **Bills and speed**: output tokens cost more than input because of step 5, and prompt caching exists because of it.
- **Serving errors**: "out of memory" on a long prompt is usually the KV cache, not the model.

## If you join a team that uses it

Few people write attention at work. Many must *talk* about it: choosing a model, planning GPU memory, reading why a long prompt is slow. In code you will meet `num_attention_heads`, `hidden_size`, `flash_attention_2` and `max_position_embeddings`. After this project, each of them is a line you wrote.
