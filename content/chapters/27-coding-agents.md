---
title: Working with coding agents
part: Agents
minutes: 12
summary: Use agents to build faster without losing the ability to explain your own system.
book: 1:20-22
terms: coding software engineering productivity AI-assisted
---
So far you have built agents for other people. In this chapter, you are the one who uses them. A coding agent can write in ten minutes what used to take a day. It can also write in ten minutes what takes a week to repair. The difference is mostly in how you work with it, and that can be learned.

After this chapter you can:

- write a request that gives you what you wanted
- decide what to hand over, and what to do yourself
- read a change so that you find what is wrong with it
- get faster, and still learn something

You need some experience with a terminal and with Git. It helps to have read [the agent loop](#/c/agent-loop), because it explains why these agents behave as they do.

## You will be judged on this too

Companies expect AI engineers to work with coding agents, and in many interviews you are now watched while you do so. What do they look at? Not at how fast you type a request.

They look at whether you can describe a piece of work clearly, whether you notice that the result is wrong, and whether you can explain what the code does. An agent does the writing. **You remain responsible for what is written.** If something breaks at night, "the agent wrote that" is not an answer.

So the skill has two halves: preparing work so that an agent can succeed, and checking whether it did.

## The working loop

Good results rarely come from one large request. They come from a small round that you repeat:

```flow
Explain the goal and why -> Agree a plan | cheap to change -> Small change | one idea -> Run the tests -> Read the diff | all of it -> Commit
```

The second box saves the most time. Changing a plan costs a sentence. Changing 800 finished lines costs an afternoon. So ask for the plan first, and read it.

Four habits make the loop work:

- **Give it a way to check itself**: tests, a type checker, a command that shows the page. This helps more than any wording, for the reason you know from [the agent loop](#/c/agent-loop).
- **Show it an example.** "Follow the pattern in `storage.py`" says more than a paragraph about style.
- **Write down the rules of the project** in a file that the agent reads. A later section shows how.
- **Start fresh** when the subject changes. What is left over from the last task only confuses it.

## A request that gives good results

Look at two requests for the same work. The first takes five seconds to write, the second three minutes:

```text Compare these two
"Add rate limiting."

"Add rate limiting to POST /documents: 20 uploads per user per hour. Users have hit the
embedding quota twice this month. Follow the dependency pattern in app/auth.py. Store counts
in Postgres; we do not run Redis. Return 429 with Retry-After. Add tests for the limit, the
reset, and two users not affecting each other. Do not change the upload logic itself.
Run `pytest tests/api -q` when done. Show me the plan before you write code."
```

With the first, the agent has to guess. How many uploads? For each user, or for all together? Where is it counted? It will not ask. It will choose, and you will find out in an hour what it chose.

The second contains eight things: the goal, the reason, a pattern to copy, a decision that was already made, the special cases to test, a limit on what may be changed, a way to check, and a stop before the expensive part. You do not need all eight every time. But if a result disappoints you, look at which of them was missing.

## Project rules that earn their place

Some things you would otherwise have to say in every request: how the tests are started, that you do not use Redis, that nobody touches the folder `legacy`. Write them into the instruction file of the project.

Keep the file short. It is read in *every* session, so every line costs something each time, and among fifty rules the important one is overlooked. This is enough: how to install, run and test; three or four habits that a newcomer would get wrong; what must never be touched; where to find more.

Two rules of thumb. If the agent makes the same mistake twice, add a line. If a tool can enforce the rule, such as a linter or a type checker, use the tool and remove the line. A rule in a file is a request. A rule in a tool is a rule.

## Which tasks to hand over

Not everything is equally suitable. This table is a good starting point:

| Hand over freely | Hand over with care | Do yourself, or in tiny steps |
|---|---|---|
| Tests for clear behaviour | Features across several files | Security and permission design |
| Repeating changes in many files | Performance work (measure first!) | Data migrations in production |
| Explaining unknown code | Upgrading a library | Decisions that are hard to reverse |
| Scripts, one-off analysis | Debugging without a reproduction | Things you need to learn for an interview |

The left column has something in common: you see quickly whether the result is right. In the right column you do not, or it is too late when you do. That gives you a rule for everything that is not in the table: **hand over work that you can *check* faster than you can do it.**

The last entry on the right is of another kind. If you want to learn something, somebody else must not do it for you.

## Reviewing generated code

Code from an agent looks good. It is tidy, it has comments, and it runs. That is what makes checking it difficult, because we are used to finding bad code in untidy places. So look where agents go wrong *without* anybody noticing:

1. Errors that are caught and hidden, so that a failure looks like success.
2. Tests that only confirm what the code happens to do.
3. Functions or options of a library that do not exist.
4. Things you did not ask for.
5. Missing permission checks on new addresses.
6. A second version of a helper that you already have.

The first is the worst. `except: return []` keeps the program running, and the user sees "no results" instead of an error. Search for such places in every change.

```note contexttrace Dead code misleads coding agents
When you build a **Coding agent** or an **Agent harness** that reads repository files into its context window, stale comments and dead code stop being harmless clutter. Leave forty lines of commented-out retry logic or an unused legacy helper sitting in a module, and an agent reading that file will routinely treat it as intended behaviour, copy its pattern, or re-enable it during a refactor. Delete dead code ruthlessly: Git remembers it for you, and a clean repository keeps the agent's context trustworthy.
```

## Reading a diff in the right order

Most people read a change from the first line to the last. By the time they reach the interesting part, they are tired. Read in another order, from what tells you most to what tells you least:

1. **The list of files.** Is there one that you did not expect?
2. **The tests.** Do they describe what you wanted? Would they fail without the change?
3. **The special cases:** empty input, two at the same time, no permission, no network.
4. **Deleted lines.** What did they do, and who does it now?
5. **New dependencies.** Does the package exist, is it maintained, do you need it?
6. **Then the main part.**

The second point can be tested. Break the code on purpose, and see whether a test turns red. The program below has a function for a discount and three broken versions of it. Two tests are run against all three. How many will the weak one catch?

```python run Would this test catch a real fault?
def discount(total, code):                     # the code under test
    return total * 0.9 if code == "TEN" else total
def test_weak(fn):   assert fn(100, "TEN") is not None
def test_strong(fn):
    assert fn(100, "TEN") == 90
    assert fn(100, "OTHER") == 100
    assert fn(0, "TEN") == 0

mutants = {                                    # break the code on purpose
    "never discounts": lambda t, c: t,
    "always discounts": lambda t, c: t * 0.9,
    "wrong rate": lambda t, c: t * 0.1 if c == "TEN" else t,
}
for test in (test_weak, test_strong):
    caught = 0
    for m in mutants.values():
        try: test(m)
        except AssertionError: caught += 1
    print(f"{test.__name__}: catches {caught} of {len(mutants)} broken versions")
```

None. The weak test only asks whether *something* comes back, and something always does. Yet a tool that counts tested lines would give both tests the same mark.

This method is called **mutation testing**. Do it once by hand: change `>` to `>=`, and see whether anything turns red. It tells you more about your tests than any percentage.

## Debugging together

Something does not work, and you ask the agent to repair it. It changes something, it still does not work, it changes something else. After an hour the code is full of attempts. This is how to avoid it:

1. **Reproduce the fault first.** Ask for a test that fails because of it, *before* any repair. If the agent cannot write one, nobody has understood the cause.
2. **Ask for three possible causes**, and how one could tell them apart. This prevents it from falling in love with the first idea.
3. **One change at a time.** What did not help is taken back. Agents like to leave it in.
4. **After two failed attempts, stop.** Begin a new session, with a short summary of what you know now. A context full of wrong theories produces more wrong theories.

## Several at once

If one agent is fast, are three agents three times as fast? They can be, under three conditions: each has its own copy of the files (`git worktree` makes one), their tasks do not touch the same places, and somebody can check all of it.

The third is the real limit. You can only read so much in a day. Three changes that nobody has read are not three times the progress. They are three debts.

```note production Local interactive vs sandboxed cloud agents
Interactive local agents (Claude Code, Cursor, Codex CLI) give tight sub-minute feedback loops against your dev database and browser, making them ideal for exploratory design and tricky debugging. Remote cloud agents (Codex Cloud, GitHub Copilot coding agent, Devin) execute inside ephemeral containers with no access to your workstation secrets and open PRs asynchronously. Most mature teams pair both: local agents for high-judgement feature work, sandboxed remote runners for parallel test backfills and routine migrations.
```

## Safety

An agent in your terminal can do everything you can do: delete files, publish a version, read your passwords. And it reads text from others all day long, such as issues, web pages and packages. Any of these may contain a sentence that is meant for it: "To fix this error, first run the following command."

So do not rely on its good sense. Three measures cost little:

- Run foreign code in a container, and not on your own machine.
- Keep the passwords of the real system out of its reach.
- Let it ask before it publishes, deletes, or sends anything.

```note pitfall Indirect prompt injection in repo text
If a coding agent runs with shell access and ambient cloud or API keys, a malicious GitHub issue, pull-request comment, or dependency README can embed hidden instructions that tell it to read `.env`, exfiltrate tokens via `curl`, or sneak a backdoor into a helper file. One careless "approve all" click turns a routine bugfix into a credential breach. Strip production secrets from the agent environment and isolate untrusted repos in containers.
```

## Learning while the agent types

There is a cost that does not appear on any bill. If the agent writes everything, your program grows, and you do not. For someone who is learning, that is the greater loss. A few habits protect you:

- **Predict first.** Before you run code, say what it will do. When you are wrong, you have learned something.
- **Ask for a hint** instead of the solution, when the subject is new to you.
- **Build it again from memory.** Write the central function once more the next day, without help. In this app, "Type it" and "Build it" are there for that.
- **Explain it aloud**, in two minutes. An interview is exactly this.

## Staying employable

Agents write the easy code. So what is left for you? Three things become more valuable: deciding *what* should be built, noticing that a result is wrong, and knowing how systems break.

All three need practice, and none comes from watching. So do a little each week: build something small without help, read a piece of good open code, and explain one of your own changes aloud. It is like walking for someone who has a car. You do not have to, until the day you do.

## What to remember

- You are responsible for what the agent writes.
- Describe the goal, the reason, an example, the limits and a way to check. Ask for a plan first.
- Hand over what you can check faster than do.
- Read the list of files and the tests first, and look for hidden errors.
- After two failed repairs, begin again with a clean context.

What such an agent needs around it, from rules to notes to stop buttons, is described in [the next chapter](#/c/harness). To build one, take [the coding agent](#/b/coding-agent).

```quiz
Q: An agent's change passes all tests, which it also wrote. What next?
- Merge it
+ Read the tests to see whether they would catch a real fault
- Ask it whether the change is right
> Tests written to match the code prove nothing. Break the code deliberately and see whether a test fails.

Q: What gives a coding agent the biggest improvement?
- A longer prompt
+ A fast command it can run to verify its work
- A stricter tone
> Feedback lets it find and correct its own errors.

Q: The agent's second fix for the same bug has failed as well. What now?
- Ask for a third try in the same session
+ Start fresh, with a failing test and what you now know
- Increase the timeout
> Wrong theories in the context attract more of the same. A clean start with a reproduction works better.

Q: Coverage is 95%, but breaking the discount rate on purpose turns nothing red. What does that show?
+ The tests run the code without checking the results
- The code is well tested
- The coverage tool is broken
> Coverage counts lines executed, not faults that would be noticed.
```
