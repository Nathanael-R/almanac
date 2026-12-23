---
title: What an AI engineer does
part: Foundations
minutes: 13
summary: The work, the layers it sits on, and how to tell whether a problem needs AI at all.
book: 1:2-46
terms: AI engineering foundation models application stack use case evaluation planning
---
## The job in one paragraph

An AI engineer builds products on top of models that somebody else usually trained. You choose a model, give it the right information, connect it to tools, measure whether it works, and keep it working when real people use it. Traditional software gives the same output for the same input. Here the central component is probabilistic, so most of the skill is in building reliable systems around an unreliable part.

```flow Where the work sits
Application | prompts, context, tools, interface, evaluation -> Model development | fine-tuning, datasets, inference optimisation -> Infrastructure | GPUs, serving, monitoring
```

Most jobs live in the first layer and borrow from the other two. This book follows the same order.

## How it differs from its neighbours

| Role | Starts from | Spends the day on |
|---|---|---|
| ML engineer | Data | Features, training, model quality |
| AI engineer | A capable model | Context, evaluation, product behaviour |
| Full-stack engineer | A specification | Interfaces, services, data |
| ML platform engineer | A workload | Throughput, cost, reliability |

The biggest shift is the order of work. In classic ML you collect data, train, then build a product. With foundation models you can build the product first, learn whether anyone wants it, and only then invest in data or custom models.

## Should this use AI?

Ask these before writing a prompt.

1. **Would a rule work?** If you can write the logic in an afternoon, do that. It is cheaper, faster and testable.
2. **What does a mistake cost?** A bad film suggestion costs nothing. A wrong dosage can kill someone. The cost sets how much checking you need.
3. **Can someone verify the answer cheaply?** Drafting an email is easy to check. Summarising a 300-page contract is not, unless you show sources.
4. **How good is good enough?** Write the number down now. "Resolves 40% of tickets with under 1% harmful answers" is a target. "Works well" is not.

```note idea Crawl, walk, run
Start with the model suggesting and a person deciding. Move to acting with approval, then acting alone inside narrow limits. Each step is earned with measurements, not confidence.
```

## The demo gap

A weekend gets you to a demo that works 80% of the time. Going from 80% to 95% often takes months, because each remaining failure is different. Plan for it, and tell stakeholders early.

```lab compounding
```

## Where this shows up at work

Someone will ask "can AI do this?" in a meeting. A good answer names the task, the acceptable error, how you would measure it, and the simplest version you could ship in two weeks. The first project, an invoice extractor, practises exactly that.

```note contexttrace Your own head start
You already built the application layer of a retrieval system: upload, storage, chunking, embedding, search and an evaluation script. What is missing is answer generation, a trustworthy evaluation set and everything that happens after launch. Project 3 finishes it.
```

## The life of one feature

Follow a feature from idea to retirement. Every later chapter is a zoom into one of these steps.

1. **Frame.** "Support answers take 9 hours. We want half of the simple questions answered in a minute, with fewer than 1 in 200 answers wrong in a way that costs money."
2. **Collect cases.** Fifty real questions with the answers your best colleague would give. This happens before any prompt.
3. **Baseline.** One prompt, one model, no retrieval. Score it. Now you know what the clever parts must beat.
4. **Improve in the cheapest order.** Better instructions, then better context, then tools, then a different model, and training last.
5. **Contain.** Decide what happens when it is wrong, slow, unavailable or attacked.
6. **Release small.** Your own team, then 1% of users, then more, with a switch to turn it off.
7. **Watch.** Cost, speed, errors, and a sample of real answers read by a person every week.
8. **Feed back.** Bad answers become new cases in step 2. This loop, not the first version, is what separates good products from demos.
9. **Retire or replace.** Models are withdrawn and needs change. Because of step 2, changing a model is a day of testing instead of a leap of faith.

## Choose the smallest thing that works

| Level | What it is | Typical use | New risk you take on |
|---|---|---|---|
| 0. Rules | Ordinary code | Fixed formats, clear logic | None |
| 1. One call | Prompt in, answer out | Classify, extract, rewrite | Wrong answers |
| 2. Call with context | Retrieval or data added | Questions on your documents | Wrong or leaked context |
| 3. Fixed chain | Several calls in an order you wrote | Extract, check, summarise | Errors that build up |
| 4. Agent | The model chooses the next step | Open tasks with unknown steps | Unbounded cost and actions |
| 5. Several agents | Agents that brief each other | Broad parallel research | All of the above, multiplied |

Go up a level only when a measurement shows the present one cannot reach the target. In reviews, "why isn't this one level lower?" is the most useful question you can ask.

## Put a price on it before you build

```python run Is the feature worth having?
tickets = 8000                 # a month
handled_alone = 0.35           # share the assistant finishes without a person
minutes_saved, person_hour = 6, 18.0
cost_per_ticket = 0.03         # model calls, for every ticket
bad_rate, cost_of_bad = 0.01, 40.0   # wrong answers among those handled alone

saved = tickets * handled_alone * minutes_saved / 60 * person_hour
model = tickets * cost_per_ticket
harm = tickets * handled_alone * bad_rate * cost_of_bad
print(f"saved ${saved:,.0f}  model ${model:,.0f}  mistakes ${harm:,.0f}  net ${saved - model - harm:,.0f}")

for bad in (0.005, 0.02, 0.05):
    print(f"if {bad:.1%} are bad: net ${saved - model - tickets * handled_alone * bad * cost_of_bad:,.0f}")
```

The model bill is the smallest number here, and mistakes move the result far more. This is common. Teams that spend a month making calls cheaper before measuring the error rate are working on the wrong line.

## Who you work with

- **Product** owns the target. Help them to state it as a rate, not a wish.
- **Domain experts** decide what a correct answer is. Get two hours a week from one, from the start. This is often the real bottleneck.
- **Security and legal** want to know which data goes where, who can see it, and how it is deleted. Bring a diagram and they become allies.
- **Data and platform teams** own what your retrieval depends on. Their schema change is your outage.

```note pitfall Three ways these projects fail
**No owner for quality:** everyone likes the demo and nobody reads outputs. **Solving the interesting problem:** weeks on agents when search was broken. **Launch as the finish line:** no budget or person for the months after, when quality is actually won.
```

```quiz
Q: A team wants to route support emails into four fixed folders using keywords their customers always include. What should you suggest first?
- Fine-tune a small model
- Prompt a large model with examples
+ Write rules, and measure how often they fail
> If the keywords really are always there, rules are cheaper and predictable. The failure rate tells you whether a model is worth adding.

Q: Which part of a foundation-model product usually comes before collecting a large dataset?
+ A working product that tests demand
- A custom-trained model
- A GPU cluster
> Because the model already works for many tasks, you can test the product idea first and invest in data once you know it matters.

Q: Your one-call classifier reaches the target. A colleague proposes an agent so it is "future-proof". What is the best reply?
- Agree, agents are the direction of the industry
+ Keep the single call until a measured need appears
- Build both and compare for a quarter
> Each level adds failure modes, cost and testing work. Move up when a measurement says the current level cannot reach the goal.

Q: What should exist before the first serious prompt?
+ A set of real cases with agreed answers
- A vector database
- A fine-tuning budget
> Without cases you cannot tell an improvement from a change.
```
