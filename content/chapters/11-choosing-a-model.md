---
title: Choosing a model
part: Working with models
minutes: 12
summary: Turn "which model is best?" into a table you can defend, using your own examples.
book: 4:179-200
terms: model selection benchmarks open source build buy leaderboard
---
"Which model is best?" is the question everybody asks, and it has no answer. Best at what, for how much, and how fast? A model that writes beautiful poems may be a poor choice for reading invoices. In this chapter you replace the question with a table that you can fill in, and defend in front of your boss.

After this chapter you can:

- shorten a long list of models to three, before you test anything
- compare models on your own examples in one afternoon
- calculate what a *finished* task costs, instead of a token
- decide between a provider and your own hardware, and change models without fear

You need the idea of a baseline and of a test set, from [machine learning you still need](#/c/machine-learning).

## Start from requirements

Do not begin with the models. Begin with a sheet of paper, and write down what the job needs:

- **What it must have.** How long are the texts? Does it have to read pictures, or use tools? In which region may the data be processed? What does the licence have to allow?
- **How good it must be.** The share of your own cases that have to come out right.
- **How fast.** The time to the first word, and to the last, for 95 of 100 requests.
- **What it may cost**, for each finished task.

The first point is worth doing first, because it is only yes or no. A model that may not process your data in Europe is out, no matter how clever it is. Most of the list disappears in this way, without a single test. What remains goes through a funnel:

```flow The selection funnel
Hard limits | remove what cannot work -> Public scores | shortlist three to five -> Your own cases | the only ranking that counts -> Live trial | a slice of real traffic
```

The rest of the chapter follows this funnel from left to right.

## Why public benchmarks are not enough

A **benchmark** is a public set of questions with known answers. Every new model comes with a table of them. They are useful for one thing: choosing the three to five models that you test yourself. They cannot make the decision for you, for three reasons:

- **The questions are public**, so they end up in the training data. Part of a high score may be memory.
- **Small differences mean nothing.** With 200 questions, two points more can be pure luck. You calculated that in [the maths chapter](#/c/maths-you-use).
- **They test something else.** The benchmark asks exam questions in physics. You need polite refusals in Portuguese.

## Run a bake-off in one afternoon

Now the only comparison that counts: the same tasks, your tasks, for all candidates.

1. **Take 50 to 100 cases** from your own work, with the right answers. Choose more of the hard ones than you really have, because easy ones do not separate the models.
2. **Pick three to five candidates**: the one you use now, the strongest you could afford, the cheapest that might do, and one from another provider.
3. **Use the same plain prompt for all.** After that, give each an hour of improvement. A prompt that was polished for one model for six months makes every other model look bad.
4. **Write down for each case**: right or wrong, tokens, cost, time to the first word, total time.
5. **Read the cases where the models disagree.** They teach you more than the averages.

You end up with a table like the one in the program below, which has six candidates. Some of them you can cross out at once: if another model is at least as good, as cheap *and* as fast, there is no reason to choose this one. Which of the six do you think will go?

```python run Which candidates are worth considering?
# pass rate, cost per case in cents, 95th percentile seconds
models = {
    "A large":        (0.95, 4.0, 14), "A large, low effort": (0.93, 1.6, 6),
    "A medium":       (0.90, 1.5, 7),  "A small":  (0.79, 0.2, 2),
    "B large":        (0.92, 3.1, 11), "B small":  (0.82, 0.3, 3),
}
def beaten_by(x, y):   # y is at least as good everywhere, and better somewhere
    return y[0] >= x[0] and y[1] <= x[1] and y[2] <= x[2] and y != x

for name, m in models.items():
    better = [n for n, other in models.items() if beaten_by(m, other)]
    print(f"{name:20s} pass {m[0]:.0%} cost {m[1]:.1f}c p95 {m[2]:2d}s ", "beaten by " + better[0] if better else "KEEP")
```

Only "B large" goes. "A large, low effort" is better, cheaper and faster. For each of the others there is some situation in which it is the best choice. This set of survivors is called the **Pareto frontier**.

The table does not say which survivor to take. Your requirements do: **take the cheapest one that is good enough.** If you need 90%, that is "A medium". If 82% will do, it is "B small", at a fifth of the price.

## Read the averages apart

"A medium" passed 90%. Before you choose it, ask: 90% of what?

It may be 98% in English and 60% in Portuguese. If a third of your customers write in Portuguese, the average has just hidden your biggest problem. So divide the results into groups: by language, by length, by kind of customer, by difficulty.

Two models with the same average often have quite different weak spots. And the weak spot may be exactly where your most important customers are.

## Cost per completed task

Providers quote a price per token. Your company pays for something else: for tasks that are *done*. When a model fails, somebody has to repair the result, and that person is expensive.

So add the repairs to the price. The program below has three models. A failure costs $1.50, which is a few minutes of a person's time. Before you run it, guess which model is the cheapest in the end.

```python run Compare on the number that matters
models = {
    "small":  {"cost": 0.002, "success": 0.80},
    "medium": {"cost": 0.010, "success": 0.93},
    "large":  {"cost": 0.040, "success": 0.96},
}
human_fix = 1.50     # cost of a person repairing one failure
for name, m in models.items():
    total = m["cost"] + (1 - m["success"]) * human_fix
    print(f"{name:7s} call ${m['cost']:.3f}   real cost ${total:.3f}")
```

The small model costs a twentieth of the large one per call, and three times as much in the end. The large one wins, although its price list looks frightening.

Now change `human_fix` to 0.01, which is the price of simply trying again by machine. The order turns around, and the small model wins. So the decision does not depend on the models alone. It depends on **what a failure costs you**, and that is a question for your product manager.

## More than one model

Nobody says that one model has to do everything. Large systems use several: a cheap one for sorting, a strong one for difficult answers, and small special ones for search.

It is tempting to begin with that, and to build a **router** which sends each question to the right model. Try something simpler first: the strong model with less effort. In the table above, "A large, low effort" costs less than half of "A large" and is nearly as good. With one model you have one prompt to look after, one cache, and one thing to test.

When you do use several, never write their names into your features:

```note contexttrace Logical model names, failover, and cheap-first cascades
In **LLM gateway**, callers never hardcode provider model IDs. `routing.py` (`candidates`) maps stable purpose names like `fast` or `smart` to ordered real models and filters out any whose context window cannot fit the request plus `max_tokens`. `failover.py` (`make_caller`) walks that list past tripped circuit breakers, while `spending.py` (`admit`, `with_spending`) checks team rate buckets and reserves worst-case budget first. For single-task cost savings, **Sorter**'s `cascade.py` (`cascade`) routes confident items cheaply and escalates only uncertain ones.
```

There is another reason for that, and it concerns even the smallest product:

```note production Expect replacement
Models are retired, often with a few months' notice. Pin an exact version, keep the name in configuration, and own an evaluation set. With those, a migration is a day of work. Without them it is a quarter.
```

## Hosted API or your own weights?

All the models so far were run by somebody else. There are also models whose weights you can download and run yourself. The difference is less about quality than about who does the work:

| | Hosted API | Open weights you run |
|---|---|---|
| Start | Minutes | Weeks |
| Quality ceiling | Usually highest | Closing, varies by task |
| Cost | Per token, falls over time | Per GPU hour, used or idle |
| Data | Contract and region terms | Stays with you |
| Version changes | On their schedule | On yours |
| You are on call for | Your app | Your app and the GPUs |

Good reasons for running your own are strict rules about data, a large and steady amount of work, a small model that you have trained yourself, or a place without internet. "It will be cheaper" is only a good reason if you have done the calculation in the next section.

## Total cost of running your own

People compare the price of a graphics card per hour with the bill from the provider, and stop there. These four things belong in the calculation as well:

- **Empty hours.** At night you have a tenth of the traffic. The card costs the same.
- **Spare machines.** One may fail, and at noon there is a peak. You need more than the average.
- **People.** Somebody installs, updates and gets up at night. A quarter of an engineer can cost more than the model.
- **Standing still.** Hosted models get better every few months without you doing anything. Yours stays as it is.

On the other side there are real advantages. The price is the same every month, nobody limits how much you ask, the data never leaves, and no version changes without you. For some companies that is worth a lot. Only write both columns down before you decide. [Self-hosting](#/c/self-hosting) shows how to do it.

## Reading a licence and a contract

This part is dull, and it is the part that can stop your project a week before it starts. So do it early.

**If you download the weights**, read in the licence: May you use it commercially? Is there a limit on the size of the company, or the number of users? Which uses are forbidden? May you train another model on its output? Do you have to name the model?

**If you use a provider**, look in the contract: Is your data used for training? (In business plans normally not, but check.) How long is it kept? Who may look at it, for example when abuse is suspected? In which region is it processed? How long before a model is switched off do they tell you? What happens when the service is down?

Write the answers onto one page for each provider. Every security review asks for exactly this, and you will be the only one who has it ready.

## A migration that does not hurt

Whatever you choose today, you will replace it, perhaps in a few months. A new model is better, or the old one is switched off. Treat that as a normal event, and do it in steps:

```flow
Run new model on the eval set -> Fix the prompt, remove old workarounds -> Shadow live traffic | compare, show nobody -> 5% of users -> Everyone -> Keep the old one ready for two weeks
```

In the third step (**shadow**), real questions go to both models, and users see only the answer of the old one. So you find out how the new one does in real life, without any risk.

Your test cases will not catch everything. Look at these as well: the number of tokens (another tokenizer means other limits and other costs), default settings that have changed, settings that have disappeared, length and tone, how it uses tools, and how often it declines. Adjust your alarms too, because "normal" has moved.

```note pitfall Floating model aliases cause silent regressions without a deploy
Pointing production at a floating alias like `-latest` lets the provider swap weights, tokenizers, refusal boundaries, or formatting habits underneath live traffic with zero commits in your repository. Teams routinely wake up to a 15% drop in extraction accuracy, broken tool calls, or a 2× token bill while their own deploy log is completely empty. Always pin exact dated snapshots in configuration and promote new snapshots through your evaluation set like any other code release.
```

## What to remember

- Start with what the job needs. The yes-or-no questions remove most models without a test.
- Public benchmarks make the shortlist. Your own cases make the decision.
- Compare the cost of a finished task, including the repairs. A cheap model that fails often is expensive.
- Take the cheapest model that is good enough, and look at the groups behind the average.
- Pin the exact version, keep the name in the configuration, and expect to change it.

In step 3 of the bake-off you were told to use "the same plain prompt". What makes a prompt good is [the next chapter](#/c/prompting). To route between several models, build [the gateway](#/b/llm-gateway).

```quiz
Q: A new model tops a public leaderboard. What is your next step?
- Switch production to it
+ Run it on your own evaluation set
- Ignore it
> Public results suggest candidates. Your own cases show whether it is better at your job.

Q: Which situation most favours self-hosting?
- A prototype with ten users
+ Steady high volume with strict data location rules
- Traffic that spikes once a week
> Steady load keeps GPUs busy, and data rules may rule out hosted options. Spiky, low traffic leaves paid hardware idle.

Q: Model X scores 91% at 3 cents and 9 seconds. Model Y scores 92% at 2 cents and 7 seconds. When should you choose X?
- When quality matters most
+ On these three numbers, never
- When traffic is high
> Y is at least as good on every axis, so X is off the frontier. Only something not in the table, such as region or licence, could justify it.

Q: In a bake-off your current model wins easily. What might have made it unfair?
+ The prompt was tuned on the current model for months
- The cases were too hard
- The temperature was the same
> Give every candidate a plain prompt and an equal, limited tuning effort before comparing.
```
