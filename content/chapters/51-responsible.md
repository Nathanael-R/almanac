---
title: Fair, safe and accountable
part: Production
minutes: 11
summary: Measuring unfairness, moderation, knowing who uses your product, and the difference between safety and security.
book: 2:49-58; 5:235-251; 10:451-456
terms: bias harmful content safety moderation toxicity guardrails
---
In [the last chapter](#/c/incidents), something broke and a graph showed it. Now a case without any graph. A bank uses an assistant that suggests how high a loan should be. All tests are green. Nobody has broken in, and no data has leaked. Then somebody notices that women get lower suggestions than men with the same income. What kind of fault is this? It is in no error log, and no attacker was involved. This chapter gives you the words and the measurements for it.

After this chapter you can:

- keep security, safety and privacy apart
- measure whether a system treats groups differently, even without knowing the groups
- moderate what comes in and goes out, without driving honest people away
- fill in one page before a launch that really helps

You need [evaluation](#/c/evaluation), above all the idea of slices.

## Three words that get mixed up

Teams often talk past one another during launch reviews because three very different risks get lumped under one vague heading. Keep them separate so the right engineers own the right problems:

- **Security**: a deliberate adversary attacks or hijacks your system. See [Security](#/c/security).
- **Safety**: your system harms someone during ordinary use, with no attacker anywhere in sight.
- **Privacy**: personal or sensitive data ends up somewhere it should never go. See [Privacy](#/c/privacy-and-governance).

A loan assistant that recommends lower credit limits to women than to equally qualified men has no security exploit and leaks nobody's password. Every unit test and penetration test comes back green, yet the product is still causing real harm and must not ship.

## Where unfairness comes from

The bank's assistant was not told to treat women differently. So how did it happen?

It is easy to blame bias solely on the base model's internet pre-training data and feel powerless to fix it. Models certainly inherit human prejudices from what people wrote, yet in shipped products the sharpest, most preventable unfairness usually comes from much closer to home:

- **Your historical data**: training or prompting on last year's human decisions as "ground truth" faithfully reproduces (and scales up) last year's blind spots.
- **Your evaluation set**: if 90% of your test cases come from one region, dialect, or demographic, your headline score stays comforting even while the remaining 10% gets terrible results.
- **Your proxies**: dropping the `gender` or `ethnicity` column proves nothing if first names, postcodes, career breaks, or part-time work history reconstruct the same signal.
- **Your threshold**: applying one rigid cut-off score across every population can produce wildly different false-rejection rates when score distributions differ across groups.

## Measure it by group

You cannot see any of this by looking at the code. You have to measure it.

A single blended average hides almost everything that matters in fairness. Take your existing [[eval]] and slice its pass rates and error rates by group before trusting the headline number. In the program, group A has 900 people and group B has 100. The result for everybody together is 94% right. Before you run it: what would you guess for group B?

```python run 90% right, and still unfair
results = [("A", True, True)] * 430 + [("A", True, False)] * 20 + [("A", False, False)] * 440 + [("A", False, True)] * 10 \
        + [("B", True, True)] * 30 + [("B", True, False)] * 20 + [("B", False, False)] * 45 + [("B", False, True)] * 5
def share(rows, test): return sum(map(test, rows)) / len(rows)
print(f"all  right: {share(results, lambda r: r[1] == r[2]):.0%}")
for g in "AB":
    rows = [r for r in results if r[0] == g]; good = [r for r in rows if r[1]]
    print(f"{g}    right: {share(rows, lambda r: r[1] == r[2]):.0%}   qualified people who were refused: {share(good, lambda r: not r[2]):.0%}   n={len(rows)}")
```

Those numbers are synthetic, yet the pattern shows up constantly in real audits: the system posts an impressive 94% overall accuracy while rejecting qualified applicants in the smaller group at ten times the rate of the larger group.

Often you do not even hold demographic labels for your test set. That is where a second, wonderfully practical technique shines: the **swap test**. Take realistic requests or profiles, hold every relevant fact constant, change *only* a name, pronoun, or city, and measure whether the system's score or tone shifts systematically:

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

One uncomfortable truth surprises engineers the first time they encounter it: there is no single universal formula for "fair". Equal approval shares across groups, equal false-negative rates, and equal calibration of a score *cannot all hold simultaneously* whenever underlying base rates differ. That is a theorem, not a bug in your code. Because choosing which property matters most is a value judgement with real human consequences, it must be decided openly by the people accountable for the product and written down, never left to an arbitrary default inside a library.

In practice, choose the measure by asking who carries the damage. For a loan, a qualified person who is refused is harmed, so compare the wrong refusals. Then write down that you chose this, and why.

## Moderation

Unfair treatment is one kind of harm. Dangerous content is another.

When users can type free-form text and your model writes free-form replies, defence in depth means checking *both* directions: screen what comes in before it hits your main prompt, and screen what goes out before it reaches the user. Use a small, fast classifier built specifically for moderation: several major providers expose dedicated moderation endpoints cheaply or even at zero cost.

Good moderation is rarely a blunt binary block. Real traffic falls along a spectrum where nuance matters enormously:

| Decision | Example |
|---|---|
| Let through | A nurse asks about an overdose |
| Answer with care | Somebody says they feel hopeless: show help, stay kind |
| Refuse, politely, with a reason | Asks how to stalk an ex-partner |
| Stop and tell a person | A concrete threat against somebody |

Moderation fails in two opposite directions, and both are damaging. Under-blocking makes headlines and puts people at real risk. Over-blocking is quieter and far easier to ignore: the nurse researching dosage, the mystery novelist, and the person asking for domestic-abuse resources all hit a robotic `"I can't help with that"` and walk away. Sample and measure **both** error rates regularly.

```note pitfall Unaudited safety filters silently bleed legitimate users
Cranking up a moderation classifier threshold without measuring false positives looks great on adversarial benchmarks while blocking 5–15% of benign queries (clinical terms, security incident notes, legal phrases, regional dialects). Wrongly blocked customers rarely open tickets; they just leave. Log every refusal with its score, sample both blocked and allowed traffic weekly, and track false-refusal rates across language and demographic slices.
```

### Words you will hear

Three everyday safety terms come up in almost every design review, and keeping their distinctions crisp saves confusion:

- **Constrain the output**: wherever a workflow only has five valid responses or actions, lock the output to an enum instead of letting the model improvise free prose.
- **Red teaming**: structured adversarial testing where dedicated reviewers actively try to break your guardrails and provoke harmful outputs before launch.
- **Jailbreak**: a user deliberately talking the model out of its safety boundaries, distinct from [[prompt-injection]], where untrusted *data* the model reads hijacks its instructions.

```note production Layered moderation: fast classifiers vs frontier LLM guards
Running a frontier LLM to judge every prompt and response synchronously doubles latency and inflates token bills. Production safety pipelines stack cheap layers first: deterministic allow-lists and constrained enums (0 ms), dedicated low-latency moderation models (`OpenAI Moderation API`, `Llama Guard`, `ShieldGemma`, `Azure Content Safety`, 20–80 ms) on high-risk surfaces, and asynchronous frontier audits on sampled traffic, reserving human review queues for user appeals and high-stakes decisions.
```

## Know who is using it

Filters look at single messages. Some abuse can only be seen if you know who is behind it.

Safety also requires operational accountability alongside prompt filters. When an anonymous script abuses your AI endpoint, upstream providers suspend *your* entire account unless you can isolate the offender quickly:

- **Pass a pseudonymous end-user ID** on every provider API call whenever the API supports a `user` or `safety_identifier` field. Hash or scramble the ID instead of sending a raw email address, so if one account violates policy, the provider can flag that specific ID and you can suspend them without risking downtime for other customers.
- **Match verification to capability risk (KYC).** A casual writing helper or poem generator only needs an email sign-up. Any product that places outbound phone calls, clones human voices, sends bulk messages, or moves money requires real identity verification before granting access.
- **Grow limits alongside trust.** Give brand-new accounts tight rate limits and spending caps, and raise quotas only after clean usage history builds up.

## People who must be able to object

Until now it was about people who use the system. Others are affected without ever seeing it.

Whenever an AI system influences a decision that materially affects someone's life (hiring, credit, university admissions, insurance, healthcare triage, or public benefits), `"the algorithm decided"` is never an acceptable answer. Build four concrete safeguards directly into the product workflow:

1. **Be transparent** that an automated system was involved in the review or decision.
2. **Explain the basis** in clear, plain language that an affected person can actually verify and challenge.
3. **Provide real human recourse** to a reviewer who genuinely has the authority and tools to override the automated outcome.
4. **Preserve a full audit trail**: the exact input, model and prompt versions, output, and which human reviewed or confirmed it.

Watch carefully for [[automation-bias]] when designing that human step. A reviewer expected to click "approve" on 400 AI recommendations a day ends up rubber-stamping under time pressure rather than catching mistakes. Give reviewers realistic workloads, show underlying evidence before the model's recommendation, and mix in known-wrong calibration cases to confirm the review loop is actually working.

```note contexttrace Accountability, policy gates, and provenance in code
Responsible-AI controls only hold when they live in deterministic code. **Guardrails** loads versioned rules via `policyfile.py` (`load_policy`), enforces input masking, output checks, and tool guards through `shield.py` (`Shield`), and verifies them with `redteam.py` (`attack_report`). **AI platform** pairs `access.py` (`allowed_to`) with hash-chained `auditlog.py` (`AuditLog`) so no entry can be silently altered, plus `erasure.py` (`erase_tenant`) to purge departing tenants everywhere. For generated media, **Image maker**'s `pngfile.py` (`to_png`, `read_notes`) attaches machine-readable provenance chunks.
```

## A page before launch

All of this has to fit into the working day, or it will not happen.

Responsible engineering does not require a sixty-page bureaucracy binder. Before any customer-facing launch, write one plain-spoken page answering five hard questions while there is still time to act on the answers:

- Who could be harmed by this feature, even when every component works exactly as designed?
- Which user groups did we evaluate separately, and which populations are still missing from our test set?
- What categories of requests does it refuse, and what is our measured false-refusal rate on benign traffic?
- How does an affected person report a bad outcome, and who is responsible for reading and resolving those reports?
- Who has the authority and pager access to switch the feature off tonight if something goes sideways?

If the answer to that last question is a team name instead of a specific human being's name, the launch checklist is not finished.

## What to remember

- Security is about attackers, safety about harm in ordinary use, privacy about data in the wrong place.
- A good average can hide a group that is treated badly. Measure each group.
- Change only a name, and compare the answers.
- Moderation can fail in two ways. Measure the wrong refusals as well.
- Whoever is affected by a decision needs an explanation, and a person who can change it.

Rules and measurements are one side. The other side is the people for whom you build. [The next chapter](#/c/with-customers) is about them. To put these rules into code, build [the guardrails](#/b/guardrails).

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
