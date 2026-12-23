---
title: Tune and serve your own model
level: Expert
time: about 3 weeks
summary: Replace an expensive prompt with a small model you trained, host it, and prove whether it was worth it.
needs: datasets, fine-tuning, distillation-and-preferences, inference, self-hosting
book: 7:307-361; 8:363-403; 9:405-447
terms: finetuning LoRA dataset quantization serving distillation
---
## What you are building

Pick a narrow task from an earlier project, such as sorting support messages or extracting invoices. Train a small open model to do it, serve it, and compare it honestly with the large model.

```flow
Logs and synthetic data -> Clean and filter -> LoRA training -> Evaluate -> Merge and quantize -> Serve with vLLM -> Load test -> Decide
```

## Stage 1: Decide if you should

Write down the present cost, latency and score, the monthly volume, and what a win would look like. Calculate the volume at which training pays off.

**Finished when** you have a number that would make you stop.

## Stage 2: The dataset

Aim for 1,000 to 3,000 examples: real inputs, answers from a strong teacher (check its terms), filtered by code and judge, with a hand-checked sample of 200. Remove duplicates before splitting. Give it a version.

**Finished when** two people agree on at least 95% of the checked sample.

## Stage 3: Baselines

Score the large model, the small model with a prompt, and the small model with examples. Often the last is already close.

**Finished when** you know the gap that training must close.

## Stage 4: Train

Rent one GPU by the hour. Start with 50 examples and confirm that the model can memorise them. If it cannot, your format is broken. Then train on everything, saving checkpoints outside the machine.

```python run Will it finish, and what will it cost?
examples, tokens_each, epochs = 2000, 700, 3
tokens_per_second, gpu_hour = 1500, 2.0      # measure the first in a two-minute trial
hours = examples * tokens_each * epochs / tokens_per_second / 3600
print(f"{hours:.1f} hours, about ${hours * gpu_hour:.2f}. Budget for ten runs: ${hours * gpu_hour * 10:.0f}")
```

**Finished when** the tuned model beats Stage 3 on cases it never saw.

## Stage 5: Shrink and serve

Merge the adapter, quantize, and score again. Serve with vLLM and test with realistic prompt lengths and rising traffic.

**Finished when** you have a graph of throughput against 95th percentile latency, and know your safe operating point.

## Stage 6: Trial and decision

Shadow the large model for a week through the gateway. Send uncertain cases to the large model. Then write one page: quality, cost, latency, effort, and your recommendation.

**Finished when** you would be comfortable recommending "do not ship it" if the numbers say so.

## Every part, and why it exists

| Part | Holds | Rule |
|---|---|---|
| Raw log | Inputs from production, cleaned of personal data | Check that you are allowed to train on it |
| Dataset version | Rows, split, filters used, hash | A model you cannot link to its data cannot be fixed |
| Chat template | How messages become one string | Must be *identical* in training and serving |
| Loss mask | Which tokens count | Only the answer. Otherwise the model learns to write questions |
| Adapter | The small trained matrices | Tens of megabytes. Keep every one that you evaluate |
| Merged, quantized model | What is served | Evaluate *this*, not the adapter before merging |
| Server settings | Memory share, longest context, parallel requests | Part of the version, like the weights |
| Model card | Data, scores, limits, owner | The page you will want in six months |

## Follow one example through training

1. A row: message "Where is my parcel?", answer `{"queue": "delivery"}`.
2. The template turns it into one string, with special tokens around each speaker.
3. The tokenizer turns that into, say, 60 numbers. Eight of them are the answer.
4. The mask hides the other 52. They are read, but earn no loss.
5. The model predicts each answer token from everything before it. The loss is the average surprise over those eight.
6. The gradient flows back, and only the adapter's matrices change.
7. After all epochs, the same row gives low loss. That proves memory, not skill. The unseen cases decide.

If the served model ignores its training, print the exact string at step 2 in both places and compare them character by character. One missing newline is enough.

## Is it worth it?

```python run Break-even, with your own numbers
big_model = 0.0040        # cost per request now
gpu_hour, hours = 2.0, 730
requests_per_second = 6   # what one server holds at your latency target
engineer_days, day_cost = 15, 400
servers = 2               # one can fail

fixed = gpu_hour * hours * servers
capacity = requests_per_second * 3600 * hours * servers
print(f"servers cost ${fixed:,.0f} a month and could hold {capacity:,.0f} requests")
print(f"monthly break-even: {fixed / big_model:,.0f} requests")
for monthly in (100_000, 1_000_000, 5_000_000):
    saving = monthly * big_model - fixed
    back = f"work repaid in {engineer_days * day_cost / saving:.1f} months" if saving > 0 else "never repaid"
    print(f"{monthly:>9,} requests: saves ${saving:>8,.0f} a month, {back}")
```

All of these numbers are examples. Put in yours, then add what is missing: repeating the training when the task changes, and somebody being on call for a GPU server.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Which base model? | The smallest that nearly works with a good prompt | It cannot memorise 50 examples, or the licence forbids your use |
| LoRA rank? | 16 | Loss on unseen cases is stuck high: raise it, after checking the data |
| How many epochs? | 2 to 3, keep the best checkpoint | Loss on unseen cases rises: stop earlier |
| Which quantization? | 8-bit, then try 4-bit | Scores drop on rare or numeric cases first, so look there |
| Your own server or a hosted adapter? | Hosted, if offered | Volume is steady and high, or data may not leave |

## When the numbers move, look here first

- **Loss is perfect, output is nonsense.** Template mismatch, or a wrong end token.
- **Great test score, poor in the trial.** The same or nearly the same cases were in training and test.
- **The server runs out of memory at noon.** Long prompts arrive together. Limit context length and parallel requests.
- **Quality falls slowly over months.** The inputs changed. Compare this month's with the training set.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| Great scores, poor in use | Template differs in serving | Compare the exact strings |
| Forgets how to refuse | Tuning weakened safety | Add refusals to data and tests |
| Fails on new categories | The world changed | Watch input drift, retrain on a schedule |
| Nobody can rebuild it | No record | Save data, code, config and seed |

## Dropped into a system like this at work

Ask: which data trained this version? How does it compare with a prompted current model *today*? What is the GPU's utilisation? How do you retrain, and who last did it?

```quiz
Q: Training on 50 examples does not reduce the loss. What does that suggest?
- You need more data
+ Something in the format or setup is broken
- The model is too small
> Any working setup can memorise 50 examples. If it cannot, more data will not help.
```
