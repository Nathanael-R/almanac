---
title: Working with coding agents
part: Agents
minutes: 10
summary: Use agents to build faster without losing the ability to explain your own system.
book: 1:20-22
terms: coding software engineering productivity AI-assisted
---
## You will be judged on this too

AI engineers are expected to use coding agents well. The skill is not typing prompts. It is setting up work so that an agent can succeed and you can tell whether it did.

## The working loop

```flow
Explain the goal and why -> Agree a plan | cheap to change -> Small change | one idea -> Run the tests -> Read the diff | all of it -> Commit
```

- **Give it a way to check itself.** Tests, a type checker, a command that shows the page. This makes more difference than wording.
- **Write down project rules** in a file the agent reads: how to run things, conventions, what not to touch. Keep it short, and remove rules that no longer matter.
- **Start fresh** when the topic changes. Old context misleads.
- **Point at examples**: "Follow the pattern in `storage.py`."

## Reviewing generated code

Look hardest where agents fail without raising an error:

1. Errors caught and hidden, so a failure looks like success.
2. Tests that assert whatever the code happens to do.
3. Invented library functions or options.
4. Work beyond the request.
5. Missing permission checks on new routes.
6. A duplicate of a helper you already have.

```note contexttrace Dead code misleads coding agents
When you build a **Coding agent** or an **Agent harness** that reads repository files into its context window, stale comments and dead code stop being harmless clutter. Leave forty lines of commented-out retry logic or an unused legacy helper sitting in a module, and an agent reading that file will routinely treat it as intended behaviour, copy its pattern, or re-enable it during a refactor. Delete dead code ruthlessly: Git remembers it for you, and a clean repository keeps the agent's context trustworthy.
```

## Learning while the agent types

You want a job and an understanding, not only a repository. Some habits that protect the second:

- **Predict first.** Before running generated code, say what it will do. Being wrong is where the learning is.
- **Ask for a hint** before a solution when the topic is new.
- **Rebuild from memory.** The next day, write the core function again without help. That is what "Type it" and "Build it" are for here.
- **Explain it aloud** in two minutes. Interviews are exactly this.

## Safety

An agent with a terminal has your permissions. Run untrusted code in a container, keep production credentials out of its environment, and require approval for pushes, deployments and deletions. Text in a repository, an issue or a web page can contain instructions aimed at your agent.

```note pitfall Indirect prompt injection in repo text
If a coding agent runs with shell access and ambient cloud or API keys, a malicious GitHub issue, pull-request comment, or dependency README can embed hidden instructions that tell it to read `.env`, exfiltrate tokens via `curl`, or sneak a backdoor into a helper file. One careless "approve all" click turns a routine bugfix into a credential breach. Strip production secrets from the agent environment and isolate untrusted repos in containers.
```

## A request that gives good results

```text Compare these two
"Add rate limiting."

"Add rate limiting to POST /documents: 20 uploads per user per hour. Users have hit the
embedding quota twice this month. Follow the dependency pattern in app/auth.py. Store counts
in Postgres; we do not run Redis. Return 429 with Retry-After. Add tests for the limit, the
reset, and two users not affecting each other. Do not change the upload logic itself.
Run `pytest tests/api -q` when done. Show me the plan before you write code."
```

The second takes three minutes to write and saves an hour of corrections. It contains the goal, the *why*, a pattern to copy, a decision already made, the edges to test, a boundary, a way to check, and a stop before the expensive part.

## Which tasks to hand over

| Hand over freely | Hand over with care | Do yourself, or in tiny steps |
|---|---|---|
| Tests for clear behaviour | Features across several files | Security and permission design |
| Repeating changes in many files | Performance work (measure first!) | Data migrations in production |
| Explaining unknown code | Upgrading a library | Decisions that are hard to reverse |
| Scripts, one-off analysis | Debugging without a reproduction | Things you need to learn for an interview |

A good rule: hand over work you can *check* faster than you can do.

## Debugging together

1. **Reproduce first.** Ask for a failing test that shows the bug, before any fix. If it cannot write one, the cause is not understood.
2. **Ask for three possible causes** and how to tell them apart, rather than one fix.
3. **One change at a time.** Take back what did not help. Agents tend to leave failed attempts in the code.
4. **After two failed fixes, stop.** Start a fresh session with what you have learned. A context full of wrong theories produces more of them.

## Reading a diff in the right order

1. The list of files. Anything unexpected?
2. The tests. Do they describe what you wanted? Would they fail without the change?
3. Edges: empty input, two at the same time, no permission, network failure.
4. Deleted lines. What did they do, and who does it now?
5. New dependencies. Does the package exist, is it alive, do you need it?
6. Then the main code.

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

This is **mutation testing**, and doing it by hand once ("change `>` to `>=`, does anything go red?") tells you more about a test suite than its coverage number.

## Project rules that earn their place

A good instruction file is short: how to install, run and test, three or four conventions a newcomer would get wrong, what must never be touched, and where to find more. Every line is read in every session, so it has a price. When the agent makes a mistake twice, add a rule. When a tool can enforce it (a linter, a type checker, a hook), use the tool and delete the rule.

## Several at once

Parallel agents need separate working copies (`git worktree`), separate tasks that do not touch the same files, and a person who can review it all. The last is the real limit. Three unreviewed branches are not three times the progress. They are debt.

```note production Local interactive vs sandboxed cloud agents
Interactive local agents (Claude Code, Cursor, Codex CLI) give tight sub-minute feedback loops against your dev database and browser, making them ideal for exploratory design and tricky debugging. Remote cloud agents (Codex Cloud, GitHub Copilot coding agent, Devin) execute inside ephemeral containers with no access to your workstation secrets and open PRs asynchronously. Most mature teams pair both: local agents for high-judgement feature work, sandboxed remote runners for parallel test backfills and routine migrations.
```

## Staying employable

Agents write the easy code, so your value moves to deciding *what* to build, noticing that a result is wrong, and knowing how systems fail. Keep those muscles: each week, build one small thing without help, read one piece of good open-source code, and explain one diff of your own aloud.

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
