---
title: Take a sentence apart
stage: The words of the language
file: cleaning.py
gives: Any question as a tidy list of words
prod: Search engines still clean text before they do anything else. If the cleaning step mangles "E-4012", nobody will be able to search for that error code.
deep: tokens#Text goes in as numbers
---
For a computer, `"Vacation?"` and `"vacation"` are as different as "cat" and "dog". Before we can compare sentences, they have to look alike.

A **list** holds several values in order: `["how", "do", "i"]`. A **loop** does something for each of them. Read `for letter in text:` aloud: "for each letter in the text, do this".

```build
=== task
`clean(text)` gives the words in small letters, without punctuation. `"How do I get VACATION?"` becomes `["how", "do", "i", "get", "vacation"]`. Keep letters and digits, and turn everything else into a space.
=== starter
def clean(text: str) -> list[str]:
    kept = ""
    for letter in text:
        if letter.isalnum():
            kept = kept + letter
        else:
            kept = kept
    return kept
=== lines
for letter in text: :: `text.lower()` gives the same text in small letters. The dot means: "text, do this with yourself".
kept = kept :: This is for signs such as `?` or `-`. Leaving them out would glue "e-mail" into "email" and "yes,no" into "yesno". A space keeps the words apart.
return kept :: This is still one long text. `.split()` cuts it into a list at the spaces.
=== check
A list of words :: clean("how do i") == ["how", "do", "i"] :: `return kept.split()`
Small letters :: clean("VACATION") == ["vacation"]
No punctuation :: clean("Vacation, please!") == ["vacation", "please"]
Signs separate words :: clean("yes,no") == ["yes", "no"]
Nothing in, nothing out :: clean("?!") == []
=== helpers

=== hint
Three small changes: `.lower()` in the loop, `kept + " "` in the `else`, `.split()` at the end.
=== solution
def clean(text: str) -> list[str]:
    kept = ""
    for letter in text.lower():
        if letter.isalnum():
            kept = kept + letter
        else:
            kept = kept + " "
    return kept.split()
```

```play See it cut
text words = How do I get VACATION? :: A sentence
===
from cleaning import clean
import view
view.tokens(clean(words))
```
