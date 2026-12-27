---
title: Getting hired and staying current
part: Production
minutes: 14
summary: A portfolio that proves it, a method for design interviews, and a sane way to keep up.
book: 1:35-46; 10:492-495
terms: AI engineering role skills full-stack system design
---
## What proves you can do it

One project with real evaluation beats ten chat wrappers. Show:

- **The problem**, and who has it.
- **A table of experiments**: baseline, change, score, cost, delay. Include what failed.
- **A failure analysis**: "38% of errors were multi-part questions."
- **A decision you can defend**: "I kept Postgres, because at 200,000 vectors it met the target."
- **A link that works**, and a two-minute video in case it does not.

```note production Production-grade portfolio repos vs toy chat wrappers
Hiring managers skim dozens of nearly identical chat wrappers every week and pass on almost all of them. A portfolio repository that converts to interviews looks like a real production service: a repeatable eval suite (`Promptfoo`, `pytest`, or a clean Python runner) with baseline-vs-improved score tables, structured traces (`OpenTelemetry`, `Langfuse`, or SQLite) showing latency and cost per solved task, a candid failure breakdown, and a one-page Architecture Decision Record defending why you kept the stack boring.
```

```note contexttrace Turn a measured project into your interview story
Any measured Almanac project (whether **Eval lab**, **Agent harness**, **LLM gateway**, **Inference server**, or **ContextTrace**) gives you the exact narrative interviewers look for: a baseline, a mistake you caught, a fix you measured, and a trade-off you defended. For example: *"Bare headings were ranking third in retrieval, so I attached section paths to each chunk and Hit@1 jumped from 0.80 to 1.00 on a small set. Then I realised the set was too easy, built a 100-case harder suite, and added hybrid search to fix exact-code misses."* Build the version you can explain end to end, including what broke first.
```

## The design interview

"Design an assistant for a hospital's staff." A route through forty minutes:

```flow
Clarify | users, task, cost of error -> Measure | what does success look like? -> Simplest version | end to end -> Data and context -> Failure modes | safety, privacy -> Evaluate and monitor -> Scale | cost, latency
```

Say numbers aloud: users × requests × tokens × price. State trade-offs before being asked. Most candidates skip measurement and safety, so covering them sets you apart.

```note pitfall Buzzword architectures without capacity math fail design interviews
Candidates regularly jump straight to multi-agent orchestrators, dedicated vector clusters, and LoRA fine-tuning before clarifying daily volume, latency targets, or the cost of a wrong answer. The moment an interviewer asks "what is your peak tokens per minute and monthly bill?" or "how do you catch silent retrieval drops?", the whiteboard collapses. Ground every design round in napkin throughput and cost math, the simplest Postgres-and-API baseline, explicit failure modes, and a concrete eval loop.
```

```python run Practise the estimate
staff, per_day = 4000, 6
tokens_in, tokens_out = 5000, 350
price_in, price_out = 4.0, 20.0          # per million, check current prices
requests = staff * per_day
cost = requests * (tokens_in * price_in + tokens_out * price_out) / 1e6
print(f"{requests:,} requests a day, ${cost:,.0f} a day, ${cost * 22:,.0f} a month")
print(f"peak, if a quarter arrives in one hour: {requests * 0.25 / 3600:.1f} per second")
```

## Questions to be ready for

1. Your RAG answers are wrong. Walk me through finding out why.
2. When would you fine-tune instead of using retrieval?
3. How do you know a prompt change is an improvement?
4. How would you cut this bill in half?
5. How do you defend against prompt injection?
6. An agent works 80% of the time. What next?
7. Explain the KV cache to a backend engineer.
8. Tell me about something you built that failed.

Answer them aloud, with the tutor as interviewer.

## Staying current

The field moves quickly on the surface and slowly underneath. Tokens, attention, retrieval, evaluation and security have changed far less than product names.

- **Weekly, one hour**: release notes from the providers you use and one good newsletter.
- **Monthly**: rerun your evaluation set on one new model.
- **Quarterly**: read two papers fully, and rebuild one idea.
- **Ignore** launches that solve a problem you do not have.

When something new appears, ask three questions: what failure does this fix, what does it cost, and how would I measure it?

## Finishing

You have finished this book when you can take a vague request, build the simplest version, prove how well it works, ship it safely, and explain each decision. The chapters give you the vocabulary. The projects give you the judgement.

## The jobs behind one title

| Advert says | You will really | Show them |
|---|---|---|
| AI engineer, product team | Build features with models, end to end | A working product with evaluation |
| Applied AI, forward-deployed | Sit with customers, solve their mess quickly | Projects from real, ugly data. Clear writing |
| LLM platform engineer | Run the gateway, evaluation and tracing tools | Projects 4 and 9 |
| ML engineer | Train and serve models | Project 11, and the maths |
| AI at a small start-up | Everything, including the invoices | Speed, and judgement about what to skip |

Read ten adverts for the kind you want. Count which words return. Fill those gaps first.

## Tell a project in two minutes

1. **Problem and person:** "Support staff at a shop spent 40% of their time looking up orders."
2. **What I built**, in one sentence without product names.
3. **The hard part:** "It promised refunds it could not make."
4. **What I tried, with numbers:** "A stricter prompt went from 5 failures in 100 to 2. Moving the rule into the tool made it 0."
5. **What I would do differently.**

Practise until it sounds like talking. Interviewers will pull on the thread in part 3, so choose one that you enjoy explaining for half an hour.

## A model answer, taken apart

*"Your RAG answers are wrong. Walk me through finding out why."*

> "First I'd ask how we know, and how often, because one complaint and a 20% failure rate need different things. I'd pull 30 bad cases and check for each: was the answer in the documents at all? In a chunk? In the top 50? In what we sent? If it was sent and still wrong, it's generation: conflicting sources, position, the prompt. Usually one stage dominates. In my own project it was chunking: headings were separated from their text. I'd fix that one, rerun the same cases and add them to the evaluation set. And I'd check that unanswerable questions get refused, because a system can look better by guessing more."

Why it works: it starts with measuring, goes through the system in order, gives a real example, closes the loop, and mentions something the interviewer had not asked. It names no products.

## Another: "Cut this bill in half"

> "Before anything clever I'd split it by feature and look at one typical call. In my experience it's input: unused tools, too many passages, a cache that never hits because something at the top changes. That's often half already, with no loss of quality. Then batch for what can wait and shorter outputs. Only then a smaller model for the easy share, with the evaluation set deciding. I'd report cost per solved task, so that we don't 'save' by creating work for people."

## Estimate aloud

```python run Four numbers interviewers like
per_day = 50_000
seconds = 86_400
peak = per_day / seconds * 5                     # peaks are often 3 to 10 times the average
stream_seconds = 12
chunks = 200_000 * 8                             # documents x chunks each
print(f"average {per_day / seconds:.1f} requests/s, peak about {peak:.0f}/s")
print(f"open streams at peak: about {peak * stream_seconds:.0f}")
print(f"vectors: {chunks / 1e6:.1f} million, {chunks * 1536 * 2 / 1e9:.1f} GB at 16 bit")
print(f"tokens at peak: {peak * 5000 * 60 / 1e6:.1f} million input tokens a minute. Is that within the rate limit?")
```

The last line is the good one. Many designs that look fine on the board would be stopped by the provider's limit in the first busy minute.

## Take-home tasks

Ask how long it should take, and stop there. Make the smallest version work end to end on the first day. Include a small evaluation (even 15 cases) with a table. In the README: how to run it, what you decided and why, what you left out, what you would do with another week. Most candidates hand in more features and no measurement. Be the other one.

## The first 90 days in a job

- **Weeks 1 and 2:** trace one request through the whole system and draw it. Read the last five incident reports. Read 100 real outputs.
- **Weeks 3 to 6:** fix something small and annoying, all the way to production. If there is no evaluation set, begin one. Nobody will object, and everyone will use it.
- **Until day 90:** own one metric. Report it weekly in three sentences.

Ask many questions in the first month. It is the only time when they are free.

## The order that works

1. **Start with the small projects and go up.** Tokenizer, language model, chat client: each takes an evening or two, and each opens the theory it needs at the moment you need it.
2. **Write every project again from an empty file** a few days later. What you can write without looking, you can explain in an interview.
3. **Build a full system in your own repo** (whether **ContextTrace**, an **LLM gateway**, an **Agent harness**, or an **Inference server**) against real services, with pull requests and an **Eval lab** suite. Now it is experience, not an exercise.
4. **Put it online and let five people use it.** Read every failure. This teaches more than any chapter.
5. **Build a second real system from a brief**, with far less help. Pick the one closest to the jobs you want.
6. **Apply once one real system is online**, not when you feel ready.

```quiz
Q: What makes a portfolio project stand out?
+ Measured experiments, including failures
- The number of frameworks used
- A beautiful interface
> Evidence and judgement are rare. Anyone can assemble a demo.

Q: In a design interview, what do you do first?
- Draw the architecture
+ Clarify users, the task and the cost of being wrong
- Choose the model
> Those answers determine everything else, and asking shows how you would work.

Q: In an interview you are asked how you would improve a RAG system. What should come first?
- Naming a better vector database
+ How you would measure and locate the failures
- Suggesting an agent
> Tools are easy to name. Finding the stage where the evidence is lost shows that you have done it.

Q: You have eight hours for a take-home task. What makes it stand out?
+ A small working version with a measured evaluation and honest limits
- Six half-finished features
- A long list of frameworks
> It shows judgement: you know what matters, how good it is and what is missing.
```
