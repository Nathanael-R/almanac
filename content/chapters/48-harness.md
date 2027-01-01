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

Two products ship with the exact same frontier model underneath. One finishes messy multi-step work reliably; the other loops, hallucinates tool arguments, and gives up halfway. Usually the difference is the [[harness]] wrapped around the model: what information enters the context, what actions are allowed, what deterministic checks run between steps, and how errors are handled.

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

As an agent grows, teams instinctively dump every workflow playbook, style guide, and troubleshooting checklist into the global system prompt. Soon the prompt is ten thousand tokens long, expensive on every turn, and ignored whenever instructions compete. An [[agent-skill]] packages each procedure cleanly as its own folder containing a `SKILL.md` file: a brief header naming the skill and stating when it applies, followed by step-by-step instructions, with helper scripts and reference docs sitting alongside it. Because the [format is open](https://agentskills.io/), a single skill folder can travel unchanged across different agent hosts.

Skills stay lightweight through [[progressive-disclosure]], loading detail in three stages rather than all at once:

1. **Always loaded**: only the skill's name and short trigger description, costing roughly a hundred tokens.
2. **Loaded when relevant**: the full `SKILL.md` body once the agent decides this skill fits the user's request. Keep it focused and under 500 lines.
3. **Loaded on demand**: individual scripts, templates, or long reference files read only when a step explicitly calls for them.

```note tip Write the description for the moment of choice
The model picks a skill using its short description alone. `"Helps with reports"` blends into the wallpaper and is rarely selected. `"Writes the weekly sales report from warehouse exports. Use whenever someone asks for weekly sales numbers or regional revenue summaries"` gets picked reliably every time.
```

Teams often wonder where to draw the line between a tool, a skill, and [[mcp]]. Keep the roles crisp: a **tool** executes an action, a **skill** explains the judgement and procedure for doing a job well, and an **MCP server** plugs external tools and data into your host. They complement one another naturally: a skill often tells the agent *which* MCP tools to call, in what order, and how to double-check their output.

## Tools on demand

What is true for instructions is also true for tools: the model should see what it needs now, and not everything that exists.

Every tool connected to an agent costs a few hundred tokens on *every single turn*, and once dozens of similar tools sit side by side, selection accuracy drops sharply. That failure mode is [[tool-overload]]. Fix it in strict order of simplicity rather than reaching for fancy machinery first:

1. **Delete dead weight.** Inspect your production traces and disconnect tools that nobody actually calls.
2. **Consolidate overlapping tools.** One well-designed `search` tool with a typed `scope` parameter beats six separate search functions that constantly steal calls from each other.
3. **Load the long tail dynamically.** Only once the core menu is clean should you place rarely used tools behind a lightweight search tool that injects definitions on demand, as in the [toolbox](#/s/toolbox).

One subtle caching rule matters enormously when you load tools dynamically: always append newly discovered tool definitions at the **end** of the tool list. Inserting or reordering tools near the beginning of the request shifts the prefix and busts your prompt cache on every single turn.

## Long results go to a file

Instructions and tools go in at the start. During the work, something else fills the context.

One of the quietest secrets behind strong production agents is unglamorous: they refuse to paste huge tool outputs straight into the conversation history. When an agent runs a test suite, reads a build log, or queries 500 database rows and dumps 40,000 raw tokens into its context, two bad things happen immediately: you pay to re-read those 40,000 tokens on *every remaining turn* of the run, and the wall of noise crowds out the original goal.

Instead, the harness uses [[offloading]]: save the full output to a temporary file, show the model only the first few lines along with the file path and line count, and let it search or read specific slices if it needs more. The program below follows a run of 40 steps. In step 5 there is one large result of 40,000 tokens. Guess how many tokens are read in total if it stays in the context, and how many if it goes to a file:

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

Leaving a single big log file in the chat makes the run read more than five times as many tokens, and in practice it usually degrades reasoning quality at the exact same time.

## A list, and a check at the end

A clean context keeps the agent quick. It must also keep going in the right direction.

Over twenty or thirty steps, agents naturally lose track of what they originally set out to finish. Giving the agent a structured task list that it updates as it goes works surprisingly well, because rewriting the checklist pulls the remaining objectives back to the fresh end of the context window where attention is sharpest. Still, a checked-off list is only the model's *claim* that work is done. Real reliability comes from pairing that list with an independent, deterministic verification step that does not trust the model's word: unit tests pass, the expected output file exists and parses cleanly, or the invoice total matches the source ledger.

A blunt but surprisingly effective pattern built on this exact insight is the **Ralph loop**: restart the agent from a completely clean context over and over with the same task prompt, letting files on disk and git state carry progress forward until an automated test suite passes. It shines on tightly verifiable coding or migration tasks, and burns money rapidly anywhere you lack a crisp automated oracle.

## Hooks: rules in code

A list reminds the agent of what it should do. For what it must *not* do, a reminder is not enough.

Prompts are persuasive, not binding. If a rule truly matters (never touching production data, always redacting credentials, refusing writes outside an allowed directory), enforce it with a [[hook]]: ordinary deterministic code that your harness runs automatically around the model's actions, holding firm no matter what the model believes or what untrusted text it just read.

- **Before an action (`pre-tool`)**: block forbidden calls, pause for human approval, or normalise and validate arguments before execution.
- **After an action (`post-tool`)**: strip secrets from tool output, run a formatter on an edited file, or write a structured audit record.
- **At the end of a turn (`stop`)**: run the test suite or linter automatically, and feed any failures straight back into the loop instead of letting the agent declare victory prematurely.

Two engineering habits make hooks trustworthy. First, hooks must **fail closed**: if a security or permission hook throws an exception, the harness must refuse the action rather than letting it slip through. Second, when a hook blocks an action, return a clear one-sentence explanation telling the model *why* and what it should do instead. A cryptic `"Permission denied"` only encourages the agent to retry the same blocked call ten times in a row.

## Steering and stopping

Hooks control the agent by rules. People want to control it as well.

Long-running interactive agents cannot behave like opaque batch jobs where the user watches helplessly for three minutes. People spot wrong assumptions mid-flight and want to nudge the agent, or abort immediately. Build both controls cleanly into your harness:

- **[[steering]]**: queue a fresh user message so the harness injects it cleanly between tool steps, letting the user redirect the agent without throwing away ten steps of gathered context.
- **Stop**: cancel execution immediately when the user hits abort. One protocol detail trips up many implementations: if the model already emitted open tool calls when the user stopped, append a synthetic tool result for every open call ID (such as `"Cancelled by user"`), otherwise the provider will reject the very next message in that conversation.

And always keep physics in mind: clicking stop halts future steps, it does not undo actions already committed. Stage external or irreversible writes (sending emails, charging cards, merging pull requests) at the very end of a workflow behind an explicit confirmation step.

## Patterns, from simple to free

All of this machinery is for a full agent. Before you build it, ask once more whether you need one.

It is tempting to jump straight to a fully autonomous multi-agent loop for every problem. In production, autonomy is a cost, not a trophy: every step down this ladder buys flexibility while costing more tokens, higher latency, and harder debugging:

| Pattern | Idea | Use it when |
|---|---|---|
| Chain | Step after step, checks between | You know the steps |
| Routing | Sort first, then a specialised prompt | Clear kinds of requests |
| Parallel | Several at once, then combine | Independent parts, or votes |
| Orchestrator and workers | One plans, others do | Parts are only known on the way |
| Evaluator and optimizer | One writes, one criticises, repeat | There is a clear standard |
| Agent | The model decides every step | None of the above fits |

Pick the highest row in that table that genuinely solves your problem, and move downward only when real failure cases force your hand.

```note production Custom loop vs hosted agent SDKs and durable runtimes
A 100-line hand-written loop with typed tools, file offloading, and pre/post hooks is transparent and trivial to debug. Once you need crash recovery across human-approval pauses, isolated execution, or standardised traces across teams, production stacks usually pair a lightweight agent runtime (`Claude Agent SDK`, `OpenAI Agents SDK`, `Pydantic AI`) with durable workflow engines (`Temporal`, `Inngest`, `LangGraph`) and microVM sandboxes (`E2B`, `Modal`) so container restarts never orphan live tasks.
```

When a workflow genuinely benefits from multiple specialised agents, there are two main ways to divide control. In a [[handoff]], the active agent transfers the whole conversation to a specialist that takes over talking to the user. With an [[orchestrator]], a parent agent keeps ownership of the conversation, delegates narrow sub-tasks to worker agents, and synthesises their results. When you need agents across *different companies or trust boundaries* to collaborate, [[a2a]] provides a standard wire protocol built around an *agent card* published at a well-known URL advertising each agent's capabilities.

```note dated A2A
Version 1.0 appeared in March 2026, and the protocol [now belongs to the Agentic AI Foundation](https://aaif.io/blog/a2a-joins-aaif). Most engineering teams still do not need cross-company agent protocols: inside a single organisation, an ordinary function call, queue, or internal tool is far simpler to build and debug.
```

## Runs nobody watches

The hardest test for a harness is a run without anybody at the screen.

Moving an agent from an interactive chat box to a 7 a.m. cron job or an incoming-webhook trigger changes the risk profile completely: nobody is sitting at the screen to notice a weird loop or answer a clarifying question. Decide five boundaries upfront before turning an unattended agent loose:

- **Autonomous scope versus human queue**: define explicitly which actions may finish silently and which ones pause as drafts awaiting morning review.
- **Least-privilege identity**: run scheduled agents under a dedicated service account with minimal permissions, never under an engineer's personal admin token. When acting on behalf of a specific user, mint short-lived credentials scoped strictly to that user's rights.
- **Concurrency locks**: ensure only one run per target executes at a time so a slow 7:00 run never collides with the 7:15 trigger and double-processes the same inbox.
- **Hard budgets**: enforce strict caps on tool steps, dollar spend, and wall-clock minutes inside the harness so a confused run terminates cleanly.
- **Dead-man's-switch monitoring**: silent failure is the single most common bug in unattended agents. Alert someone if the expected `"07:30 daily report completed"` heartbeat never arrives.

```note pitfall Unbounded cron agents loop budgets and duplicate writes
Scheduling an unattended agent without a concurrency lock, hard step cap, and idempotency key invites quiet disasters. When a slow 07:00 run overlaps the 07:15 trigger, or a flaky downstream API returns a 500 error that the model retries 60 times, duplicate runs send customer emails twice, burn hundreds of dollars in tokens before morning, and vanish silently if nobody monitors completion heartbeats. Enforce step caps, dollar ceilings, and distributed locks in harness code.
```

## Judge the way, not only the result

How do you find out whether all this works?

Checking only the final answer of an agent misses dangerous near-misses: an agent might issue the exact right refund after accidentally querying three other customers' records first, or burn forty steps guessing arguments before getting lucky. Evaluate two things together: the **end state** (is the database, file, or reply right?) and the **trajectory** (was the route there safe and sensible?).

Avoid asserting one brittle, exact sequence of tool calls, because smart models find legitimate shortcuts. Instead, assert trajectory *invariants* that must always hold: it verified return eligibility *before* issuing the refund, it never queried another tenant's data, it recovered cleanly from a simulated tool error, and it finished within fifteen steps.

```note contexttrace Inside Almanac's Agent harness
Every mechanism in this chapter maps one-to-one onto **Agent harness**. `skills.py` (`catalogue` and `open_skill`) shows only trigger summaries until a task matches; `toolbox.py` (`Toolbox.search`) loads niche tools on demand; `hooks.py` (`before`, `after`, `inside_only`) enforces company rules in code around every call; `offload.py` (`shorten`, `read_part`, `find`) saves oversized outputs to files; `tasklist.py` (`Tasks`) keeps multi-step checklists visible; and `clock.py` (`decide`) schedules unattended runs with overlap locks so a slow 07:00 job never collides with the next tick.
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
