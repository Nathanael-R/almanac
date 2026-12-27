---
title: Fine-tune a model
level: Expert
summary: Adapt the model's weights directly instead of stuffing ever-longer instructions into the prompt. Launching a training job takes one line; getting real gains depends on clean splits, loss masking, LoRA adapters, preference tuning, and honest before-and-after proof.
teaches: Data leakage, chat templates, loss masking, LoRA, preference training, before and after
milestones: The parts that do the work :: You can prepare data, train and judge | The working program :: Every model is registered, and going back takes one command
run: python run.py
brief: tune-and-serve
---
```play LoRA in one picture
look :: How few numbers are enough? Compare the count with the full table.
pick rank = 2:2, 1:1, 4:4, 8:8 :: Rank
range steps = 0 400 10 200 :: Training steps
===
from lora import new_adapter, train_adapter, apply_adapter, count_parameters
from target import WANTED, FROZEN
import view
a = train_adapter(new_adapter(8, 8, rank), FROZEN, WANTED, steps)
now = apply_adapter(FROZEN, a)
err = sum((x - y) ** 2 for r, s in zip(now, WANTED) for x, y in zip(r, s)) ** .5
start = sum((x - y) ** 2 for r, s in zip(FROZEN, WANTED) for x, y in zip(r, s)) ** .5
view.bars([("Before", 1, "100%"), ("After", err / start, f"{err / start:.0%}", "good" if err / start < .2 else "bad")], "Distance from what we want")
view.figures([("Numbers trained", count_parameters(8, 8, rank)), ("In the full matrix", 64)])
view.say("On this tiny matrix LoRA saves little. On a real 4096 × 4096 matrix, rank 8 trains 0.4% of the numbers.")
```

## Where you see this in real products

Fine-tuning is rarely step one, yet at high scale or on specialized tasks it unlocks speed, cost, and behavioral consistency that prompting alone cannot match:

- **High-volume structured style or formatting.** When you run millions of calls a month with a 2,000-token prompt full of strict house-style rules, baking those conventions into the weights cuts input costs and tightens adherence.
- **Model [[distillation]].** The single most practical reason teams fine-tune today is teaching a small, fast, inexpensive model to mimic a frontier model's outputs on one well-defined task, slashing both latency and unit economics.
- **Everyday tooling.** In practice you will work with Hugging Face `trl` and `peft`, Unsloth, Axolotl, or a provider's managed fine-tuning API, all running the exact data preparation, chat-template, and adapter mechanics you implement here.

## What to look for on an engineering team

Before kicking off any fine-tune, ask one grounding question: **what did our best prompt score on the exact same held-out test set?** If nobody has measured a strong prompted baseline, or if the training and test splits were never checked for data leakage, fine-tuning started too early. Also inspect where the curated training dataset lives and whether the entire run is reproducible. Next year's base model will make today's checkpoint obsolete, while a clean, well-labeled dataset compounds in value across every generation of models.

## Production stack, trade-offs, and what blows up

The pure-Python LoRA loop you build here trains a tiny matrix by hand; production teams run **LoRA/QLoRA** and **DPO/GRPO** via **Unsloth**, **Axolotl**, **Hugging Face TRL**, or managed fine-tuning APIs (**OpenAI**, **Together**, **Fireworks**, **Vertex AI**), tracking datasets and runs in **Weights & Biases** or **MLflow**. Always weigh fine-tuning against **RAG + prompt caching**: prompting adapts to daily policy shifts with zero GPU ops, while fine-tuning pays off for sub-200 ms latency, high-volume distillation, or strict formatting conventions.

- **Train/test data leakage and chat-template mismatch:** Evaluating on near-duplicates (or serving with a slightly different template than training used) yields glowing offline scores that collapse in live traffic.
- **Catastrophic forgetting of safety and edge cases:** Narrowly tuning on happy-path tickets strips away refusal behavior and general reasoning, causing bizarre failures on out-of-distribution inputs.
- **Training without versioned datasets:** Losing track of which cleaned snapshot built a winning adapter makes retraining impossible when the base model is deprecated six months later.
