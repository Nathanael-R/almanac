---
title: Privacy, law and responsible use
part: Production
minutes: 14
summary: What you may collect, what you must tell people, and the paperwork that saves you later.
book: 10:451-456; 8:377-380
terms: privacy data licensing sensitive guardrails compliance copyright
---
```note dated Not legal advice
Rules differ between countries and change often. This chapter tells you which questions to bring to a lawyer.
```

A user types: "I'm off sick with depression until May." They wanted to know whom to inform. The answer was good, and the conversation is over. But where is that sentence now? Probably in seven places, and some of them you have forgotten. In [the last chapter](#/c/security), somebody wanted to steal data. This one is about data that nobody stole, and that still should not be there.

After this chapter you can:

- follow a piece of personal data through your whole system
- delete a person's data everywhere, and prove it
- hide names from the provider without making the answer worse
- answer the questions that a lawyer or a large customer will ask

You need a rough picture of [a complete system](#/c/architecture).

## Follow the data

**Personal data** is everything that can be connected with a person: a name, an address, a voice, and also "the customer who complained on Tuesday". For each kind that you have, answer four questions. Why do we need it? Where does it go? Who can see it? When is it deleted?

The second question leads out of your house, to the provider of the model. Read its terms. Is your data used for training? How long is it kept? In which part of the world is it processed? Which other companies are involved?

Laws such as the GDPR in the EU and the Data Protection Act in Nigeria differ in detail, but share a core. You need a lawful reason. You collect no more than necessary. You keep it safe. People can see their data and have it deleted. And you take special care when it crosses a border.

## Map one piece of data

Now let us follow the sentence from the beginning. This is what a typical product does with it:

| Place | Copy | Kept for | Who can see it |
|---|---|---|---|
| `messages` table | Full text | Until the account is deleted | The user, support staff with a reason |
| Model provider | Request | According to contract, for example 30 days | Abuse review |
| Traces | Prompt and answer | 30 days | Developers |
| Memory feature | "User is on leave until May" | Until removed | The user |
| Embeddings | Vector of the message | Like the message | Nobody reads it, but it counts |
| Evaluation set | Masked copy | Years | The whole team |
| Backups | Everything above | 35 days | Two administrators |

Seven copies of a detail about somebody's health, from one sentence. Nobody meant any harm. Each copy has a sensible reason, and nobody ever looked at all of them together.

Make this table for your own product, *before* it goes live. It takes an afternoon. It usually shows one copy that nobody needs. And it is most of the answer to the questionnaires that large customers will send you.

## Collect less

The best protection for a piece of data is not to have it. So go through your table, and ask of each row whether it could be smaller:

- Would a number do instead of the name?
- Would "30 to 39" do instead of the date of birth?
- Can the text be deleted after a day, and only the figures kept?
- Can the sensitive part be done on the user's own device?

Every "yes" is something that can no longer be stolen, need no longer be deleted, and need never be explained to a court. No other measure in this chapter is so cheap.

## Delete means everywhere

"Please delete my data." You remove the row from the table `users`. Are you finished? Look at the seven rows above. The sentence is still in the traces, in the memory, in the backup, perhaps in the evaluation set.

The vectors count as well. Nobody can read them, but part of the original text can be reconstructed from an [embedding](#/c/embeddings). The hardest case is a model that was [trained](#/c/fine-tuning) with this data. You cannot take a sentence out of its weights again. That is a good reason not to train with personal data at all.

```note pitfall Forgotten copies and backup restores break compliance
Calling a consumer or free model tier without a signed zero-data-retention (ZDR) agreement can silently feed customer PII into upstream training pipelines. Just as common: deleting a user from Postgres while leaving their sentences inside `pgvector`, Redis caches, and OpenTelemetry traces, or restoring a weekly backup without replaying your tombstone deletion list, resurrecting deleted accounts. Either mistake turns a routine GDPR audit or enterprise security review into a contract-stopping breach.
```

It helps if some copies never contain anything personal. The program removes three kinds of data before a text is recorded. Read the sentence at the bottom. Which personal detail will it miss?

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

"Ada" is still there. Patterns recognise things with a fixed form, such as card numbers. For names and addresses, you need a trained model, and even that misses some. So measure how much gets through.

## Deleting, as an engineering task

Deleting by hand works once. Then somebody forgets a place. So build it like any other feature:

1. **A list** of all places with personal data, and how to delete there.
2. **A job** that goes through the list, notes each result, and repeats what failed.
3. **A check** a day later that searches all places for this person's number.
4. **A list of the deleted**, which is applied again whenever a backup is restored.

The fourth is almost always forgotten. The database breaks, somebody restores last week's copy, and all the people who were deleted since then are back.

Test it every month with an invented person who has used every feature. If you still find them somewhere afterwards, you have learned about a new place.

```note contexttrace Isolation, full erasure, masking, and provenance in code
In **AI platform**, `access.py` (`allowed_to`) checks tenant ownership before role permissions so one company never touches another's rows, `erasure.py` (`erase_tenant`) deletes across files, vectors, caches, and eval sets while retrying downed stores, and `stages.py` (`version_for`, `next_ring`) isolates risky updates to early rings. Before prompts leave your VPC, **Guardrails**'s `redaction.py` (`mask` and `unmask`) swaps PII for consistent placeholders. For generated assets, **Image maker**'s `pngfile.py` (`to_png` and `read_notes`) embeds machine-readable provenance directly inside PNG `tEXt` chunks.
```

## Reversible masking

Sometimes you need the names, but the provider does not. "Has Tunde approved Ngozi's request?" can also be answered if the two are called Person 1 and Person 2. You replace the names before sending, and put them back into the answer.

In the program, "Ngozi" occurs twice in the text. Look at whether both get the same label, and think about why that matters:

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

Both became `[PERSON_1]`. If they had different labels, the model would think of two people, and the answer would make no sense.

The limits are the same as before: some names are missed. And sometimes the content gives a person away without any name, as in "the only surgeon in Akure". So this lowers the risk. It does not make the data anonymous, and you must not call it that.

```note production Zero-data-retention clouds vs local PII scrubbing
For regulated workloads (healthcare, finance, EU enterprises), cloud-hosted model endpoints with signed DPAs, regional pinning, and ZDR (`AWS Bedrock`, `Google Vertex AI`, `Azure AI Foundry`, or direct Anthropic/OpenAI enterprise agreements) eliminate training-use risk while keeping frontier quality. When regulated fields must never leave your VPC, combine an in-process scrubber (`Microsoft Presidio` plus domain regex/NER) or self-hosted open weights (`vLLM` inside your private subnet) with an audited miss rate.
```

## The EU AI Act

So far it was about data. There are now also laws about AI itself. The best known is the AI Act of the European Union. It applies if people in the EU use your system, no matter where you are. How much you must do depends on how much harm is possible:

| Level | Examples | Duty |
|---|---|---|
| Prohibited | Social scoring, manipulation | Do not build it |
| High risk | Hiring, credit, education, medical devices | Risk management, data quality, logs, human oversight |
| Transparency | Chatbots, generated media | Tell people |
| Minimal | Spam filters, games | None |

Most products are in the lower two rows. A chatbot, for example, has to make clear that it is one. If you help to decide who gets a job, a loan or a place at a university, you are in the second row, and then this becomes a project of its own. Find out early in which row you are, because it can change the whole plan.

```note dated Dates moved in 2026
An amendment adopted in July 2026 postponed the high-risk duties to 2 December 2027 for stand-alone systems and 2 August 2028 for AI inside regulated products. Other parts already apply. Check the current text before planning around a date.
```

## Fairness

A system can obey every rule about data, and still treat people unequally. An assistant that understands American English perfectly and Nigerian English badly has an average that looks fine.

So measure the quality separately for groups and languages. Look especially at *wrong refusals*, because those people often do not complain. They simply go away. And if a decision about a person is involved, there has to be a human whom they can reach and who can change it.

[The chapter on responsibility](#/c/responsible) shows how to measure this, and why "fair" can mean several things.

## Oversight that is real

"A person checks every decision." This sentence is in many documents. Now picture this person. They see 400 cases a day, and the machine's answer is already filled in. After an hour they click "OK" without reading. People tend to agree with a suggestion, and this has a name: **automation bias**.

Real oversight needs four things: enough time, the evidence and not only the result, the right to disagree without trouble, and now and then a case that is known to be wrong, to see whether it is noticed.

And it can be measured. Count how often people decide differently from the machine. If it is 0%, the machine is probably not perfect. The people are not looking.

## Copyright and licences

With each thing you use or produce, there is the question of whether you may. Look at three licences:

- **The model's.** "Open weights" does not mean "for any purpose". Some forbid commercial use, or use above a certain size.
- **The data's.** That a text is on the internet does not mean that you may train with it. Write down where every data set comes from.
- **The output's.** Read what the provider says about the use of the results.

And do not imitate living artists or real people without their permission, even if the model can do it perfectly well.

## Risk assessment in one hour

Large companies have long forms for risks. For most products, one hour with three people is worth more. Ask:

- Who could be harmed, including people who never use the product?
- What is the worst answer that it could realistically give?
- Who would believe it?
- How would we find out?
- What can the person concerned do?

Write down the five worst cases. Next to each, write what you have done about it, and what you *accept*. Accepting a risk is not a weakness, if it is written down and somebody's name stands next to it. Discovering later that everybody knew about it is one.

## Paperwork worth having

Most of what you wrote down in this chapter you will need again. Collect it in one place:

- **A page about the system:** its purpose, its limits, its data, the results of the evaluation, and who is responsible.
- **The list of risks**, with what was done.
- **A record** of the actions that the system has carried out.
- **A contact** for emergencies, with a telephone number.

It sounds dull. Then your first large customer sends a security form with 200 questions, and wants an answer by Friday. Those who have these four pages are done by Wednesday.

## Questions a big customer will ask

And this is what such a form contains, in the order of how often it is asked:

- Where is our data processed and stored? Is it used for training?
- Which other companies are involved?
- How do you separate your customers from each other?
- What is recorded, and for how long?
- How do you measure quality, and may we see it?
- What do you do against prompt injection?
- What happens when we ask for deletion?
- Who tested you last from outside? Whom do we call at night?

You can now answer nearly all of these. Write the answers down once and keep them up to date. A check that would take six weeks can then be finished in one.

## What to remember

- Make a table of all copies of a piece of data, before you go live.
- The safest data is the data that you do not have.
- Deleting includes vectors, caches, records, test sets and restored backups.
- Masking lowers the risk, but does not make data anonymous.
- A person who checks needs time, evidence and the right to say no.

All of this has to hold after every change as well. [The next chapter](#/c/deployment) is about making changes safely. To practise, build [the guardrails](#/b/guardrails) and [the AI platform](#/b/ai-platform).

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
