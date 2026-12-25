---
title: Fine-tuning and LoRA
part: Adapting models
minutes: 16
summary: When training beats prompting, what it costs, and how to run a first job without fooling yourself.
book: 7:307-361
terms: finetuning LoRA parameter-efficient adapter when to finetune memory
---
## Should you?

| Problem | Better first move |
|---|---|
| It does not know our facts | RAG |
| It ignores part of the instructions | Better prompt, examples, stronger model |
| The format is wrong | Structured output |
| The style is never quite right, despite good examples | **Fine-tune** |
| A small cheap model must match a large one on one narrow task | **Fine-tune** |
| The prompt has 8,000 tokens of examples on every call | **Fine-tune** |

Fine-tuning teaches **behaviour** well and **facts** badly. It also creates a duty: whenever a better base model appears, you must decide whether to train again.

You are ready when you have an evaluation set, a prompted baseline with a score, and several hundred excellent examples.

## LoRA

Full fine-tuning updates every weight. LoRA freezes the model and trains a thin pair of matrices beside selected layers. The result is a file of megabytes instead of gigabytes, and one server can hold the base model once and switch between many adapters.

```lab lora
```

QLoRA loads the frozen model in 4 bits, so an 8B model can be trained on one consumer GPU.

```python run What LoRA adds
import random
random.seed(0)
d, r = 6, 2
matmul = lambda A, B: [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]
W = [[random.gauss(0, 1) for _ in range(d)] for _ in range(d)]     # frozen
A = [[random.gauss(0, .1) for _ in range(d)] for _ in range(r)]    # trained, r x d
B = [[0.0] * r for _ in range(d)]                                  # trained, starts at zero
print("change before training:", max(abs(x) for row in matmul(B, A) for x in row))
print("full weights:", d * d, " LoRA weights:", 2 * d * r)
```

`B` starts at zero, so the model begins exactly as it was.

## A first training run

```python With Hugging Face TRL and PEFT
from datasets import load_dataset
from peft import LoraConfig
from trl import SFTConfig, SFTTrainer

data = load_dataset("json", data_files={"train": "train.jsonl", "test": "valid.jsonl"})
trainer = SFTTrainer(
    model="your-org/base-model-8b-instruct",
    train_dataset=data["train"], eval_dataset=data["test"],     # {"messages": [...]} per line
    peft_config=LoraConfig(r=16, lora_alpha=32, target_modules="all-linear", task_type="CAUSAL_LM"),
    args=SFTConfig(output_dir="out", num_train_epochs=3, learning_rate=2e-4,
                   per_device_train_batch_size=4, eval_strategy="epoch"),
)
trainer.train()
```

These libraries change quickly, so check argument names against the version you install.

## Reading the curves

- Training loss falls, validation loss falls: continue.
- Training falls, validation rises: overfitting. Stop earlier, use fewer epochs or more data.
- Neither moves: the learning rate is too low or the data format is wrong.
- Loss jumps or becomes NaN: the learning rate is too high or an example is broken.

Loss is only a hint. **The decision comes from your task's evaluation set**, compared with the prompted baseline, along with a check that general abilities did not get worse.

```note pitfall The chat template
Most failed first runs trace back to format: training text built differently from the text used when serving. Print one fully formatted training example and one real request, and compare them character by character.
```

## What one training example really is

```text What you write
{"messages": [
  {"role": "system", "content": "Sort the message into a queue."},
  {"role": "user", "content": "Where is my parcel?"},
  {"role": "assistant", "content": "{\"queue\": \"delivery\"}"}]}
```

```text What the model is trained on (the template varies by model)
<|system|>Sort the message into a queue.<|end|><|user|>Where is my parcel?<|end|><|assistant|>{"queue": "delivery"}<|end|>
                                                                                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                                                                                          only this part is learned
```

Two details break many first attempts. If the loss covers everything, the model learns to write *customer messages*. And if the final `<|end|>` is not learned, the model never stops talking.

## LoRA's settings

| Setting | Meaning | Start with | Change when |
|---|---|---|---|
| `r` (rank) | Width of the added matrices | 16 | Hard task and plenty of data: 32 to 64 |
| `lora_alpha` | Strength. The change is scaled by alpha ÷ r | 2 × r | Rarely. Changing it acts like changing the learning rate |
| target modules | Which layers get adapters | All linear layers | Only to save memory |
| dropout | Against memorising | 0 to 0.05 | Small datasets |
| learning rate | Step size | 1e-4 to 2e-4 | First thing to tune |
| epochs | Passes over the data | 1 to 3 | Watch validation |

```python run How many weights does the adapter have?
def lora_params(layers, width, r, ff=4):
    per_layer = 4 * (width + width) * r + 2 * (width + ff * width) * r     # attention and feed-forward, roughly
    return layers * per_layer
full = 8e9
for r in (8, 16, 64):
    p = lora_params(32, 4096, r)
    print(f"rank {r:2d}: {p / 1e6:6.1f} million weights, {p / full:.2%} of the model, file about {p * 2 / 1e6:.0f} MB")
```

## Your first run, as a checklist

1. Score the prompted baseline. Write it down.
2. Print three formatted examples, *including* special tokens. Read them.
3. Train on 20 examples until the loss is almost zero. If that fails, stop: something is broken.
4. Train on everything with default settings. Note time and cost.
5. Generate answers for 20 validation cases and **read** them.
6. Run the real evaluation set, and a small set of general tasks (did it forget how to write a normal sentence?).
7. Compare with the baseline, on quality, cost and speed.
8. Only now change something: one thing at a time, and usually the data.

Step 8 deserves stress. After the first run, nine improvements out of ten come from looking at failures and fixing or adding examples like them, not from the settings.

```note contexttrace Split discipline, LoRA deltas, and honest verdicts
In **Fine-tuning**, `dataset.py` (`bucket` and `split_rows`) hashes each customer ID into a fixed side so new rows never leak past test customers into training, and `trainfile.py` (`inspect_rows`) flags overlap or PII before upload. `lora.py` (`new_adapter` and `train_adapter`) learns only thin low-rank corrections beside frozen weights, while **Neural net**'s `stopping.py` (`best_step`) stops once validation loss climbs past its patience window. Finally, `verdict.py` (`tuning_verdict`) blocks shipping unless the tuned model clears the prompted baseline without regressing general tasks.
```

## How much data?

Train on 25%, 50% and 100% of your data and draw the three scores. Still climbing at the end? More data will help. Flat? Then the quality of the data, the model or the task definition is the limit, and another thousand examples will be wasted.

## What gets worse

Training on a narrow task makes a model forget some general ability. Safety behaviour can weaken too, even with harmless data. So keep a small regression set for both, mix in a few percent of general conversations if needed, and use the tuned model only for its own task.

## Hosted tuning or your own GPU

Hosted: upload a file, get a model name. Easy, few settings, you cannot take the weights with you, and tokens from tuned models may cost more. Your own: full control and the weights are yours, together with drivers, memory errors and serving. Many teams learn on a rented GPU and run on a hosted service.

```note production Managed tuning APIs vs open-weights LoRA stacks
Hosted fine-tuning (OpenAI, Together, Fireworks, Bedrock) gets a first checkpoint live in an hour with zero GPU ops, and serverless multi-LoRA endpoints bill strictly per token instead of charging for idle GPUs. Self-managed pipelines (`Unsloth`, `Axolotl`, or `TRL` served via `vLLM` on Modal, RunPod, or SkyPilot) give full weight ownership, custom loss masking, and lower unit costs — worth the engineering overhead once monthly volume reaches tens of millions of tokens.
```

Before either, write down **when you will stop**: "If we do not beat the prompted small model by 5 points after three runs, we keep the prompt."

```quiz
Q: The assistant gives outdated prices. Should you fine-tune on the new price list?
- Yes
+ No, retrieve prices or look them up with a tool
- Only with LoRA
> Facts that change belong outside the weights. You would have to train again for each new price.

Q: Why does LoRA start with one matrix at zero?
+ So training begins from the original model's behaviour
- To save memory
- To speed up inference
> The product of the two matrices is zero at first, so nothing changes until learning begins.

Q: After training, the model answers well and then goes on inventing further user messages. What was wrong?
+ The end-of-turn token was not part of what it learned
- The rank was too low
- Too few epochs
> It never learned to stop. Check the formatted text and the loss mask.

Q: Scores with 25%, 50% and 100% of the data are 81, 82 and 82. What next?
- Collect ten times more data
+ Look at the failures and the quality of the labels
- Train for more epochs
> The curve is flat, so quantity is not the limit.
```
