---
title: Harness engineering
part: Agents
minutes: 16
summary: Skills, tools on demand, hooks, long results, steering and unattended runs. Everything around the model that makes an agent dependable.
book: 6:275-306
terms: agents tools planning reflection memory system failures control
---
In [the agent loop](#/c/agent-loop) you built an agent in fifteen lines. Products that work for hours are built on the same loop, and they are far more reliable. What do they add? A whole set of small, ordinary mechanisms around the model. Together they are called the **harness**, like the gear with which a horse can pull a cart.

After this chapter you can:

- name the parts of a harness, and find the one that is to blame for a failure
- load instructions and tools only when they are needed
- turn important rules from requests into code
- let an agent run at night without lying awake yourself

You need [tool use](#/c/tool-use), [the agent loop](#/c/agent-loop) and [context engineering](#/c/context-engineering). This chapter puts them together.

## What a harness does

Two products use exactly the same model. One finishes long jobs reliably. The other goes round in circles and gives up halfway. What is different? Usually, it is the [[harness]], the program around the model. It decides what the model gets to read, what it may do, what is checked in between, and what happens after an error.

```flow One step of an agent
See | prompt, history, menu of tools -> Decide | the model -> Check | hooks, permissions -> Act | tool, sandbox -> Record | shorten, save, count
```

Notice the ratio in that diagram: the model performs only one of those five steps, while your engineering owns the other four. Whenever an agent misbehaves in production, resist the reflex to swap models right away. Diagnose the harness first:

| What you see | Where to look |
|---|---|
| Ignores your procedures | Skills: is the description clear about *when*? |
| Calls the wrong tool | Too many, or two that look alike |
| Does something forbidden | A rule in the prompt that should be a hook |
| Gets slower and more confused | Long results left in the context |
| Says "done" too early | No list, and nothing that checks the result |

## Skills: know-how in a folder

When an agent learns more and more, people like to write everything into one long prompt: every instruction, every checklist, every style guide. Soon it has ten thousand tokens. You pay for them each time, and the model overlooks half of it.

It is better to put each instruction into a folder of its own. This is called an [[agent-skill]]. In the folder is a file named `SKILL.md`. At the top, it says what the skill is called and when to use it. Below that come the steps. Helper programs can be in there too. The [format is open](https://agentskills.io/), so the same folder works in different agents.

The agent doesn't read all of it at once. It opens up what it needs, bit by bit. This is called [[progressive-disclosure]]:

1. **Always loaded**: only the skill's name and short trigger description, costing roughly a hundred tokens.
2. **Loaded when relevant**: the full `SKILL.md` body once the agent decides this skill fits the user's request. Keep it focused and under 500 lines.
3. **Loaded on demand**: individual scripts, templates, or long reference files read only when a step explicitly calls for them.

```note tip Describe it so that it gets found
The model chooses a skill by its short description alone. "Helps with reports" says nothing, so it is hardly ever used. This is better: "Writes the weekly sales report. Use it when somebody asks for the sales numbers of the week."
```

What is the difference between a tool, a skill and [[mcp]]? A **tool** does something. A **skill** explains how to do a job well. An **MCP server** is a plug through which tools from others come in. They go well together. A skill can say, for example, which tools to use, in what order, and how to check the result.

## Tools on demand

What is true for instructions is also true for tools: the model should see what it needs now, and not everything that exists.

Each tool costs a few hundred tokens, and that is **at every step**. If there are dozens that look alike, the agent often picks the wrong one. This is called [[tool-overload]]. Do the simple things first:

1. **Delete dead weight.** Inspect your production traces and disconnect tools that nobody actually calls.
2. **Join what is nearly the same.** One `search` tool, in which you can say where to search, is better than six different ones.
3. **Let it look up rare tools.** Only when the list is tidy do you put the rare ones into a box of their own, with a search, as in the [toolbox](#/s/toolbox).

One thing is important here. If a tool is added while the agent is working, put it at the **end** of the list. If you put it at the beginning, the start of the request changes. Then the provider can't reuse anything, and you pay the full price at each step.

## Long results go to a file

Instructions and tools go in at the start. During the work, something else fills the context.

Good agents have a simple secret: they don't put huge results into the conversation. Suppose an agent reads a record with 40,000 tokens. From then on, they are sent along at **every further step**, and you pay for them each time. And in this big pile, the agent loses sight of what it was supposed to do.

So the harness does it differently. It saves the whole result in a file. The model only sees the first few lines, the name of the file, and how long it is. If it needs more, it can look it up. This is called [[offloading]].

The program below follows a job with 40 steps. In step 5, there is a result with 40,000 tokens. Guess how many tokens are read in all if it stays in the conversation, and how many if it goes into a file:

```python run Why one log file ruins a long run
def run(steps, result_tokens, big_at, big_tokens, offload):
    context = 3000; paid = 0
    for i in range(1, steps + 1):
        paid += context
        got = big_tokens if i == big_at else result_tokens
        context += min(got, 300) if offload else got
    return paid, context
for name, off in (("left in the context", False), ("saved to a file", True)):
    paid, size = run(40, 250, 5, 40000, off)
    print(f"{name:20} {paid:>9,} tokens read in total, context at the end {size:>6,}")
```

With the long result in the conversation, more than five times as many tokens are read. Usually, the answers get worse as well.

## A list, and a check at the end

A clean context keeps the agent quick. It must also keep going in the right direction.

After twenty or thirty steps, an agent easily forgets what it was supposed to do. A list helps, on which it ticks things off. Each time it writes the list again, the open points are back at the end of the text, where it pays the most attention.

But a tick only means that the agent **says** it is done. So check it in a way that doesn't depend on the model. Do the tests pass? Does the file exist? Is the total right?

There is a very simple way to use that, called the **Ralph loop**. You start the agent again and again with the same task, and each time its head is empty. What it has done so far is in the files. You stop as soon as all the tests pass. This works well for code. If you have no tests that can say "finished", it only burns money.

## Hooks: rules in code

A list reminds the agent of what it should do. For what it must *not* do, a reminder is not enough.

A prompt is a request, not a lock. If a rule must **always** hold, write it as a [[hook]]. That is ordinary code that runs by itself before or after each action. It doesn't matter then what the model thinks, or what somebody has talked it into.

- **Before an action (`pre-tool`)**: stop what is forbidden, ask a person, or check the input.
- **After an action (`post-tool`)**: strip secrets from tool output, run a formatter on an edited file, or write a structured audit record.
- **At the end (`stop`)**: run the tests. If something fails, the agent has to go on, and can't just say that it is finished.

Two engineering habits make hooks trustworthy. First, hooks must **fail closed**: if a security or permission hook throws an exception, the harness must refuse the action rather than letting it slip through. Second, when a hook blocks an action, return a clear one-sentence explanation telling the model *why* and what it should do instead. A cryptic `"Permission denied"` only encourages the agent to retry the same blocked call ten times in a row.

## Steering and stopping

Hooks control the agent by rules. People want to control it as well.

If an agent works for a few minutes, nobody wants to just watch. Perhaps you notice that it is on the wrong track. Then you want to say something, or stop it. Build both:

- **[[steering]]**: you write a message, and the agent gets it before its next step. So you can correct it, and it doesn't forget what it has found out already.
- **Stop**: everything stops at once. There is one trap. If the model has just asked for a tool, it is still waiting for the answer. So write one for it, such as `"Cancelled by user"`. Otherwise, the provider won't accept the next message.

And remember: "Stop" doesn't undo anything. An email that has been sent is gone. So do such things at the very end, and ask before you do them.

## Patterns, from simple to free

All of this machinery is for a full agent. Before you build it, ask once more whether you need one.

It is tempting to build a team of agents that do everything on their own. But that isn't a prize. It has a price. The further down you go in this table, the more it can do. It also gets slower, more expensive, and harder to repair:

| Pattern | Idea | Use it when |
|---|---|---|
| Chain | Step after step, checks between | You know the steps |
| Routing | Sort first, then a specialised prompt | Clear kinds of requests |
| Parallel | Several at once, then combine | Independent parts, or votes |
| Orchestrator and workers | One plans, others do | Parts are only known on the way |
| Evaluator and optimizer | One writes, one criticises, repeat | There is a clear standard |
| Agent | The model decides every step | None of the above fits |

Take the highest row that solves your problem. Only go further down when you see real cases in which it isn't enough.

```note production Write the loop yourself, buy the rest
The loop of an agent has about 100 lines. Write it yourself, and you will understand it. Other things are difficult: carrying on after a crash, waiting for days until somebody says yes, or running unknown code safely. There are ready-made tools for those.
```

If you do use several agents, there are two ways to divide up the work. In a [[handoff]], one agent passes the whole conversation on to another, like a receptionist who puts you through. With an [[orchestrator]], one agent stays in charge. It gives small jobs to others, and puts the results together.

If agents from **different companies** are to work together, there is a standard for that, called [[a2a]]. Each agent has a kind of business card on the internet that says what it can do.

```note dated Agents that talk to agents
For this, there is a standard called **A2A**. Version 1.0 appeared in March 2026, and it [now belongs to the Agentic AI Foundation](https://aaif.io/blog/a2a-joins-aaif). Most teams don't need it. Inside one company, an ordinary function call is much simpler.
```

## Runs nobody watches

The hardest test for a harness is a run without anybody at the screen.

Moving an agent from an interactive chat box to a 7 a.m. cron job or an incoming-webhook trigger changes the risk profile completely: nobody is sitting at the screen to notice a weird loop or answer a clarifying question. Decide five boundaries upfront before turning an unattended agent loose:

- **Decide what it may finish alone**, and what has to wait as a draft until somebody looks at it in the morning.
- **Give it its own account** with few rights, never that of a person. If it does something for a certain user, it should only be allowed to do what this user may do.
- **Concurrency locks**: ensure only one run per target executes at a time so a slow 7:00 run never collides with the 7:15 trigger and double-processes the same inbox.
- **Hard budgets**: enforce strict caps on tool steps, dollar spend, and wall-clock minutes inside the harness so a confused run terminates cleanly.
- **Dead-man's-switch monitoring**: silent failure is the single most common bug in unattended agents. Alert someone if the expected `"07:30 daily report completed"` heartbeat never arrives.

```note pitfall Nobody is watching at night
An agent starts by itself every 15 minutes. The one from 7:00 is still working when the next one starts at 7:15. Now customers get the same email twice. Or something is broken, and it tries again 60 times and uses up a lot of money. In the morning, nobody knows what happened.

So only one may run at a time. Limit the steps and the money. And have it report when it is finished, so that you notice if it doesn't.
```

## Judge the way, not only the result

How do you find out whether all this works?

It isn't enough to look at the result. An agent can pay out the right amount, and on the way it has looked at the data of three strangers. Or it has guessed forty times and was lucky in the end. So look at two things: the **end state** (is the result right?) and the **trajectory** (was the way there all right?).

But don't demand exactly the same steps each time. There are often several good ways. Check what must **always** be true:

- It checked if a return is allowed **before** it paid.
- It never looked at another customer's data.
- After an error, it found a way to go on.
- It needed no more than fifteen steps.

```note contexttrace Where you will build this
In **Agent harness**, you build everything in this chapter:

- `skills.py` shows only short descriptions, until one is needed
- `toolbox.py` lets the agent search for rare tools
- `hooks.py` enforces rules that always apply
- `offload.py` puts long results into files
- `tasklist.py` keeps the list of what is still to do
- `clock.py` starts jobs at the right time, and never two at once
```

## What to remember

- The model does one step of five. The other four are your harness.
- Load skills and tools when they are needed, and add new tools at the end of the list.
- Put long results into a file, and show the model only the beginning.
- What must never happen belongs in a hook, not in the prompt.
- For runs without supervision: a lock, a budget, few permissions, and an alarm if the report does *not* arrive.

You now have an agent that works. How well does it work, and would you notice if it got worse? [The next chapter](#/c/evaluation) begins with measuring. To build every part of this chapter, take [the agent harness](#/b/agent-harness).

```quiz
Q: An agent must never write to the production database. Where does this rule belong?
- In the system prompt, in capitals > Followed nearly always. The one exception makes the news.
- In a skill > It is only read when the skill is opened.
+ In a hook, and in the rights of its database account > Two locks that do not depend on what the model believes. Say it in the prompt as well, so that it plans around it.
> Prompts explain. Code and permissions enforce.

Q: After connecting four MCP servers, the agent picks wrong tools. What do you do first?
- Switch to a larger model > It may hide the problem for a while, at a higher price.
+ Count which tools are used, remove the rest, merge the similar ones > Fewer choices, fewer mistakes, fewer tokens.
- Write longer descriptions for all of them > This makes the crowded part of the context larger.
> Fix the menu before you change the guest.
```
