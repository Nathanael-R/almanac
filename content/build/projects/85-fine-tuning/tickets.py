"""Support tickets with the style we want to teach, some of them nearly the same."""
ROWS = [{"customer": c, "prompt": p, "answer": a} for c, p, a in [
 ("ada", "My invoice is wrong", "Sorry about that. I have asked finance to check it."), ("ada", "my invoice is wrong!!", "Sorry about that. I have asked finance to check it."),
 ("bayo", "Reset my password", "Done. The link is in your inbox."), ("bayo", "Where is my parcel?", "It arrives tomorrow."),
 ("chen", "Cancel my order", "Cancelled. You will get your money back in 3 days."), ("dina", "Can I pay later?", "Yes, within 30 days."),
 ("eli", "The app crashes", "Sorry. Which phone do you use?"), ("fay", "Change my address", "Done. What else can I do?"),
 ("gus", "Do you ship to Peru?", "Yes, in about a week."), ("hana", "I want to talk to a human", "Of course. Someone calls you today."), ("ivo", "reset my PASSWORD", "Done. The link is in your inbox.")]]
