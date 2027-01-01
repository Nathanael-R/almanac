---
title: Fine-tuning and LoRA
part: Adapting models
minutes: 13
summary: When training beats prompting, what it costs, and how to run a first job without fooling yourself.
book: 7:307-361
terms: finetuning LoRA parameter-efficient adapter when to finetune memory
---
"Can't we simply train the model on our documents?" Somebody will ask you this in your first month. The honest answer is usually no, and sometimes a clear yes. This chapter is about telling the two apart. After that you will see how training works today, and why it costs less than most people think.

After this chapter you can:

- decide whether training is the right tool, or a prompt or a search is
- explain what LoRA does, and why its files are so small
- prepare training examples correctly, and avoid the usual first failure
- run a first training and judge it fairly

You need [clean data](#/c/datasets), [an evaluation](#/c/evaluation), and a rough idea of [how a model is trained](#/c/neural-networks).

## Should you?

**Fine-tuning** means: take a finished model, and continue its training with your own examples. Before you do that, look at what your problem really is:

| Problem | Better first move |
|---|---|
| It does not know our facts | RAG |
| It ignores part of the instructions | Better prompt, examples, stronger model |
| The format is wrong | Structured output |
| The style is never quite right, despite good examples | **Fine-tune** |
| A small cheap model must match a large one on one narrow task | **Fine-tune** |
| The prompt has 8,000 tokens of examples on every call | **Fine-tune** |

The pattern behind the table: fine-tuning teaches **behaviour** well, and **facts** badly. A tone, a format, a way of sorting things can be learned from a few hundred examples. "The notice period is now 14 days" cannot, at least not reliably. And if it becomes 21 days next month, you would have to train again. For facts, use [RAG](#/c/rag).

Remember as well that a trained model is a duty. Every time a better model appears, you have to decide whether to do it all again.

You are ready when you have three things: an evaluation, the score of your best *prompt* on it, and several hundred excellent examples. Without the first two, you will never know whether the training was worth it.

## LoRA

A model with 8 billion weights is a file of 16 GB. If training changed all of them, you would need a lot of expensive memory, and every experiment would leave another 16 GB behind.

**LoRA** has a better idea. It leaves the original weights untouched, and learns only a *correction* beside them. And this correction is stored in a compact way: not as one large table, but as two thin ones that are multiplied with each other.

```lab lora
```

The program makes this visible with a tiny table of 6 × 6 numbers. `W` is the original and stays frozen. `A` and `B` are the two thin tables that are trained. What does the correction look like before any training, if `B` contains only zeros?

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

It is exactly zero. So the model begins precisely as it was, and moves away from there step by step.

36 against 24 weights is not a great saving, because the example is so small. In a real layer the table has 4,096 × 4,096 numbers, which is nearly 17 million. With thin tables of width 16, about 131,000 are enough. That is less than one hundredth.

This has a pleasant consequence. Such a correction, called an **adapter**, is a file of some megabytes. A server can load the large model once and switch between many adapters. And there is **QLoRA**, which also stores the frozen model in 4 bits. With that, you can train a model with 8 billion weights on a single graphics card for gamers.

## What one training example really is

Before you train, you should know what the model gets to see. You write your examples as conversations:

```text What you write
{"messages": [
  {"role": "system", "content": "Sort the message into a queue."},
  {"role": "user", "content": "Where is my parcel?"},
  {"role": "assistant", "content": "{\"queue\": \"delivery\"}"}]}
```

But a model knows no "roles". It knows only [tokens](#/c/tokens) in a row. So the conversation is turned into one long text with special marks. The form of these marks is called the **chat template**, and each model has its own:

```text What the model is trained on (the template varies by model)
<|system|>Sort the message into a queue.<|end|><|user|>Where is my parcel?<|end|><|assistant|>{"queue": "delivery"}<|end|>
                                                                                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                                                                                          only this part is learned
```

Look at the little arrows. The model is only supposed to learn the answer. Two details go wrong here again and again:

- If it learns from the *whole* text, it also learns to write customers' messages.
- If the `<|end|>` at the end is not part of what is learned, it never learns to stop, and goes on talking.

## LoRA's settings

When you start a training, you will be asked for some settings. You do not have to understand them all deeply. Good starting values are known:

| Setting | Meaning | Start with | Change when |
|---|---|---|---|
| `r` (rank) | Width of the added matrices | 16 | Hard task and plenty of data: 32 to 64 |
| `lora_alpha` | Strength. The change is scaled by alpha ÷ r | 2 × r | Rarely. Changing it acts like changing the learning rate |
| target modules | Which layers get adapters | All linear layers | Only to save memory |
| dropout | Against memorising | 0 to 0.05 | Small datasets |
| learning rate | Step size | 1e-4 to 2e-4 | First thing to tune |
| epochs | Passes over the data | 1 to 3 | Watch validation |

The most important is the **rank** `r`. It is the width of the two thin tables, and so decides how much the correction can express. How large does an adapter become with it? The program estimates this for a model with 8 billion weights:

```python run How many weights does the adapter have?
def lora_params(layers, width, r, ff=4):
    per_layer = 4 * (width + width) * r + 2 * (width + ff * width) * r     # attention and feed-forward, roughly
    return layers * per_layer
full = 8e9
for r in (8, 16, 64):
    p = lora_params(32, 4096, r)
    print(f"rank {r:2d}: {p / 1e6:6.1f} million weights, {p / full:.2%} of the model, file about {p * 2 / 1e6:.0f} MB")
```

Even with rank 64, it is less than 2% of the model. With rank 16, the file has about 75 MB. You could send it by email, almost.

If your first result is poor, do not reach for these settings straight away. The cause is nearly always in the data.

## A first training run

With those words you can read a complete training script. You cannot run it here, because it needs a graphics card. But every part is something you have just met:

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

It loads the two files, names the model, and describes the adapter: `r=16` and `lora_alpha=32`, exactly as in the table. Then come three passes through the data, a learning rate, and four examples at a time. `eval_strategy="epoch"` says: after each pass, measure on the validation data. The last line does all the work.

These libraries change quickly. If an argument is not known, look into the documentation of the version you have installed.

## Reading the curves

While it trains, you see two numbers: the loss on the training data, and the loss on examples that it does not train on. Together they tell you what is happening:

- **Both fall:** all is well. Go on.
- **Training falls, validation rises:** the model is learning your examples by heart. That is [overfitting](#/c/machine-learning). Stop earlier, or find more data.
- **Neither moves:** the learning rate is too low, or the format of the data is wrong.
- **It jumps, or shows NaN:** the learning rate is too high, or one example is broken.

But the loss is only a hint. It says how well the model predicts the words of your examples, not whether it does its job. **Your evaluation decides**, in comparison with the prompt.

If a first training goes wrong for no visible reason, look here first:

```note pitfall The chat template
Most failed first runs trace back to format: training text built differently from the text used when serving. Print one fully formatted training example and one real request, and compare them character by character.
```

## Your first run, as a checklist

Here is everything in the right order. Each step prevents a particular kind of wasted day:

1. Measure your best prompt. Write the number down.
2. Print three finished examples *with* the special marks, and read them.
3. Train on only 20 examples, until the loss is almost zero. If that does not succeed, something is broken. Look for it now.
4. Train on everything, with the default settings. Note time and cost.
5. Let the model answer 20 validation cases, and **read** the answers.
6. Run your real evaluation, and a small one with general tasks. Can it still write a normal letter?
7. Compare with the prompt: quality, price and speed.
8. Only now change something. One thing at a time, and usually the data.

Step 3 surprises people. Learning 20 examples by heart is of no use in itself. But if a model cannot even do this, the pipeline has a fault, and you have found it in ten minutes instead of overnight.

And step 8 is where most of the progress lies: look at the failures, and add or repair examples of this kind. This helps far more often than another learning rate.

```note contexttrace Split discipline, LoRA deltas, and honest verdicts
In **Fine-tuning**, `dataset.py` (`bucket` and `split_rows`) hashes each customer ID into a fixed side so new rows never leak past test customers into training, and `trainfile.py` (`inspect_rows`) flags overlap or PII before upload. `lora.py` (`new_adapter` and `train_adapter`) learns only thin low-rank corrections beside frozen weights, while **Neural net**'s `stopping.py` (`best_step`) stops once validation loss climbs past its patience window. Finally, `verdict.py` (`tuning_verdict`) blocks shipping unless the tuned model clears the prompted baseline without regressing general tasks.
```

## How much data?

Would more examples help? You can measure that instead of guessing. Train three times: with 25%, with 50%, and with all of your data. Draw the three results as a line.

If the line is still rising at the end, more data will help, and you know roughly how much. If it has become flat, another thousand examples would be a waste. Then the limit lies elsewhere: in the quality of the examples, in the size of the model, or in the task itself. Perhaps two people would not agree on the right answer either.

## What gets worse

A model that practises one thing for hours forgets some others. After training on tickets, it may write worse summaries, or answer everything in the format of a ticket. Its safety behaviour can get weaker as well, *even with harmless data*. This was a surprise to many people.

So keep a small set of general tasks and a small set of dangerous questions, and run both before and after. If something slips, you can mix a few percent of ordinary conversations into the training. And use the trained model only for the job it was trained for.

## Hosted tuning or your own GPU

Finally, where do you train? There are two ways.

**With a provider:** you upload a file and get the name of a model back. It is simple, with few settings. You usually cannot take the weights with you, and using the model may cost more than the original.

**On your own or a rented machine:** the weights belong to you, and you can change everything. In return you deal with drivers, with memory that runs out, and with [running the model](#/c/self-hosting) afterwards.

Many teams try things out on a rented card, and later use a service.

```note production Managed tuning APIs vs open-weights LoRA stacks
Hosted fine-tuning (OpenAI, Together, Fireworks, Bedrock) gets a first checkpoint live in an hour with zero GPU ops, and serverless multi-LoRA endpoints bill strictly per token instead of charging for idle GPUs. Self-managed pipelines (`Unsloth`, `Axolotl`, or `TRL` served via `vLLM` on Modal, RunPod, or SkyPilot) give full weight ownership, custom loss masking, and lower unit costs, worth the engineering overhead once monthly volume reaches tens of millions of tokens.
```

Whichever you choose, write down beforehand **when you will stop**. For example: "If we are not 5 points better than the prompt after three attempts, we keep the prompt." Otherwise there will always be one more attempt.

## What to remember

- Training teaches behaviour, not facts. For facts, use a search.
- Measure your best prompt first. That is the score to beat.
- LoRA learns a small correction beside the frozen model, a file of some megabytes.
- Print a finished example with all its marks and compare it with a real request.
- After the first run, improve the examples, not the settings.

You needed good answers as examples. What if a large model writes them, or if nobody can say which answer is right, only which is nicer? That is [the next chapter](#/c/distillation-and-preferences). To do all of this yourself, build [the fine-tuning project](#/b/fine-tuning).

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
