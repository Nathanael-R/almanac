---
title: How foundation models are made
part: Foundations
minutes: 10
summary: Pretraining, instruction tuning, preferences and reasoning, and what each leaves behind.
book: 2:50-88
terms: training data pretraining supervised finetuning preference finetuning RLHF scaling
---
## Four stages

```flow From raw text to assistant
Pretraining | predict the next token on trillions of tokens -> Supervised tuning | copy good example conversations -> Preference tuning | prefer answers people rate higher -> Reasoning training | reward answers that can be checked
```

**Pretraining** costs the most and gives the model its knowledge. The result completes text. Ask it a question and it may reply with three more questions, because that is what often follows a question on the web.

**Supervised fine-tuning** shows it thousands of good conversations, so it learns to answer.

**Preference tuning** compares pairs of answers. RLHF trains a reward model on human choices and optimises against it. DPO skips the reward model and learns from the pairs directly.

**Reasoning training** uses reinforcement learning on problems with checkable answers, such as maths and code. The model learns to spend tokens working before it answers.

## What each stage explains

| Behaviour you will meet | Where it comes from |
|---|---|
| Confident wrong facts | Pretraining rewards plausible text, true or not |
| Knowledge stops at a date | The training data has a cutoff |
| Agrees with a wrong user | Preference tuning rewards pleasing answers |
| Refuses something harmless | Safety tuning generalised too far |
| Weaker in some languages | Little training data for them |
| Better at maths when given time | Reasoning training |

## Size, data and compute

Quality improves smoothly as you increase parameters, data and compute together. A model that is large for its data wastes compute, which is why training sets grew as fast as models did. Parameter count alone tells you little: a newer small model often beats an older large one.

## Reasoning models change how you prompt

Older advice was to add "think step by step". Reasoning models already do that, and many expose an **effort** setting instead. More effort costs tokens and time, and helps most on multi-step problems. For simple extraction, use low effort.

```note dated Knowledge cutoffs and model names
Anything about a specific model in this book will age. Keep one page in your own notes with the current model, price, context size and cutoff for each provider you use, and check it monthly.
```

## Open weights, open source

"Open" can mean the weights are downloadable, or that code and data are published as well, or neither under a licence you can use. Read the licence before building on it. Some restrict company size, use case, or training other models on the output.

## Where the training text comes from

Crawled web pages, books, code, papers, licensed collections, and more and more text written by other models. Most of the work is removal: duplicates, spam, machine-made filler, personal data, unsafe material. Then the mix is chosen: more code gives better reasoning about structure, more languages give wider reach at the expense of depth.

What follows for you:

- A fact that appears thousands of times is remembered well. One that appears twice is remembered badly, and *confidently mixed up* with similar ones. Your company's facts appear zero times.
- Public benchmarks leak into the crawl. A high public score may be partly memory.
- If your product's documentation is public and clear, future models will know it. Some teams write documentation with that in mind.

## Preference tuning, in numbers

```python run How a preference becomes a push
import math
def dpo_loss(chosen_new, rejected_new, chosen_old, rejected_old, beta=0.1):
    """Inputs are log-probabilities of whole answers, under the new and the original model."""
    margin = (chosen_new - chosen_old) - (rejected_new - rejected_old)
    return -math.log(1 / (1 + math.exp(-beta * margin)))

print("nothing changed yet:       ", round(dpo_loss(-40, -38, -40, -38), 3))
print("likes the good answer more:", round(dpo_loss(-32, -46, -40, -38), 3))
print("likes the bad answer more: ", round(dpo_loss(-48, -30, -40, -38), 3))
```

The loss falls when the preferred answer becomes *relatively* more likely than it was in the original model. Comparing with the original stops the model from running away into strange text that merely scores well.

That running away has a name: **reward hacking**. If raters like long answers, answers grow. If tests are the reward, a model may learn to edit the tests. The same will happen to every automatic score that you optimise against, including your own evaluation, so read outputs as well as numbers.

```note contexttrace Chat templates, preference pairs, and reasoning outputs
In **Fine-tuning**, post-training mechanics become concrete Python checks. `dataset.py` (`bucket`, `split_rows`) deduplicates prompts and hashes by customer ID so the same user never leaks across train and test. `chatformat.py` (`training_example`) wraps turns in `<user>` and `<assistant>` markers and masks prompt tokens to `None` so loss scores only assistant replies. `preference.py` pairs `dpo_loss` with `clean_pairs` to filter length-skewed pairs before reward hacking creeps in. In **Prompt lab**, `reasoning.py` (`read_answer`) separates chain-of-thought from the final `Answer:` line.
```

## Reasoning training

The model is given problems with checkable answers. It tries many times, and attempts that end in the right answer are made more likely. Nobody shows it how to reason. Habits such as checking a result and trying another route are rewarded because they work.

Two limits. It transfers best to things like the training problems: maths, code, logic puzzles. Being thorough does not add missing knowledge, so a reasoning model can think for a minute and still invent a citation. Also, visible reasoning is not a dependable record of *why* it answered as it did. Do not use it as an audit trail.

```note pitfall Unfaithful reasoning traces and silent reasoning bills
Two production traps hit teams adopting reasoning models. First, storing visible chain-of-thought as a compliance audit trail fails because models can rationalise a biased or wrong decision after the fact rather than reporting its true cause. Second, leaving `high` reasoning effort enabled on simple routing or extraction turns a 40-token answer into 2,500 hidden thinking tokens billed at output rates, multiplying cost 10× and pushing p95 latency from 1.5 seconds to 20 seconds.
```

## Distilled and small models

A large model's outputs can train a small one. Many "mini" models are made like that, and for narrow tasks they come surprisingly close. They lose rare knowledge and odd cases first, which is exactly where averages do not look. Compare on your hard cases before switching.

## Scale, roughly

| Quantity | Order of magnitude |
|---|---|
| Training text of a large model | Trillions to tens of trillions of tokens |
| A person's lifetime of reading | Hundreds of millions of tokens |
| Supervised examples | Thousands to millions of conversations |
| Your fine-tuning set | Hundreds to thousands |

The last row next to the first explains a common disappointment: fine-tuning on 500 examples changes *behaviour* well and *knowledge* badly. For knowledge, use retrieval.

```note production Prompting and RAG vs fine-tuning in production
Over 80% of production features stay on hosted frontier models with sharp prompts and retrieval rather than custom fine-tuning. Retrieval updates in seconds when a price or policy changes, whereas fine-tuning freezes facts into weights and requires a retraining pipeline. Reach for SFT, DPO, or LoRA only once you have 1,000+ vetted production examples and a measured need: strict domain formatting, sub-200 ms latency, or distilling a high-volume workflow onto a cheaper 8B–32B model.
```

## Judge a new release in an hour

1. Read the notes for what was *removed* or changed: parameters, defaults, tokenizer, prices.
2. Run your evaluation set with the prompts unchanged. That is the floor.
3. Remove old workarounds from the prompt ("think step by step", shouted rules, long format lectures) and run it again. Newer models often do better with less.
4. Try lower and higher effort. Note score, cost and time for each.
5. Read ten answers where old and new disagree.
6. Decide by cost per *successful* task, not by the price per token.

```quiz
Q: Why does a raw pretrained model answer a question badly?
- It lacks knowledge
+ It has learned to continue text, not to help
- It is too small
> The knowledge is there. Instruction tuning teaches the model to use it in response to a request.

Q: A model keeps agreeing when users insist on something false. Which stage most likely encouraged that?
- Pretraining
+ Preference tuning
- Tokenizer training
> People tend to rate agreeable answers highly, and the model learns the habit. Test for it directly.

Q: You fine-tune on 400 question and answer pairs about company policy. It answers in a perfect style, with wrong details. Why?
- The learning rate was too low
+ A small set teaches behaviour well, but facts badly
- The model needs a longer context
> Style repeats in every example, each fact appears once. Fetch facts with retrieval and use tuning for behaviour.

Q: A model optimised for user ratings writes longer and longer answers. What is this called?
- Overfitting to the test set
+ Reward hacking
- Tokenizer drift
> It found what the reward measures instead of what you wanted. Any single score you optimise invites it.
```
