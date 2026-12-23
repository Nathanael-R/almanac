---
title: Harness engineering
part: Agents
minutes: 13
summary: Skills, tools on demand, hooks, long results, steering and unattended runs. Everything around the model that makes an agent dependable.
book: 6:275-306
terms: agents tools planning reflection memory system failures control
---
## What a harness does

Two products use the same model. One finishes the job, the other wanders off. The difference is the [[harness]]: what the model gets to see, what it may do, and what happens when something goes wrong.

```flow One step of an agent
See | prompt, history, menu of tools -> Decide | the model -> Check | hooks, permissions -> Act | tool, sandbox -> Record | shorten, save, count
```

The model does one of these five. You build the other four. When an agent fails, look there before you change the model.

| What you see | Where to look |
|---|---|
| Ignores your procedures | Skills: is the description clear about *when*? |
| Calls the wrong tool | Too many, or two that look alike |
| Does something forbidden | A rule in the prompt that should be a hook |
| Gets slower and more confused | Long results left in the context |
| Says "done" too early | No list, and nothing that checks the result |

## Skills: know-how in a folder

An [[agent-skill]] is a folder with a file called `SKILL.md`. The top names it and says when to use it. The rest explains how to do the job. Scripts and longer documents can lie next to it. The [format is open](https://agentskills.io/), so one folder works in several agents.

It loads in three stages, which is [[progressive-disclosure]]:

1. **Always**: name and description, about a hundred tokens.
2. **When it fits**: the instructions. Keep them under 500 lines.
3. **When needed**: scripts and references, one at a time.

```note tip Write the description for the moment of choice
"Helps with reports" is never chosen. "Writes the weekly sales report. Use when somebody asks for sales of the week" is.
```

Tool, skill or [[mcp]]? A **tool** does something. A **skill** explains how to do something. An **MCP server** brings tools from outside. They work together: a skill can say which tools to use, and in which order.

## Tools on demand

Each connected tool costs a few hundred tokens in every request, and similar tools get mixed up. That is [[tool-overload]]. In this order:

1. Remove tools nobody uses. Your traces tell you which.
2. Merge similar ones: one `search` with a `where` field instead of six searches.
3. Only then hide the rest behind a search tool, as in the [toolbox](#/s/toolbox).

New tools go at the **end** of the list. Changing the beginning of a request makes the prompt cache useless.

## Hooks: rules in code

A [[hook]] is your function before or after an action. It holds whatever the model believes.

- **Before**: refuse, ask a person, or correct the arguments.
- **After**: hide secrets in the result, format the file, write to the log.
- **At the end**: run the tests, and send the agent back if they fail.

A hook that crashes must refuse. And it should say *why* in a sentence the model can use, or it will try the same thing ten times.

## Long results go to a file

The best-kept secret of good agents is dull: they do not keep long results in the conversation. They save them, show the first lines and the path, and look things up later. This is [[offloading]].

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

## A list, and a check at the end

Written task lists keep long work on course, because they bring the goal back to the end of the context. But a ticked list is a claim. What counts is a check that does not depend on the model: tests pass, the file exists, the total matches the source.

A crude method built on this idea is the **Ralph loop**: start the agent again and again with the same instructions and an empty context, and let files on disk carry the progress, until a check passes. It works for work with a clear test, and it burns money where there is none.

## Steering and stopping

People change their minds while the agent works. Support both:

- **[[steering]]**: a new message waits and arrives between two steps.
- **Stop**: ends now. Give every open tool call a result, such as "stopped by the user", or the next request will be refused.

Remember that stopping does not undo. If the mail is sent, it is sent. So put the risky step last, behind a question.

## Patterns, from simple to free

| Pattern | Idea | Use it when |
|---|---|---|
| Chain | Step after step, checks between | You know the steps |
| Routing | Sort first, then a specialised prompt | Clear kinds of requests |
| Parallel | Several at once, then combine | Independent parts, or votes |
| Orchestrator and workers | One plans, others do | Parts are only known on the way |
| Evaluator and optimizer | One writes, one criticises, repeat | There is a clear standard |
| Agent | The model decides every step | None of the above fits |

Take the first one that works. Each row down costs more and is harder to test.

With several agents there are two ways to share work. In a [[handoff]], the other agent takes over the conversation. With an [[orchestrator]], one agent keeps control and gets results back. If the other agent belongs to another company, [[a2a]] is the protocol: an *agent card* at a fixed web address says what it can do.

```note dated A2A
Version 1.0 appeared in March 2026, and the protocol [now belongs to the Agentic AI Foundation](https://aaif.io/blog/a2a-joins-aaif). Many teams still need no such thing: inside one company, an ordinary function call or a tool is simpler.
```

## Runs nobody watches

An agent that starts at seven, or whenever a mail arrives, has no person to ask. So decide beforehand:

- **What it may do alone**, and what waits for the morning.
- **As whom it acts.** Give it an account of its own with few rights, not yours. When it acts for a person, it gets that person's rights and no more, for a short time.
- **One at a time.** A slow run must not meet the next one.
- **A budget** in steps, money and minutes.
- **A sign of life.** "No report by 07:30" must alert somebody. Silence is the most common failure.

## Judge the way, not only the result

For agents, test two things. The **end state**: is the right thing in the database? And the **trajectory**: did it take a sensible way there? Do not demand one exact list of steps, since good ways differ. Demand what must hold: it checked the policy before the refund, it never touched other customers, it took fewer than fifteen steps.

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
