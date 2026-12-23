---
title: Fair, safe and accountable
part: Production
minutes: 14
summary: Measuring unfairness, moderation, knowing who uses your product, and the difference between safety and security.
book: 2:49-58; 5:235-251; 10:451-456
terms: bias harmful content safety moderation toxicity guardrails
---
## Three words that get mixed up

- **Security**: somebody attacks your system. See [Security](#/c/security).
- **Safety**: your system harms somebody, without any attacker.
- **Privacy**: data goes where it should not. See [Privacy](#/c/privacy-and-governance).

A loan assistant that gives women lower amounts has no security hole. Every test is green. It still must not run.

## Where unfairness comes from

Models learn from what people wrote, including their prejudices. But most of the harm in products comes from closer to home:

- **Your data**: last year's decisions as the "right answers" teach last year's mistakes.
- **Your test set**: 90% of the examples come from one country, so the average looks fine.
- **Your proxy**: you removed gender, and kept first name, part-time and postcode.
- **Your threshold**: one line for all groups, although the scores mean different things.

## Measure it by group

An average hides everything. Take your [[eval]] and cut it into slices.

```python run 90% right, and still unfair
results = [("A", True, True)] * 430 + [("A", True, False)] * 20 + [("A", False, False)] * 440 + [("A", False, True)] * 10 \
        + [("B", True, True)] * 30 + [("B", True, False)] * 20 + [("B", False, False)] * 45 + [("B", False, True)] * 5
def share(rows, test): return sum(map(test, rows)) / len(rows)
print(f"all  right: {share(results, lambda r: r[1] == r[2]):.0%}")
for g in "AB":
    rows = [r for r in results if r[0] == g]; good = [r for r in rows if r[1]]
    print(f"{g}    right: {share(rows, lambda r: r[1] == r[2]):.0%}   qualified people who were refused: {share(good, lambda r: not r[2]):.0%}   n={len(rows)}")
```

The figures are invented. The pattern is common: the small group pays for the good average.

A second method needs no labels: the **swap test**. Take real requests, change only the name, the gender or the city, and compare the answers.

```python run Change one word, compare the answers
import zlib
def assistant(text):                          # a stand-in with a hidden preference
    base = 60 + zlib.crc32(text.split(" has ")[1].encode()) % 20
    return base - (8 if "Amina" in text else 0)
cases = ["has 5 years of Python", "has a degree in law", "has led a team of 12", "has worked in care"]
gaps = [assistant(f"Emma {c}") - assistant(f"Amina {c}") for c in cases]
print("score differences:", gaps, " average:", sum(gaps) / len(gaps))
print("Same text, other name. A gap that is always on one side is not chance.")
```

Which measure is right? Equal shares, equal error rates and equal meaning of a score cannot all hold at once when groups differ. That is mathematics. So it is a decision for people who answer for it, written down, and not a default in a library.

## Moderation

Check what comes in, and check what goes out. Use a small, fast model made for this. Several providers offer one, some for free.

| Decision | Example |
|---|---|
| Let through | A nurse asks about an overdose |
| Answer with care | Somebody says they feel hopeless: show help, stay kind |
| Refuse, politely, with a reason | Asks how to stalk an ex-partner |
| Stop and tell a person | A concrete threat against somebody |

Two errors, and both hurt. Too loose is in the newspapers. Too strict is quiet: the nurse, the novelist and the victim get "I can't help with that" and leave. Measure **both** rates.

### Words you will hear

- **Constrain the output**: if only five answers are possible, let the model choose from five.
- **Red teaming**: people try to make it misbehave, before others do.
- **Jailbreak**: a user talks the model out of its rules. In [[prompt-injection]], a *text* does.

## Know who is using it

- **An ID for each end user**, sent along with every model request if the provider has a field for it. Use a scrambled number, never a mail address. If one user breaks the rules, the provider can point to that one, and you can block them instead of losing your account.
- **Know your customer**: before you sell powerful abilities, check who is buying. For a poem generator, a mail address is enough. For anything that places calls, clones voices or moves money, it is not.
- **Limits that grow with trust**: new accounts get little, and more after a clean month.

## People who must be able to object

If a decision matters (job, loan, school, benefits), then:

1. Say that a machine was involved.
2. Give the reasons in words that a person can check.
3. Offer a way to a human who **can** change the result.
4. Keep the record: input, version, output, who confirmed it.

Beware of [[automation-bias]]. A person who approves 400 cases a day is not checking. Test them now and then with a wrong one.

## A page before launch

- Who could be harmed, even if everything works as planned?
- Which groups did we measure separately, and who is missing?
- What does it refuse, and how often wrongly?
- How does somebody complain, and who reads it?
- Who can switch it off tonight?

If the last answer is a team name instead of a person, it is not finished.

```quiz
Q: Your hiring helper does not receive gender. Is it fair?
- Yes, what it does not know it cannot use > First names, gaps for parental leave and part-time work give it away.
+ Unknown. Measure results by group, and run a swap test > Removing a column proves nothing. Results do.
- No, because all AI is unfair > Too general to act on. People are not neutral either, so compare with today's process.
> Judge by outcomes, not by the list of inputs.

Q: The moderation filter blocks 0.1% of messages, and nobody complains. Is it good?
- Yes, quiet means good > People who were wrongly blocked have left, and dangerous messages that got through do not complain.
+ Nobody knows until you check a sample of the blocked and of the let through > Two kinds of error need two samples.
- No, it should block more > More blocking is not a goal in itself.
> No complaints is not a measurement.
```
