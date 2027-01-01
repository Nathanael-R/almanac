---
title: Tune and serve your own model
level: Expert
time: about 3 weeks
summary: Replace an expensive prompt with a small model you trained, host it, and prove whether it was worth it.
needs: datasets, fine-tuning, distillation-and-preferences, inference, self-hosting
book: 7:307-361; 8:363-403; 9:405-447
terms: finetuning LoRA dataset quantization serving distillation
---
Your message sorter sends a page of instructions and ten examples to a large model, a million times a month, to get back one word. It works, and it costs 4,000 dollars. A small model of your own could perhaps do this for much less. Or it could cost three weeks and be worse. How do you find out which?

When you have finished, you can:

- calculate, before you start, whether training can pay
- build a clean dataset, train a small model on it, and run it
- compare it fairly with the prompt that it is meant to replace
- recommend "do not ship it" if the numbers say so

Build [Fine-tune a model](#/b/fine-tuning) and [A model server](#/b/inference-server) in the app first. Here a real model is trained on a rented GPU. The theory is in [datasets](#/c/datasets), [fine-tuning](#/c/fine-tuning), [distillation](#/c/distillation-and-preferences), [inference](#/c/inference) and [hosting your own model](#/c/self-hosting).

## What you are building

Choose a narrow task from an earlier project, such as sorting support messages or reading invoices. You train a small open model to do it, serve it, and compare it honestly with the large one.

```flow
Logs and synthetic data -> Clean and filter -> LoRA training -> Evaluate -> Merge and quantize -> Serve with vLLM -> Load test -> Decide
```

The training is one box of eight. Most of the work is before it, in the data, and after it, in finding out whether it helped. The last box, "Decide", is the real product of these three weeks.

## Follow one example through training

What actually happens to a single example? Take the message "Where is my parcel?", with the right answer `{"queue": "delivery"}`.

1. This pair is one row in your dataset.
2. A template turns it into one string, with special tokens around each speaker.
3. The tokenizer turns the string into, say, 60 numbers. Eight of them are the answer.
4. A mask hides the other 52. The model reads them, but is not graded on them.
5. The model predicts each token of the answer from everything before it. The **loss** is its average surprise over those eight.
6. The correction flows back, and only the small added matrices change. They are called the **adapter**, and the method is LoRA.
7. After all rounds, the same row gives a low loss. That proves memory, not skill. The cases it has never seen decide.

Step 2 is where most failed projects fail. If the served model ignores its training, print the exact string in both places and compare them letter by letter. One missing line break is enough.

## Every part, and why it exists

In half a year somebody will ask how this model was made, and that somebody may be you. Everything in this table has to be kept for that day.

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

## How the stages connect

Each stage can end the project, and that is intended. It is cheaper to stop in stage 1 than in stage 6.

1. **Decide.** You know which result would be worth the effort.
2. **The dataset.** You have examples you can trust.
3. **Baselines.** You know how good a prompt alone is.
4. **Train.** The small model learns the task.
5. **Shrink and serve.** It answers real requests, at a known speed.
6. **Trial and decision.** You compare it on real traffic, and say yes or no.

Stage 3 is the one that people like to skip. Then they are proud of 93%, and never learn that the small model with five examples in its prompt had 92%.

## Is it worth it?

Begin with arithmetic, because it costs nothing. Your own server costs the same whether it is busy or idle, while the large model costs money for each request. So there is a number of requests per month above which the server wins.

The program uses invented prices: 0.004 dollars per request now, and two servers at 2 dollars per hour each, so that one may fail. How many requests a month do you need before it pays?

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

About 730,000. With 100,000 requests you would *lose* 2,520 dollars every month. With one million you save 1,080, and the three weeks of work are paid back after 5.6 months. Only with five million does it become an easy decision.

Put in your own numbers. Then add what is missing here: repeating the training when the task changes, and somebody who gets up at night when a GPU server fails.

## Stage 1: Decide if you should

Now write that calculation down for your real task, together with the other reasons that may exist. Cost is only one of them. Perhaps you need a shorter delay, or the data may not leave your building.

1. Write down the present cost, delay and score, and the number of requests per month.
2. Write down what a win looks like, with numbers: "at least as good, and half the price".
3. Calculate the break-even point.
4. Ask what else could reach the goal. A shorter prompt, a cache or a smaller ready-made model may do it by Friday.

**Finished when** you have a number that would make you stop.

## Stage 2: The dataset

The numbers say that it is worth a try. From now on, the quality of your model is decided by its examples. It will learn your mistakes as faithfully as everything else.

1. Collect 1,000 to 3,000 real inputs. Remove personal data, and check that you are allowed to train on them.
2. Let a strong model write the answers. It is called the teacher. Check its terms of use first, because some forbid this.
3. Filter the answers with code and a judge.
4. Check a sample of 200 by hand, with a second person.
5. Remove duplicates *before* you split the data into training and test. Otherwise the same message is in both, and the test is worthless.
6. Give the dataset a version number, and never change a version.

**Finished when** two people agree on at least 95% of the checked sample.

## Stage 3: Baselines

You have a fair test now. Use it before you train anything, so that you know what the training has to beat.

1. Score the large model with your present prompt. This is what you want to replace.
2. Score the small model with the same prompt.
3. Score the small model with a few good examples in the prompt.
4. Write all three in one table, with the cost and the delay.

Often the third is already close to the first. Then you can stop here, with a good result after one week.

**Finished when** you know the gap that training must close.

## Stage 4: Train

There is a gap, and it is worth closing. Rent one GPU by the hour. Before the big run, make two small tests.

The first is about time and money. Measure in a two-minute trial how many tokens per second your setup handles, and put that into this calculation:

```python run Will it finish, and what will it cost?
examples, tokens_each, epochs = 2000, 700, 3
tokens_per_second, gpu_hour = 1500, 2.0      # measure the first in a two-minute trial
hours = examples * tokens_each * epochs / tokens_per_second / 3600
print(f"{hours:.1f} hours, about ${hours * gpu_hour:.2f}. Budget for ten runs: ${hours * gpu_hour * 10:.0f}")
```

With these numbers, a run takes less than an hour and costs about 1.50 dollars. So the GPU is not the expensive part. Your time is.

The second test is about the setup:

1. Train on only 50 examples, and check that the model can learn them by heart. If it cannot, your format is broken, and more data will not help.
2. Then train on everything.
3. Save checkpoints outside the rented machine, since it can disappear.
4. Keep the version with the best score on *unseen* cases. That is not always the last one.

**Finished when** the tuned model beats Stage 3 on cases it never saw.

## Stage 5: Shrink and serve

You have a large base model and a small adapter that belongs to it. For daily use you want one model that is small and quick.

1. Merge the adapter into the base model.
2. Quantize it: store each number with fewer bits. It needs less memory and becomes faster, and it loses a little accuracy.
3. Score it again. *This* is the model that people will use, so this is the one that you have to test.
4. Serve it with vLLM, using exactly the same template as in training.
5. Send realistic prompts, and increase the traffic until the answers become slow.

**Finished when** you have a graph of throughput against 95th percentile latency, and know your safe operating point.

## Stage 6: Trial and decision

Your model is good on your test and quick on your server. What about real messages, next week? Let it prove itself where a mistake does no harm.

1. Let it run in the shadow for a week. Your [gateway](#/p/llm-gateway) sends each request to both models. People see only the answer of the large one.
2. Read the cases where the two disagree. Sometimes the small one is right.
3. Send uncertain cases to the large model, and count how many there are. They change your calculation.
4. Write one page: quality, cost, delay, effort, and your recommendation.

You have invested three weeks, and you would like the answer to be yes. That is exactly why you wrote down the stopping number in stage 1. Read it again now.

**Finished when** you would be comfortable recommending "do not ship it" if the numbers say so.

## Decisions you will have to defend

There are hundreds of settings, and most of them hardly matter. These five do. Change one at a time, and only for the reason in the last column.

| Question | Start with | Change when |
|---|---|---|
| Which base model? | The smallest that nearly works with a good prompt | It cannot memorise 50 examples, or the licence forbids your use |
| LoRA rank? | 16 | Loss on unseen cases is stuck high: raise it, after checking the data |
| How many epochs? | 2 to 3, keep the best checkpoint | Loss on unseen cases rises: stop earlier |
| Which quantization? | 8-bit, then try 4-bit | Scores drop on rare or numeric cases first, so look there |
| Your own server or a hosted adapter? | Hosted, if offered | Volume is steady and high, or data may not leave |

## When the numbers move, look here first

Training rarely fails with an error message. It ends normally, and the model is strange. These four patterns explain most of it, and only one of them has to do with the training itself.

- **Loss is perfect, output is nonsense.** Template mismatch, or a wrong end token.
- **Great test score, poor in the trial.** The same or nearly the same cases were in training and test.
- **The server runs out of memory at noon.** Long prompts arrive together. Limit context length and parallel requests.
- **Quality falls slowly over months.** The inputs changed. Compare this month's with the training set.

## What breaks in production

A model of your own needs care, like a garden. Nobody else will update it, and nobody else will notice that it has become worse.

| Failure | Why | Defence |
|---|---|---|
| Great scores, poor in use | Template differs in serving | Compare the exact strings |
| Forgets how to refuse | Tuning weakened safety | Add refusals to data and tests |
| Fails on new categories | The world changed | Watch input drift, retrain on a schedule |
| Nobody can rebuild it | No record | Save data, code, config and seed |

## Dropped into a system like this at work

There is already a tuned model, and the person who made it has left. Ask:

- Which data trained this version?
- How does it compare with a current model and a good prompt *today*?
- How busy is the GPU?
- How do you retrain it, and who last did it?

The second question is the most interesting one. Ready-made models improve every few months, and a tuned model from last year may have lost its advantage without anyone noticing.

## What to remember

- Calculate the break-even point first, and write down what would make you stop.
- The dataset decides the quality. Remove duplicates before you split it.
- Compare with a good prompt, not with nothing.
- If the model cannot learn 50 examples by heart, the setup is broken.
- Test the model that you serve, with the same template as in training.

Now you have built every part on its own. The last brief puts them into one product, for several companies, and then breaks it on purpose: [A multi-tenant AI platform](#/p/capstone).

```quiz
Q: Training on 50 examples does not reduce the loss. What does that suggest?
- You need more data
+ Something in the format or setup is broken
- The model is too small
> Any working setup can memorise 50 examples. If it cannot, more data will not help.
```
