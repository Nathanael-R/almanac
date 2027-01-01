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

An AI engineer builds products with AI models. Somebody else has usually made the model. You choose the right one for the job. You give it the information it needs, and connect it to other programs. You check if its answers are good. And you make sure that it all still works when real people use it.

That last part is the unusual one. Ordinary software gives you the same result each time. A calculator always says that 2 + 2 is 4.

An AI model is more like a talented new colleague. It can be brilliant 95 times and then say something very odd the 96th time. So a large part of this job is building something you can rely on, around a part that will surprise you now and then.

```flow Where the work sits
Application | prompts, context, tools, interface, evaluation -> Model development | fine-tuning, datasets, inference optimisation -> Infrastructure | GPUs, serving, monitoring
```

Most jobs are in the first layer. People there only go deeper when something is too slow, too expensive or not exact enough. You don't have to train a model to build a good product, just as you don't have to build an engine to drive a car. This book goes in the same order: first the product, and then what is under the bonnet.

## How it differs from its neighbours

Job titles are a muddle. Two companies can use the same title for completely different work. Still, it helps to see how this job differs from its neighbours.

| Role | Starts from | Spends the day on |
|---|---|---|
| ML engineer | Data | Features, training, model quality |
| AI engineer | A capable model | Context, evaluation, product behaviour |
| Full-stack engineer | A specification | Interfaces, services, data |
| ML platform engineer | A workload | Throughput, cost, reliability |

The biggest difference is the order. It used to go like this: collect examples for months, train a model, and only then show it to somebody. If nobody wanted it, all that work was for nothing.

Today, you can start from the other end. You take a ready-made model, build something small, and see if it helps people. While they use it, you learn what they really need. Only when it is clear that it's worth it do you put work into examples or your own training. Teams that do it the other way round often end up with a great model for a problem that nobody has.

## Should this use AI?

A language model has an answer to everything. That makes it tempting to use one for everything. So stop for a moment before you write a prompt, and ask yourself four questions. Sometimes you will find that twenty lines of ordinary code are enough, and they are faster, cheaper and always right.

1. **Would a rule work?** If you can express the logic cleanly in an afternoon, write the code instead. Rules are cheaper to run, orders of magnitude faster, easy to debug, and completely predictable when edge cases change.
2. **What does a mistake cost?** If a film tip is bad, nothing much happens. If a dose of medicine is wrong, somebody may die. The worse a mistake would be, the more checks you have to build in.
3. **Can somebody check the answer quickly?** A short email can be read in five seconds. A summary of a 300-page contract can't be checked that easily, unless each sentence shows you the place it came from.
4. **How good is good enough?** Write a concrete number down before you build. "Resolves 40% of tier-one tickets with under 1% harmful answers" gives the whole team a shared finish line. "Works well" guarantees endless arguments later.

```note idea Crawl, walk, run
Let the model suggest first, and let a person decide. If the numbers are good for a while, let it act after somebody says yes. Only then let it act alone, and only on small, well-watched tasks. Each step has to be earned with numbers, not with hope.
```

## Choose the smallest thing that works

Suppose the four questions say yes: this problem needs a model. The next decision is how much machinery to put around it.

Each step up can do more. But it is also slower, more expensive and harder to test, and there is more that can break. Building agents is fun. Still, a surprising number of problems are solved best with a single good question to the model, or with no model at all.

| Level | What it is | Typical use | New risk you take on |
|---|---|---|---|
| 0. Rules | Ordinary code | Fixed formats, clear logic | None |
| 1. One call | Prompt in, answer out | Classify, extract, rewrite | Wrong answers |
| 2. Call with context | Retrieval or data added | Questions on your documents | Wrong or leaked context |
| 3. Fixed chain | Several calls in an order you wrote | Extract, check, summarise | Errors that build up |
| 4. Agent | The model chooses the next step | Open tasks with unknown steps | Unbounded cost and actions |
| 5. Several agents | Agents that brief each other | Broad parallel research | All of the above, multiplied |

Only go up a step when you have measured that the one below isn't good enough. A good question for every meeting is, "Why don't we do this one step lower?"

```note production Do you need a framework?
A **framework** is a ready-made kit that someone else has built around the models. LangChain and LlamaIndex are two of them. They make the first demo quick. But they often hide the text that is really sent to the model, and that makes mistakes hard to find.

So most teams start simple: the provider's own library, ordinary Python, and the database they already have. Add a kit later, when you have a problem that it really solves.
```

## Put a price on it before you build

You now have a design in mind. One question is left before anybody writes code: is it worth the money?

Before you work on a prompt for weeks, do a short sum: is it worth it at all? Many people only count what the model costs. They forget what the mistakes cost, and that is often much more.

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

Look at the numbers. The model is the smallest item. But if it makes only a few more mistakes, the whole thing no longer pays off. It is like that nearly everywhere. So don't spend a month making the model 30% cheaper before you know how often it is wrong.

## The demo gap

The sums above assume an assistant that is wrong in 1% of cases. Reaching such a number is the hard part of the job, and it is where most plans go wrong.

Almost everybody falls into the same trap. In one weekend, you build something that gets eight out of ten examples right. Everybody is excited and thinks that it will be finished next week.

But from 80% to 95%, it often takes months. The first 80% are the easy cases, and the model can already do them. The rest are all different: crooked scans, unclear rules, two documents that contradict each other. Each one needs its own solution. So plan time for that, and tell people **before** they see the demo.

There is a second reason why the gap is so wide. When a workflow chains several model calls, the errors multiply. If each step is right 95% of the time, two steps are right 90% of the time, and ten steps only 60%. Move the sliders below, and see how good each step must be before a long chain is any use:

```lab compounding
```

## The life of one feature

So how do people cross that gap? By working in a fixed order, in which measuring comes before improving.

It is easy to think of an AI feature as a prompt wrapped in an API endpoint. In practice, most of the real engineering happens before the first prompt and after the first release. Step through the lifecycle below: nearly every later chapter and project zooms into one of these stages:

```flow From idea to durable feature
Frame | pick a real problem and a measurable bar -> Collect cases | gather 50 real examples first -> Baseline | one prompt, one model, scored -> Improve | prompt, then context, then tools, then model -> Contain & ship | guardrails, 1% rollout, kill switch -> Watch & feed back | read live traces, turn failures into tests
```

1. **Say what "good" means, and collect cases.** Write down a number, such as *"Solve half of the simple questions in less than a minute, with fewer than 1 expensive mistake in 200"*. Then collect 50 real examples with the right answers, before you write a prompt.
2. **Baseline, then improve in the cheapest order.** Score one plain prompt first so every fancier idea has to prove itself. Fix instructions first, then context/retrieval, then tools, then a stronger model, and fine-tuning last.
3. **Start small, and learn from it.** Decide what should happen if the model is wrong or doesn't answer. First let your own team use it, then 1 in 100 people, and then more. Have a switch to turn it off. Read real answers every week, and turn each mistake into a new test. If a better model comes out in six months, you can then try it in an afternoon.

## Who you work with

You can't do this work alone. Somebody has to tell you what a good answer is. Somebody else has the data. These people decide early on if your project will work.

- **Product** owns the target. Help them state it as a measurable rate with a clear error tolerance, not a vague wish like "make support smarter".
- **Experts** know what a right answer looks like. Ask for two hours a week with one of them, from the very beginning. Projects more often fail for lack of these hours than for lack of programmers.
- **Security and legal** need to know which data leaves the building, who can see it, how long it is kept, and how it gets deleted. Bring a clean data-flow diagram to the first meeting and they turn from blockers into strong allies.
- **Data and platform teams** own the pipelines, permissions, and tables your retrieval relies on. Their unannounced schema change is your silent outage, so stay close to them.

```note pitfall Three ways these projects fail
- **Nobody looks after the quality.** Everybody loves the demo, and then nobody reads the real answers.
- **The wrong problem gets solved.** The team polishes its clever agent for weeks, while the search was finding the wrong documents all along.
- **Launch day is treated as the end.** But that is when you find out what users really do. Plan time for the months after it.
```

## Where this shows up at work

Here is the whole chapter in one conversation. Sooner or later, somebody in a meeting will ask you, "Can AI do this?" If you just say "yes", you promise too much. If you say "it depends", you help nobody.

A good answer asks four things back. What exactly should it do? How many mistakes are all right? How will we measure that with real examples? And what is the smallest version that would already help, in two weeks from now? Then you are no longer talking about dreams, but about a plan. You will practise that in the projects.

```note contexttrace Where you will build all this
You remember things better if you build them. This book has 32 projects that you can do right here. They start with a small help desk that follows simple rules. Then come a **Tokenizer**, a **Vector database** and **ContextTrace**, which answers questions from documents. At the end, you build agents, and the systems that keep everything running.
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
