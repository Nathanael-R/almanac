---
title: The agent loop
part: Agents
minutes: 14
summary: A loop, some tools and a stopping rule. When to use one, and the simpler patterns to try first.
book: 6:275-300; 10:463-465
terms: agent planning reflection workflow agent patterns failure modes
---
In [the last chapter](#/c/tool-use) the model asked for one tool, and got one result. Now let it continue: look at the result, ask for the next tool, and go on until the task is done. That is an **agent**. There is surprisingly little to it, about fifteen lines. The difficult part is everything that keeps those fifteen lines from running all night.

After this chapter you can:

- write an agent loop yourself, and say what each line is for
- recognise when you do not need an agent
- set the limits that every loop needs
- find out from a transcript why a run failed

You need to have understood a single tool call. If the four messages of [the last chapter](#/c/tool-use) are not clear yet, go back for a moment.

## Build the loop once

An **agent** is a model that calls tools in a loop until it decides that it is finished. Here is a complete one. So that it runs in your browser, the model is a fake: it gives three answers that were written in advance. Everything around it is real.

Read the function `agent` first. It does four things in each round: ask the model, stop if there is an answer, otherwise run the tool, and add both the request and the result to the messages. How many times will the loop run?

```python run A complete agent with a scripted model
import json

script = iter([                                   # stands in for a real model
    {"tool": "search", "args": {"q": "remote work"}},
    {"tool": "read", "args": {"doc": "remote-policy"}},
    {"answer": "You may work from home up to three days a week, with your manager's approval."},
])
model = lambda messages: next(script)
tools = {
    "search": lambda q: ["remote-policy", "equipment-policy"],
    "read": lambda doc: "Up to three days per week. Manager must approve.",
}

def agent(goal, max_steps=8):
    messages = [{"role": "user", "content": goal}]
    for step in range(1, max_steps + 1):
        out = model(messages)
        if "answer" in out:
            return out["answer"]
        result = tools[out["tool"]](**out["args"])
        print(f"step {step}: {out['tool']}({json.dumps(out['args'])}) -> {result}")
        messages += [{"role": "assistant", "content": out}, {"role": "tool", "content": result}]
    return "Stopped: step limit reached."

print(agent("Can I work from home?"))
```

It ran three rounds. In the first the model searched, in the second it read a document, and in the third it had enough and answered. Nobody wrote "first search, then read" anywhere. The model decided that from round to round. This is the difference between an agent and an ordinary program.

Planning, memory, helpers, frameworks: everything else you will read about is an addition to these lines.

## Try these first

Because the loop is so short, it is tempting to use it for everything. But a program that decides for itself what comes next is hard to test, costs more, and does something different each time. So ask one question first: **can you draw the steps in advance?** If so, write them down as ordinary code. That is called a **workflow**, and it is cheaper, faster and easier to test.

These patterns are arranged from the simplest to the freest:

| Pattern | Use when |
|---|---|
| One call with good context | Nearly always, to start |
| Chain | Fixed steps, with a check between them |
| Router | Clearly different kinds of input |
| Parallel | Independent parts, or several votes on one question |
| Orchestrator and workers | Sub-tasks depend on the input |
| Writer and critic | Quality can be judged, and feedback improves it |
| Agent | The steps cannot be known in advance |

Three examples. Sorting tickets is one call. "Translate, then check the technical terms" is a chain. "Find out why the build fails" is an agent, because nobody knows in advance how many files you have to look at.

An agent earns its place when the task is open, valuable enough to pay for many calls, *and* when its mistakes can be noticed and undone.

```note production Plain async loop vs agent frameworks
For 90% of single-agent features, an 80-line Python or TypeScript `while` loop over the official provider SDK beats heavy agent frameworks (CrewAI, AutoGen, LangChain Agents). You see every exact message, preserve prompt caching, and test every branch in milliseconds with a fake model. Graduate to a framework or runtime (LangGraph, Temporal, OpenAI Agents SDK, Claude Agent SDK) only when you genuinely need durable multi-hour pausing, human-approval checkpoints, or unified streaming and tracing across multiple teams.
```

## Limits every loop needs

The loop above has a small detail that you may have overlooked: `max_steps=8`. Without it, a confused model would go on until your money runs out. That is not an exaggeration:

```note pitfall An unbounded loop can burn $400 on a single stuck ticket
When a tool returns an ambiguous error and your loop lacks hard dollar, step, and repeat-call caps, an agent can happily spin for 80 turns resending a 40,000-token history every step. A few stuck background jobs overnight can burn hundreds of dollars and exhaust your organisation's rate limit for live customers. Enforce explicit per-run ceilings on steps, wall-clock seconds, and cumulative cost, and automatically break out or escalate after three identical tool calls.
```

So every loop needs these four things:

- **A maximum** of steps, tokens, money and time.
- **A check for repetition.** The same call with the same arguments three times in a row means that the agent is stuck.
- **A way to give up honestly.** If the only way out is "done", the model will say "done". Allow "I could not do this, because…"
- **A stop button** that works within a second or two.

Write the second one. Take care: `{"a": 1, "b": 2}` and `{"b": 2, "a": 1}` are the same arguments in another order.

```exercise Notice a stuck agent
Return `True` if the last `n` calls are identical, ignoring the order of argument keys.
=== starter
def is_stuck(calls, n=3):
    return False

a = {"tool": "get", "args": {"id": 1, "full": True}}
b = {"tool": "get", "args": {"full": True, "id": 1}}
print(is_stuck([a, b, a]))
=== check
Three the same :: is_stuck([a, b, a]) is True
Too few calls :: is_stuck([a, a]) is False
Different arguments :: is_stuck([a, a, {"tool": "get", "args": {"id": 2, "full": True}}]) is False
Only recent calls matter :: is_stuck([{"tool": "x", "args": {}}, a, a, a]) is True
=== hint
Python dictionaries already compare equal regardless of key order. Compare every item in `calls[-n:]` with the last one.
=== solution
def is_stuck(calls, n=3):
    return len(calls) >= n and all(c == calls[-1] for c in calls[-n:])

a = {"tool": "get", "args": {"id": 1, "full": True}}
b = {"tool": "get", "args": {"full": True, "id": 1}}
print(is_stuck([a, b, a]))
```

## Reliability is multiplication

Suppose your agent does the right thing in 95 of 100 steps. That sounds excellent. Now a task has twenty steps, and all of them have to be right. Guess how often it succeeds, and then look at the first column:

```python run Why long tasks fail, and what a check buys you
def success(per_step, steps, catch=0.0, retry=None):
    """catch: share of errors noticed at once and tried again."""
    p = per_step + (1 - per_step) * catch * per_step
    return p ** steps
print("steps   95% each   99% each   95% + checks that catch 80%")
for n in (5, 10, 20, 50):
    print(f"{n:4d}    {success(.95, n):6.0%}     {success(.99, n):6.0%}     {success(.95, n, .8):6.0%}")
```

It succeeds in 36% of the cases. The errors do not add up, they multiply, and a long task gives them many chances. This is why an agent impresses in a demonstration with five steps and disappoints at work with thirty.

Two things help. The second column has a much better model, with 99% per step. The third column has the *old* model, but with a check that notices 80% of the errors, so that the step can be repeated. Compare the two: they are nearly the same. **Noticing and repairing errors is worth about as much as a far better model**, and it is something you can build yourself.

## Give it something to check against

What could such a check be? The best ones come from the world, not from the model: a test that passes, a page that loads, a sum that agrees with the receipt, a file that exists.

If there is nothing of the kind, the model has to judge its own work, and it is a generous judge. It wrote the thing, it thinks it is good, and it says that it is done.

So before you improve the prompt or the model, ask: **how could my agent notice that it is wrong?** For program code the answer is easy, and that is one reason why coding agents work so well. For a letter to a customer it is hard. Then let a person look at it, or check at least the facts in it: does the order number exist, and is the amount right?

## Planning

From about ten steps on, an agent begins to lose its thread. Two things help.

**Let it make a plan first**, and keep the plan as *data*: a list of tasks that it can tick off with a tool. If the plan is only a paragraph somewhere in the conversation, it is soon buried. Show the list again near the end of the context, where the model pays most attention. It may change the plan, but write the changes down. A plan that was rewritten five times tells you that the task was not clear.

**Separate looking from acting.** In a first phase, the agent may only use tools that read. At the end of it stands a proposal. A person or a rule approves it, and only then do the tools that change something become available. It takes a little longer, and prevents the worst accidents.

## What it costs

You know from [calling a model](#/c/model-apis) that a conversation is sent again with every turn. For an agent this is the main cost, because it takes many turns, and each adds a tool result.

Take 20 steps with 1,500 new tokens each. One might think that makes 30,000 tokens. But in step 2 the first 1,500 are sent again, in step 3 the first 3,000, and so on. In all it is about 315,000.

Caching reduces this a great deal, on one condition: you only ever *add* to the end. So never change an earlier message during a run, and never change the order of the tools. If you have to make room, remove old results rarely and in one large step. Every change throws the cache away, whether it is large or small.

## Common failures

When you watch agents at work, you soon recognise the same four mistakes:

- **It says "done" too early.** Demand proof: the output of the tests, or the number of the record it created.
- **It loses sight of the goal.** Repeat the goal and the open tasks near the end of the context.
- **It takes the wrong tool, or invents the arguments.** Improve the descriptions and the error messages, as in [the last chapter](#/c/tool-use).
- **The result is right, and the way there absurd.** Forty steps for something that needs five. Count the steps for each task, and not only the successes.

The last one is easy to miss, because everybody is happy with the result, until the bill arrives.

## Read transcripts like a detective

A run has failed, and you have a transcript with sixty messages. Most people read the end, where it went visibly wrong. The cause is almost always earlier. Look for the **first** wrong step, and ask:

1. Did it have the information it needed at that moment? If not, the problem is the **context**.
2. Did it take the wrong tool, or fill it in wrongly? Then it is the **description**.
3. Did the tool return something misleading? Then it is the **tool**.
4. Did it know everything and still do the wrong thing? Then it is the **model**, the **prompt** or the **effort**.
5. Could anybody have done the task from this description? If not, the **task** is unfair.

Do this with thirty failed runs, and write one of these words next to each. The largest group is your work for the next week. That takes an afternoon, and saves you from improving the wrong thing for a month.

## Autonomy is a dial

"Should the agent be allowed to act on its own?" is the wrong question, because there is more between yes and no than people think:

| Level | The agent… | Good for |
|---|---|---|
| 1 | Suggests, a person acts | New products, high risk |
| 2 | Acts after approval | Money, messages to customers |
| 3 | Acts, a person can undo | Drafts, labels, internal records |
| 4 | Acts, a sample is checked | Proven, low-risk, high-volume tasks |

Set the level for each *action*, and not for the whole agent. The same agent may write labels on its own (3) and must ask before it refunds money (2).

Move up a level when you have evidence: "The last 200 suggestions were accepted without a change" is a good reason. "It feels reliable" is not.

## The loop, ready for production

Here is the loop again, with everything from this chapter in it. It has grown from fifteen lines to a few dozen, and every addition comes from something that once went wrong:

```python What the real loop looks like
async def run(self, run_id):
    state = await self.store.load(run_id)                     # resume or begin
    while state.status == "running":
        if reason := self.limits.exceeded(state):             # steps, tokens, money, minutes
            return await self.finish(state, "out_of_budget", reason)
        if await self.store.cancelled(run_id):
            return await self.finish(state, "cancelled")

        reply = await self.model.complete(state.messages, tools=self.tools.for_user(state.user))
        state.add(reply)
        await self.store.save(state)                          # before acting on it

        if reply.stop_reason == "end_turn":
            problems = await self.verify(state)               # evidence, not its word
            if not problems or state.verify_tries >= 2:
                return await self.finish(state, "done" if not problems else "unverified")
            state.add_user("Not finished: " + "; ".join(problems)); state.verify_tries += 1
            continue

        calls = reply.tool_calls
        if waiting := [c for c in calls if self.tools.needs_approval(c, state)]:
            return await self.pause(state, waiting)           # ends the process, not the run
        results = await gather(*(self.dispatch(c, state) for c in calls))
        state.add_results(results)
        state.note_repeats(calls)                             # third time: say so in a message
        await self.store.save(state)
```

Do not try to read it as one piece. Look for the parts you know:

- **The limits** come first, before any money is spent. Next to them is the stop button.
- **`store.save`** is there twice: before acting, and after. If the server restarts in between, the run can go on. [A later chapter](#/c/orchestration) explains this.
- **`verify`** is the check. If the model says "done" and the check disagrees, it goes back to work, at most twice.
- **`needs_approval`** ends the *process*, but not the *run*. A person may take three days to answer.
- **`note_repeats`** tells the model when it does the same thing for the third time.

And notice what is *not* there: no module for planning, no personality, no diagram. Good agents are plain loops with good tools and hard limits.

```note contexttrace Bounded loops, stuck detection, and action verification
Three Almanac agents share the same compact loop with domain-specific stops. **Coding agent**'s `loop.py` (`run_agent`) caps iterations at `limit`, catches tool exceptions into error strings so the model can recover, and stops when no `"tool"` key appears. **Browser agent** (`webagent.py`, `run`) layers `stuck.py` (`stuck`) onto that loop to flag repeated clicks on the same page before burning its 15-step budget. **Support desk** pairs per-message `deskloop.py` (`turn`, capped at 6 steps) with `promises.py` (`false_promises`) to catch unexecuted refund claims.
```

## What to remember

- An agent is a model that calls tools in a loop until it is done.
- If you can draw the steps in advance, write a workflow instead.
- Limit steps, money and time, and notice repetition.
- Errors multiply over many steps. A check that comes from outside is worth as much as a better model.
- Look for the first wrong step, and decide for each action how free the agent may be.

When a run ends, the agent forgets everything. [The next chapter](#/c/memory) is about what it should remember. To write a loop yourself, build [the coding agent](#/b/coding-agent).

```quiz
Q: A process always does the same five steps in the same order. What should you build?
- An agent with five tools
+ A workflow with five steps in code
- Five agents
> When the path is known, code should control it. You gain speed, cost and testability.

Q: What improves an agent's reliability most?
+ A check it can run to see whether it succeeded
- A longer system prompt
- A friendlier persona
> Feedback from the environment lets it correct mistakes instead of compounding them.

Q: Each step succeeds 95% of the time and nothing notices errors. How often does a 20-step task succeed?
- About 95%
- About 75%
+ About 36%
> 0.95 multiplied twenty times. Fewer steps, better steps, or checks that catch and repair errors.

Q: An agent failed at step 14, but the trace shows a wrong file name since step 3. Where do you look?
+ Step 3, the first mistake
- Step 14, where it failed
- The final answer
> Everything after the first error is a consequence of it.
```
