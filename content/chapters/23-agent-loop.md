---
title: The agent loop
part: Agents
minutes: 17
summary: A loop, some tools and a stopping rule. When to use one, and the simpler patterns to try first.
book: 6:275-300; 10:463-465
terms: agent planning reflection workflow agent patterns failure modes
---
## Build the loop once

An agent is a model calling tools in a loop until it decides it has finished. The loop is short. The engineering is in the limits around it.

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

Everything else, including planning, memory, sub-agents and frameworks, is an addition to these lines.

## Try these first

If you can draw the steps in advance, you want a workflow. It is cheaper, faster and testable.

| Pattern | Use when |
|---|---|
| One call with good context | Nearly always, to start |
| Chain | Fixed steps, with a check between them |
| Router | Clearly different kinds of input |
| Parallel | Independent parts, or several votes on one question |
| Orchestrator and workers | Sub-tasks depend on the input |
| Writer and critic | Quality can be judged, and feedback improves it |
| Agent | The steps cannot be known in advance |

An agent earns its place when the task is open-ended, valuable enough to pay for many calls, and its mistakes can be noticed and undone.

```note production Plain async loop vs agent frameworks
For 90% of single-agent features, an 80-line Python or TypeScript `while` loop over the official provider SDK beats heavy agent frameworks (CrewAI, AutoGen, LangChain Agents). You see every exact message, preserve prompt caching, and test every branch in milliseconds with a fake model. Graduate to a framework or runtime (LangGraph, Temporal, OpenAI Agents SDK, Claude Agent SDK) only when you genuinely need durable multi-hour pausing, human-approval checkpoints, or unified streaming and tracing across multiple teams.
```

## Limits every loop needs

- Maximum steps, tokens, money and time.
- Detection of the same call repeated with the same arguments.
- A way to finish without success: "I could not do this because…"
- A stop button that works within a second or two.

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

## Give it something to check against

Agents improve most when the environment tells them whether they succeeded: tests that pass, a page that loads, totals that match. Without such a signal, the model judges its own work, and it is generous.

## Common failures

- **Declares success early.** Require evidence: the test output, the created record's ID.
- **Loses the goal.** Repeat the goal and remaining tasks near the end of the context.
- **Wrong tool, or right tool with invented arguments.** Improve descriptions and errors.
- **Correct result, absurd route.** Track steps per task, not only success.

## The loop, ready for production

The fifteen lines grow to about eighty. These are the additions, and each one comes from an incident somebody had.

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

Read it again and notice what is *not* there: no planning module, no personality, no graph. Good agents are plain loops with good tools and hard limits.

```note contexttrace Bounded loops, stuck detection, and action verification
Three Fieldbook agents share the same compact loop with domain-specific stops. **Coding agent**'s `loop.py` (`run_agent`) caps iterations at `limit`, catches tool exceptions into error strings so the model can recover, and stops when no `"tool"` key appears. **Browser agent** (`webagent.py`, `run`) layers `stuck.py` (`stuck`) onto that loop to flag repeated clicks on the same page before burning its 15-step budget. **Support desk** pairs per-message `deskloop.py` (`turn`, capped at 6 steps) with `promises.py` (`false_promises`) to catch unexecuted refund claims.
```

## Reliability is multiplication

```python run Why long tasks fail, and what a check buys you
def success(per_step, steps, catch=0.0, retry=None):
    """catch: share of errors noticed at once and tried again."""
    p = per_step + (1 - per_step) * catch * per_step
    return p ** steps
print("steps   95% each   99% each   95% + checks that catch 80%")
for n in (5, 10, 20, 50):
    print(f"{n:4d}    {success(.95, n):6.0%}     {success(.99, n):6.0%}     {success(.95, n, .8):6.0%}")
```

Being able to notice and repair errors is worth about as much as a far better model. That is why "give it something to check against" is the best advice in this chapter.

## Planning

For tasks over about ten steps, have it write a short plan first and keep it as *data* (a to-do list tool), not as prose lost in the history. Show the list again near the end of the context as work continues. Allow it to change the plan, and log the changes: a plan rewritten five times tells you the task was unclear.

Separate exploring from acting. In a first phase, allow only reading tools. It ends with a proposal. A person or a rule approves it. Then the writing tools become available. It costs a little time and prevents the worst accidents.

## Read transcripts like a detective

When a run fails, find the **first** wrong step, not the last. Then ask:

1. Did it have the information it needed at that moment? → context
2. Did it choose the wrong tool, or wrong arguments? → descriptions
3. Did the tool give a misleading result? → tool
4. Did it know and still do the wrong thing? → model, prompt or effort
5. Could anyone have done this task from that description? → the task is unfair

Mark 30 failures with these letters, and the largest group is your work for the next week.

## What it costs

An agent resends its history at every step. With 20 steps and 1,500 new tokens each, the input is not 30,000 tokens but about 315,000. Caching reduces that cost greatly if you only ever *append*. So never edit earlier messages in the middle of a run, and never reorder tools. Clear old tool results in rare, large steps and not a little every turn, because each edit throws the cache away.

```note pitfall An unbounded loop can burn $400 on a single stuck ticket
When a tool returns an ambiguous error and your loop lacks hard dollar, step, and repeat-call caps, an agent can happily spin for 80 turns resending a 40,000-token history every step. A few stuck background jobs overnight can burn hundreds of dollars and exhaust your organisation's rate limit for live customers. Enforce explicit per-run ceilings on steps, wall-clock seconds, and cumulative cost, and automatically break out or escalate after three identical tool calls.
```

## Autonomy is a dial

| Level | The agent… | Good for |
|---|---|---|
| 1 | Suggests, a person acts | New products, high risk |
| 2 | Acts after approval | Money, messages to customers |
| 3 | Acts, a person can undo | Drafts, labels, internal records |
| 4 | Acts, a sample is checked | Proven, low-risk, high-volume tasks |

Set the level per *action*, not for the whole agent, and raise it with evidence: "200 approvals in a row without a change" is a good argument.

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
