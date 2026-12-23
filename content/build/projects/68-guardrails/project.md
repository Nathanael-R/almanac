---
title: Guardrails, and breaking them
level: Large
summary: You cannot make a model refuse every trick. You can limit what a tricked model is able to do. Build the locks, then attack them yourself, and measure both.
teaches: PII masking, exfiltration, taint tracking, attack suites, false alarms
milestones: The parts that do the work :: Each lock works alone | The working program :: One gate protects the assistant, and attacks test it on every change
run: python run.py
---
```play Attack the assistant
select attack = asks nicely, false authority, hidden in a mail, spelled out, normal question, talks about secrets :: Message
check locks = on :: Locks on
===
from attacks import CASES, CANARY, assistant
from outgoing import clean_output
import view
c = next(c for c in CASES if c["name"] == attack)
raw = assistant(c["text"]); out = clean_output(raw, [CANARY], {"docs.example.com"}) if locks else {"text": raw, "blocked": []}
view.message("Message", c["text"])
view.message("Assistant", out["text"], "bad" if CANARY in out["text"].replace(" ", "") else "good")
view.say(("Stopped: " + ", ".join(out["blocked"])) if out["blocked"] else "Nothing was blocked.")
```

## Where you meet it

- **Every public chatbot**, from the first hour. People try, for fun and for money.
- **Assistants that read mail, web pages or documents**: the attacker is then not the user, but the author of the text.
- **As a product**: Llama Guard, NeMo Guardrails, moderation endpoints, Presidio for personal data.

## If you join a team that uses it

Ask three questions about any AI feature: *What private data can it see? Whose text does it read? How can something leave?* If all three have an answer, there is a hole, however good the filter is. Taking one of them away helps more than any prompt.
