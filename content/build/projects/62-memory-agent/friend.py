"""A stand-in for the model. It can only use what the prompt tells it, like a real one."""
import re


def reply(prompt, text):
    know = dict(re.findall(r"^(\w+): (\w+) \(day", prompt, re.M))
    t = text.lower()
    if re.search(r"\b(eat|snack|food)", t):
        return f"How about fruit? No {know['allergy']}, I remember." if "allergy" in know else "How about a peanut bar?"
    if "weather" in t: return f"It is sunny in {know['city']}." if "city" in know else "Where do you live?"
    if "name" in t: return f"You are {know['name']}." if "name" in know else "I don't know your name yet."
    return "Good to know." if "?" not in t else "I am not sure."
