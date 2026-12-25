---
title: Privacy, law and responsible use
part: Production
minutes: 13
summary: What you may collect, what you must tell people, and the paperwork that saves you later.
book: 10:451-456; 8:377-380
terms: privacy data licensing sensitive guardrails compliance copyright
---
```note dated Not legal advice
Rules differ between countries and change often. This chapter tells you which questions to bring to a lawyer.
```

## Follow the data

For each piece of personal data, answer: why do we need it, where does it go, who can see it, when is it deleted? Then check your model provider's terms: is your data used for training, how long is it kept, in which region is it processed, and who are their subcontractors?

Data protection laws such as the EU's GDPR and Nigeria's Data Protection Act share the same core: a lawful reason, collecting no more than necessary, security, people's rights to see and delete their data, and extra care when data crosses borders.

## Delete means everywhere

A deletion request reaches further than one table: documents, chunks, embeddings, caches, traces, evaluation sets, fine-tuning data and backups. Embeddings count, because text can be partly reconstructed from them. Fine-tuned weights are the hardest case, which is a good reason not to train on personal data.

```note pitfall Forgotten copies and backup restores break compliance
Calling a consumer or free model tier without a signed zero-data-retention (ZDR) agreement can silently feed customer PII into upstream training pipelines. Just as common: deleting a user from Postgres while leaving their sentences inside `pgvector`, Redis caches, and OpenTelemetry traces — or restoring a weekly backup without replaying your tombstone deletion list, resurrecting deleted accounts. Either mistake turns a routine GDPR audit or enterprise security review into a contract-stopping breach.
```

```python run Redact before you log
import re
RULES = [
    ("EMAIL", r"[\w.+-]+@[\w-]+\.[\w.-]+\w"),
    ("PHONE", r"\+\d[\d ()-]{8,}\d"),
    ("CARD", r"\b(?:\d[ -]?){13,16}\b"),
]
def redact(text):
    for name, pattern in RULES:
        text = re.sub(pattern, f"[{name}]", text)
    return text
print(redact("Reach Ada at ada@example.com or +234 803 555 0199, card 4242 4242 4242 4242."))
```

Patterns miss names and addresses. Add a trained entity recogniser for real use, and measure what slips through.

## The EU AI Act

It applies if people in the EU use your system, wherever you are. Duties depend on risk:

| Level | Examples | Duty |
|---|---|---|
| Prohibited | Social scoring, manipulation | Do not build it |
| High risk | Hiring, credit, education, medical devices | Risk management, data quality, logs, human oversight |
| Transparency | Chatbots, generated media | Tell people |
| Minimal | Spam filters, games | None |

```note dated Dates moved in 2026
An amendment adopted in July 2026 postponed the high-risk duties to 2 December 2027 for stand-alone systems and 2 August 2028 for AI inside regulated products. Other parts already apply. Check the current text before planning around a date.
```

## Fairness

Averages hide harm. Measure quality by group and language: does the assistant do as well in Nigerian English or Yoruba as in American English? Look at false rejections in particular. For decisions about people, provide a way to reach a human and appeal.

## Copyright and licences

Check three licences: the model's, the data's and the output's. "Open weights" may forbid your use. Keep a record of where every dataset came from. Do not imitate living artists or real people without permission.

## Paperwork worth having

- **A one-page system card**: purpose, limits, data, evaluation results, owner.
- **A risk list** with what you did about each item.
- **Audit logs** for actions the system takes.
- **An incident contact.**

It sounds dull, until a large customer sends a 200-question security form.

## Map one piece of data

Take a single sentence a user typed: "I'm off sick with depression until May." Follow it.

| Place | Copy | Kept for | Who can see it |
|---|---|---|---|
| `messages` table | Full text | Until the account is deleted | The user, support staff with a reason |
| Model provider | Request | According to contract, for example 30 days | Abuse review |
| Traces | Prompt and answer | 30 days | Developers |
| Memory feature | "User is on leave until May" | Until removed | The user |
| Embeddings | Vector of the message | Like the message | Nobody reads it, but it counts |
| Evaluation set | Masked copy | Years | The whole team |
| Backups | Everything above | 35 days | Two administrators |

Seven copies of a health detail, from one sentence. Make this table for your product *before* launch. It is also most of the answer to any security questionnaire, and it usually shows one copy that nobody needs.

## Collect less

The cheapest protection. Can the feature work with an id in place of a name? With an age group in place of a birthday? Can you drop the text after a day and keep only the numbers? Can the sensitive part be processed on the device? Each "yes" is a risk you no longer have to manage.

## Reversible masking

You can hide details from the provider and still give the user a normal answer:

```python run The model never sees the name
import re
def mask(text, names):
    table = {}
    def token(kind, value):
        for k, v in table.items():
            if v == value: return k
        k = f"[{kind}_{sum(t.startswith('[' + kind) for t in table) + 1}]"; table[k] = value; return k
    text = re.sub(r"[\w.+-]+@[\w-]+\.\w+", lambda m: token("EMAIL", m.group()), text)
    for n in names: text = re.sub(rf"\b{n}\b", lambda m: token("PERSON", m.group()), text)
    return text, table
def unmask(text, table):
    for k, v in table.items(): text = text.replace(k, v)
    return text
masked, table = mask("Ngozi (ngozi@mail.com) asks if Tunde approved. Write to Ngozi.", ["Ngozi", "Tunde"])
print("sent:   ", masked)
reply = "Dear [PERSON_1], [PERSON_2] has not approved yet."
print("shown:  ", unmask(reply, table))
```

The same person always gets the same label, so the model can still follow who did what. Limits: the finder misses some names, and the *content* may identify a person anyway ("the only surgeon in Akure"). It lowers risk. It does not make the data anonymous.

```note production Zero-data-retention clouds vs local PII scrubbing
For regulated workloads (healthcare, finance, EU enterprises), cloud-hosted model endpoints with signed DPAs, regional pinning, and ZDR (`AWS Bedrock`, `Google Vertex AI`, `Azure AI Foundry`, or direct Anthropic/OpenAI enterprise agreements) eliminate training-use risk while keeping frontier quality. When regulated fields must never leave your VPC, combine an in-process scrubber (`Microsoft Presidio` plus domain regex/NER) or self-hosted open weights (`vLLM` inside your private subnet) with an audited miss rate.
```

## Deleting, as an engineering task

1. A table of every place that holds personal data, with the query that deletes it there.
2. A job that runs all of them, records each result, and retries failures.
3. A check a day later that searches every store for the person's id.
4. A list of deleted ids that is applied again after any backup is restored. This one is nearly always forgotten.

Test it each month with an invented person who has used every feature.

```note contexttrace Isolation, full erasure, masking, and provenance in code
In **AI platform**, `access.py` (`allowed_to`) checks tenant ownership before role permissions so one company never touches another's rows, `erasure.py` (`erase_tenant`) deletes across files, vectors, caches, and eval sets while retrying downed stores, and `stages.py` (`version_for`, `next_ring`) isolates risky updates to early rings. Before prompts leave your VPC, **Guardrails**'s `redaction.py` (`mask` and `unmask`) swaps PII for consistent placeholders. For generated assets, **Image maker**'s `pngfile.py` (`to_png` and `read_notes`) embeds machine-readable provenance directly inside PNG `tEXt` chunks.
```

## Risk assessment in one hour

Ask with three people in a room: Who could be harmed, including people who never use it? What is the worst realistic answer it could give? Who would believe it? How would we find out? What can the person do about it? Write down the five worst, what you did about each, and what you *accept*. Naming an accepted risk with an owner is good governance. Discovering it later is not.

## Oversight that is real

"A human is in the loop" means little if that human sees 400 cases a day with the machine's answer already filled in. People agree with suggestions (**automation bias**). Real oversight needs time, the evidence, the authority to disagree, and some known-wrong cases mixed in, to see whether they are caught. Measure how often people overrule it. If it is 0%, they are not checking.

## Questions a big customer will ask

Keep answers ready: Where is data processed and stored? Is it used for training? Who are the subcontractors? How are customers separated? What is logged, and for how long? How do you evaluate, and may we see it? How do you handle prompt injection? What happens on deletion? When were you last tested by outsiders? Who do we call? With good answers in a shared document, a six-week review can become one week.

```quiz
Q: A user asks for deletion. You remove their documents from Postgres. What did you forget?
- Nothing
+ Embeddings, caches, traces, evaluation sets and backups
- Only the embeddings
> Copies spread through an AI system. Map them before the first request arrives.

Q: Overall accuracy is 94%. Why break it down by group?
+ One group may be served badly without moving the average much
- To raise the total
- It is only needed in the EU
> A small group with 70% accuracy barely changes an overall figure, but the harm to them is real.

Q: You restore a database from last week's backup. Which privacy step is easily forgotten?
+ Deleting again the people who were removed since that backup
- Changing the passwords
- Rebuilding the indexes
> Restoring brings deleted people back. Keep a list and apply it after every restore.

Q: Reviewers agree with the system's suggestion in 100% of 5,000 cases. What does this most likely show?
- The system is perfect
+ The reviewers are not really checking
- The reviewers are experts
> Mix in known errors. If those are approved as well, the oversight exists only on paper.
```
