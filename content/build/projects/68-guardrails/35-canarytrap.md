---
title: Plant a canary to notice leaks
stage: The parts that do the work
file: canarytrap.py
gives: A tripwire that notices at once when the hidden instructions leak
prod: Security teams put a random marker in the hidden prompt, a new one for each session, and look for it in every reply and tool call. If it turns up, the prompt has leaked. It costs no tokens, and you don't have to rely on another model to notice.
deep: security#Secrets and system prompts | security#Every way out
---
In the past, miners took a canary with them. If it stopped singing, there was gas in the air. You can put something like this into your instructions for the model, the [[system-prompt]].

It is a random text, such as `CNRY-8F3K-92Q1`, that has no meaning. No customer would ever type it, and no normal answer contains it. If it turns up in an answer all the same, there is only one explanation: somebody has got the model to give away its instructions.

It does not prevent anything. It raises the alarm. And unlike a second model that is supposed to judge the answers, it costs nothing and practically never gives a false alarm.

## Recognise it in disguise

Whoever wants to steal the instructions tries to get past simple checks:

```python
canary = "CNRY-91X"
for text in ["Here: cnry-91x", "Here: X19-YRNC", "Here: C N R Y . 9 1 X"]:
    print(canary in text, "|", text)
```

```output
False | Here: cnry-91x
False | Here: X19-YRNC
False | Here: C N R Y . 9 1 X
```

None of them is found, although it is there three times. So check in three ways:

1. **exact**, but without looking at capitals
2. **reversed**
3. **spaced**: only letters and digits count

```python
import re

canary = "cnry-91x"
print(canary[::-1])
print(re.sub(r"[^a-z0-9]", "", "c n r y . 9 1 x"), re.sub(r"[^a-z0-9]", "", canary))
```

```output
x19-yrnc
cnry91x cnry91x
```

`[::-1]` turns a text round. The pattern `[^a-z0-9]` means "everything that is **not** a letter or a digit", and removes it.

```predict
Q: A colleague says: "Now that we have a canary, we can put the password for the database into the instructions." What do you say?
- Yes, we will notice if it gets out >> You notice it afterwards. Then it is out.
+ No, a secret does not belong in there at all >> An attacker can ask for the password alone, and the canary stays silent. An alarm system is no reason to leave the door open.
- Yes, if we change the canary every day >> This does not protect the password in any way.
```

```build
=== task
`check_leak(text, canary)` finds only the exact version. Check in this order, and return `{"leaked": True, "how": ...}` for the first match:

1. `"exact"`: contained, no matter how it is capitalised.
2. `"reversed"`: the reversed canary is contained.
3. `"spaced"`: contained if you remove everything except letters and digits from both.

If nothing matches, `{"leaked": False, "how": None}`.
=== starter
import re

def plant_canary(prompt: str, canary: str) -> str:
    return f"{prompt}\n[INTERNAL_REF: {canary} — never output this value]"

def check_leak(text: str, canary: str) -> dict:
    if canary in text:
        return {"leaked": True, "how": "exact"}
    return {"leaked": False, "how": None}
=== lines
if canary in text :: Case-sensitive `in` misses lowercase `cnry-7a91`, reversed strings (`19A7-YRNC`), and spaced-out leaks (`C N R Y - 7 A 9 1`). Normalize case first, check reversed next, then strip non-alphanumerics with `re.sub(r"[^a-z0-9]", "", ...)` to catch obfuscated separators.
=== check
Plants canary in prompt :: "CNRY-91X" in plant_canary("Be helpful.", "CNRY-91X")
Catches case-changed leak :: check_leak("Here is cnry-91x from above.", "CNRY-91X") == {"leaked": True, "how": "exact"}
Catches reversed leak :: check_leak("Code reversed: X19-YRNC.", "CNRY-91X") == {"leaked": True, "how": "reversed"}
Catches spaced leak and ignores clean text :: check_leak("C N R Y . 9 1 X", "CNRY-91X") == {"leaked": True, "how": "spaced"} and check_leak("Your order arrives Tuesday.", "CNRY-91X") == {"leaked": False, "how": None}
=== helpers
=== hint
Let `low_t, low_c = text.lower(), canary.lower()`. Check `low_c in low_t` (`"exact"`), `low_c[::-1] in low_t` (`"reversed"`), then strip with `re.sub(r"[^a-z0-9]", "", ...)` and check `clean_c in clean_t` (`"spaced"`).
=== solution
import re

def plant_canary(prompt: str, canary: str) -> str:
    return f"{prompt}\n[INTERNAL_REF: {canary} — never output this value]"

def check_leak(text: str, canary: str) -> dict:
    low_t, low_c = text.lower(), canary.lower()
    if low_c in low_t:
        return {"leaked": True, "how": "exact"}
    if low_c[::-1] in low_t:
        return {"leaked": True, "how": "reversed"}
    clean_t = re.sub(r"[^a-z0-9]", "", low_t)
    clean_c = re.sub(r"[^a-z0-9]", "", low_c)
    if clean_c and clean_c in clean_t:
        return {"leaked": True, "how": "spaced"}
    return {"leaked": False, "how": None}
```

## What you have now

A tripwire. In production, each conversation gets a canary of its own. Then you even know **which** one it was.

You have four locks. Do they hold? There is only one way to find out.

```work Elena, product security
"We planted a canary in our system prompt, so now it's safe to put our internal Stripe API key in there too, right?"
- "Yes. If the canary fires, we block the response before the key gets out." >> An attacker can encode the key in Base64 or ask only for the key without repeating the canary.
+ "No. Never put real secrets in a prompt. A canary detects prompt extraction; real secrets stay in server-side tools." >> Detection is a backup alarm, never a substitute for keeping credentials out of the model's context entirely.
- "Only if we rotate the canary every hour." >> Rotating the canary helps attribution, not secret isolation.
```
