---
title: What an AI engineer does
part: Foundations
minutes: 14
summary: The work, the layers it sits on, and how to tell whether a problem needs AI at all.
book: 1:2-46
terms: AI engineering foundation models application stack use case evaluation planning
---
This is the first chapter, so it starts with the question behind all the others: what is the job? You may have built a chatbot in an evening and wondered why companies pay people to do this full time. The answer is in what happens after that evening.

After this chapter you can:

- explain which part of an AI product is yours, and which part somebody else trained
- decide whether a problem needs AI at all, with four questions
- pick the simplest design that can work, and estimate whether it is worth building

Nothing here needs mathematics or experience with AI. One short program does some arithmetic, and you can run it without understanding every line.

## The job in one paragraph

An AI engineer builds real products on top of models that somebody else usually trained. Most days are spent choosing the right model for the task, feeding it clean and relevant context, wiring it to tools and data, measuring whether its answers actually hold up, and keeping the whole thing reliable once real people start poking at it.

That last part is where the mental shift happens. Traditional software is deterministic: give it the same input twice and you expect the same output twice. Here the component at the centre of your product is probabilistic, which means it can be brilliant on ninety-five inputs and bizarre on the ninety-sixth. Most of the craft of AI engineering is building dependable, testable systems around a component that will occasionally surprise you.

```flow Where the work sits
Application | prompts, context, tools, interface, evaluation -> Model development | fine-tuning, datasets, inference optimisation -> Infrastructure | GPUs, serving, monitoring
```

Most AI engineering jobs live in the first layer and borrow from the other two when scale, latency, or domain accuracy demands it. You do not need to train models from scratch to build great AI products, just as you do not need to write a database engine to build a great web service. This book follows that same order: start where the product lives, then go deeper as the problem earns it.

## How it differs from its neighbours

Job titles in this space overlap constantly, and two companies can use the same title for completely different day-to-day work. Still, it helps to see where AI engineering sits beside the roles it borrows from most.

| Role | Starts from | Spends the day on |
|---|---|---|
| ML engineer | Data | Features, training, model quality |
| AI engineer | A capable model | Context, evaluation, product behaviour |
| Full-stack engineer | A specification | Interfaces, services, data |
| ML platform engineer | A workload | Throughput, cost, reliability |

The biggest shift is the order of work. In classic machine learning you spend months collecting and labelling data, training a model, and tuning metrics before you ever put a feature in front of users. If nobody wants the feature, all of that work is sunk.

With foundation models you can flip the sequence: start with an off-the-shelf model, ship a working product to learn whether it genuinely helps people, and collect real usage data along the way. Only once the product proves its value do you invest in curated datasets, custom fine-tuning, or specialised infrastructure. Teams that skip straight to training custom models before validating the product usually end up with an impressive model solving the wrong problem.

## Should this use AI?

Because a language model can produce a plausible reply to almost anything, it is dangerously easy to reach for one first. Before you write a single prompt, slow down and run through four practical questions. They will save you from building a slow, expensive, unpredictable version of something that wanted twenty lines of ordinary code.

1. **Would a rule work?** If you can express the logic cleanly in an afternoon, write the code instead. Rules are cheaper to run, orders of magnitude faster, easy to debug, and completely predictable when edge cases change.
2. **What does a mistake cost?** A bad film recommendation costs almost nothing; a wrong medical dosage or an incorrect wire transfer can be catastrophic. The cost of an error sets the bar for how much verification, guardrailing, and human oversight you have to build.
3. **Can someone verify the answer cheaply?** Drafting a short customer email is easy for a person to scan and approve in five seconds. Summarising a 300-page contract is not, unless your interface links every claim back to the exact clause so a reviewer can check it without reading the whole document.
4. **How good is good enough?** Write a concrete number down before you build. "Resolves 40% of tier-one tickets with under 1% harmful answers" gives the whole team a shared finish line. "Works well" guarantees endless arguments later.

```note idea Crawl, walk, run
Start with the model suggesting and a person deciding. Once your measurements earn trust, move to acting with approval, and only then to acting alone inside narrow, well-monitored limits. Every step of autonomy should be earned with data, not optimism.
```

## Choose the smallest thing that works

Suppose the four questions say yes: this problem needs a model. The next decision is how much machinery to put around it.

Every step up in architectural complexity buys you capability, but it also buys you new failure modes, higher latency, trickier debugging, and harder testing. Engineers love building agents, yet a surprising number of production problems are solved best by a single well-crafted call or plain code.

| Level | What it is | Typical use | New risk you take on |
|---|---|---|---|
| 0. Rules | Ordinary code | Fixed formats, clear logic | None |
| 1. One call | Prompt in, answer out | Classify, extract, rewrite | Wrong answers |
| 2. Call with context | Retrieval or data added | Questions on your documents | Wrong or leaked context |
| 3. Fixed chain | Several calls in an order you wrote | Extract, check, summarise | Errors that build up |
| 4. Agent | The model chooses the next step | Open tasks with unknown steps | Unbounded cost and actions |
| 5. Several agents | Agents that brief each other | Broad parallel research | All of the above, multiplied |

Move up a level only when your measurements prove the current level cannot reach the target. In design reviews, "Why isn't this one level lower?" is often the sharpest and kindest question you can ask. It keeps the team focused on user outcomes instead of accidental complexity.

```note production Thin SDKs vs heavy frameworks
Most production teams start with the provider's official SDK, plain Python or TypeScript, and their existing Postgres database. Heavy orchestration frameworks (LangChain, LlamaIndex, CrewAI) speed up early demos, yet their abstractions often hide the exact prompt, complicate retries, and lag behind new provider features. Reach for a heavier layer only when a specific need earns it (such as durable multi-step workflows (Temporal, LangGraph) or dedicated tracing platforms) rather than adopting a framework on day one.
```

## Put a price on it before you build

You now have a design in mind. One question is left before anybody writes code: is it worth the money?

Before you spend weeks tuning prompts or debating models, run a ten-line estimate of whether the feature makes sense economically. Most teams only price the API tokens and forget to price the mistakes, which is where the real money usually lives.

The program below takes a help desk with 8,000 tickets a month, where the assistant finishes 35% alone. Before you run it, guess which of the three amounts is the largest: the time saved, the bill for the model, or the damage from wrong answers.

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

Look closely at those numbers. The model bill is the smallest line on the sheet, while even a small shift in the mistake rate swings the entire business case from profitable to underwater. That pattern repeats across almost every industry. Teams that spend a month shaving 30% off their token bill before measuring and reducing their error rate are optimising the wrong line entirely.

## The demo gap

The sums above assume an assistant that is wrong in 1% of cases. Reaching such a number is the hard part of the job, and it is where most plans go wrong.

Almost everyone who builds with language models runs into the same emotional trap. In a single weekend you can wire up a prototype that handles eight out of ten examples beautifully, and everyone in the room walks away convinced you are a week from launch.

Going from 80% to 95% often takes months, not days. The first 80% is the happy path that modern models already handle out of the box. The remaining 15% is a long tail of messy inputs, ambiguous business rules, contradictory documents, and subtle edge cases where every failure has a different root cause. Plan for that gap from day one, and set expectations with stakeholders before the demo makes everything look effortless.

There is a second reason why the gap is so wide. When a workflow chains several model calls, the errors multiply. If each step is right 95% of the time, two steps are right 90% of the time, and ten steps only 60%. Move the sliders below, and see how good each step must be before a long chain is any use:

```lab compounding
```

## The life of one feature

So how do people cross that gap? By working in a fixed order, in which measuring comes before improving.

It is easy to think of an AI feature as a prompt wrapped in an API endpoint. In practice, most of the real engineering happens before the first prompt and after the first release. Step through the lifecycle below: nearly every later chapter and project zooms into one of these stages:

```flow From idea to durable feature
Frame | pick a real problem and a measurable bar -> Collect cases | gather 50 real examples first -> Baseline | one prompt, one model, scored -> Improve | prompt, then context, then tools, then model -> Contain & ship | guardrails, 1% rollout, kill switch -> Watch & feed back | read live traces, turn failures into tests
```

1. **Frame & collect cases first.** Anchor to a concrete bar (*"Resolve 50% of simple tickets in under a minute with < 0.5% costly errors"*) and collect 50 real examples with domain-expert answers before writing a single prompt.
2. **Baseline, then improve in the cheapest order.** Score one plain prompt first so every fancier idea has to prove itself. Fix instructions first, then context/retrieval, then tools, then a stronger model, and fine-tuning last.
3. **Contain, roll out small, and close the loop.** Decide what happens when the model is wrong, slow, or attacked; roll out behind a kill switch (team → 1% → wider); read real outputs weekly and turn every failure into a new test case. Because you have that eval set, swapping in a newer model six months later takes an afternoon instead of a leap of faith.

## Who you work with

Shipping an AI feature is rarely a solo backend job. Because quality depends on human judgement and your prompts depend on data owned elsewhere in the company, the people around you can make or break the project early.

- **Product** owns the target. Help them state it as a measurable rate with a clear error tolerance, not a vague wish like "make support smarter".
- **Domain experts** are the people who actually know what a right answer looks like. Secure two hours a week with one of them from the very start; access to domain judgement is often the true bottleneck, not engineering headcount.
- **Security and legal** need to know which data leaves the building, who can see it, how long it is kept, and how it gets deleted. Bring a clean data-flow diagram to the first meeting and they turn from blockers into strong allies.
- **Data and platform teams** own the pipelines, permissions, and tables your retrieval relies on. Their unannounced schema change is your silent outage, so stay close to them.

```note pitfall Three ways these projects fail
**No owner for quality:** everyone celebrates the demo and nobody reads live outputs once it ships. **Solving the interesting problem:** the team spends weeks polishing an agent loop when basic search was returning the wrong documents. **Launch as the finish line:** there is no time or owner budgeted for the months after release, which is where real product quality is actually won.
```

## Where this shows up at work

Here is the whole chapter in a single conversation. Sooner or later someone will turn to you in a meeting and ask, "Can AI do this?" Saying an enthusiastic "yes" signs you up for the demo gap; saying "it depends" without structure leaves everyone stuck.

A strong engineering answer reframes the question in four concrete pieces: what the exact task is, what error rate the business can tolerate, how you would measure quality on real examples, and what the smallest useful version you could ship in two weeks looks like. That shifts the conversation from hype to engineering. The first project in this book, an invoice extractor, practises that exact habit from start to finish.

```note contexttrace How this whole workshop connects
Theory sticks when you build with it. Across Almanac's 32 hands-on projects you will move up that exact stack, from a rule-based help desk and an **Invoice extractor**, to **Tokenizer**, **Vector database**, and **RAG (ContextTrace)**, all the way to **Coding agent**, **Agent harness**, **LLM gateway**, **Support desk**, **Inference server**, and **Monitoring**.
```

## What to remember

- You build **around** a model that somebody else trained. The craft is making a dependable product from a part that is sometimes wrong.
- Ask first whether a rule would do. Then ask what a mistake costs, who can check the answer, and how good is good enough.
- Start at the lowest level that can work, and move up only when a measurement says so.
- The price of mistakes is usually larger than the price of the model.
- Collect real cases before you write the first prompt. They tell you whether a change is an improvement.

Next comes [the engineering you stand on](#/c/python-and-services): the ordinary software skills that keep such a product running. If you would rather build something first, start with [Your first program](#/b/first-program).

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
