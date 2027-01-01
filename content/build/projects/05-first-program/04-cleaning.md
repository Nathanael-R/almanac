---
title: Clean text: turn a sentence into words
stage: The words of the language
file: cleaning.py
gives: Any question as a tidy list of words
prod: Search engines still clean text before they do anything else. If the cleaning step mangles "E-4012", nobody will be able to search for that error code.
deep: tokens#Text goes in as numbers
---
The help desk will have to notice that a typed question resembles one it knows. That is harder than it sounds, because a computer compares text letter by letter:

```python
print("Vacation?" == "vacation")
print("vacation" == "vacation")
```

```output
False
True
```

`True` and `False` are Python's words for yes and no. A capital letter and a question mark are enough to make two texts different. So before you compare anything, you bring all text into the same simple form: small letters, no punctuation, cut into words.

## Things a string can do for you

A string has built-in functions of its own. You call them with a dot after the string:

```python
print("VACATION".lower())
print("how do i".split())
print("a".isalnum(), "7".isalnum(), "?".isalnum())
```

```output
vacation
['how', 'do', 'i']
True True False
```

- `.lower()` gives the text in small letters.
- `.split()` cuts a text at its spaces and gives a list of words. Several spaces in a row count as one.
- `.isalnum()` is true for letters and digits ("alphanumeric") and false for everything else.

## A loop also works on text

You used `for` on a list. It works on a string as well, and then it goes through the text one character at a time. Together with `if` and `else` you can treat each character differently. `else` is the path for when the condition is **not** true:

```python
kept = ""
for letter in "a1-b2":
    if letter.isalnum():
        kept = kept + letter
    else:
        kept = kept + "_"
print(kept)
```

```output
a1_b2
```

`+` joins two strings. The variable `kept` starts empty and grows by one character per round. It is the same collecting pattern as with the list in the last lesson, only with text.

```predict
Q: You want to clean `"yes,no"`. If you simply leave out the comma, what do you get, and is that a problem?
- `yes` and `no`, which is fine >> Nothing separates them any more, so `.split()` finds no place to cut.
+ `yesno`, one word that nobody will ever search for >> A comma often stands between two words. Replacing it with a space keeps them apart.
- An error >> Python does not mind. The result is just wrong, without any warning.
```

```build
=== task
`clean(text)` returns the words of a text in small letters and without punctuation. `"How do I get VACATION?"` becomes `["how", "do", "i", "get", "vacation"]`.

The loop is in place and already keeps letters and digits. Three things are missing:

1. Go through the text in small letters.
2. For every other character, add a space instead of nothing.
3. At the end, return a list of words and not one long text.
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
for letter in text: :: Loop over the text in small letters instead. `.lower()` gives you that.
kept = kept :: This drops characters such as `?` and `,` completely, which glues words together. Add a space to `kept` here.
return kept :: This is still one long text. Cut it into words with `.split()`.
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

## What you can do now

Every question now arrives as a list of plain words, however it was typed. Search engines do the same step, and they have to be careful with it: a cleaning rule that breaks the error code `E-4012` into `e` and `4012` makes that code hard to find.

With two sentences in this form, you can finally compare them. That is next.

```play See it cut
text words = How do I get VACATION? :: A sentence
===
from cleaning import clean
import view
view.tokens(clean(words))
```
