# How a lesson is built

Every step in `content/build/projects` follows this pattern. `node tests/lessons.mjs` checks it, and runs every worked example.

The pattern comes from how other courses teach: freeCodeCamp (one idea per step, explained before it is used), The Odin Project (say why, then how), The Carpentries (decide first what somebody should be able to do), and PRIMM (predict, run, investigate, modify, make).

## The order

1. **Where we are.** The first paragraph picks up the lesson before, and names a problem that a reader can picture.
2. **The idea**, under `## ` headings, one idea each. New words and new Python are explained **before** they are needed.
3. **A worked example.** A ` ```python ` block, followed by ` ```output ` with what it really prints. It shows the idea, not the answer to the exercise. It may import the project's finished files.
4. **A question** (` ```predict `). The reader commits to an answer before touching the code. Each wrong answer explains why it is wrong.
5. **The task**, inside ` ```build `. What is there already, what is wrong with it, and what to change, as a numbered list.
6. **The recap**, after the exercise. `## What you have now` says what works, what it is good for, and which problem comes next. The last lesson of a project has `## What you have built`, and leads to the next project.

`play` and `work` blocks come after the recap.

## The first page of a project

`project.md` has these parts: What you will build, Before you start, How the lessons connect (with lesson numbers), Why this matters at work, and In production, with what goes wrong most often.

## The words

- Speak to the reader as "you", in short sentences and plain words.
- The title names the concept, so that somebody can find it again.
- If a lesson brings together several earlier ones, add a table: part, function, lesson.
- If something has to be taken on trust, say so.

## Plain writing

Write for somebody who is tired and has never heard of any of this. `node tests/reading.mjs` checks the text of the whole app.

- One idea in each sentence, and about ten words on average. If a sentence has more than twenty, try to cut it in two.
- More words are fine if they make it clearer. Long words are not.
- Say what something does before you say what it is called. Then give the name.
- Use something from everyday life: a queue, a fuse, a diary. Keep the same picture to the end.
- Show a small example with real numbers.
- No lists of product names, and no piles of technical words. One new word at a time.
- No stock phrases, such as "seamless", "crucial" or "it is worth noting". If you can leave a word out, leave it out.
- Bold is for a new word, or for the start of a list item. Do not use it to stress an ordinary word.
- Say what is true, and stop. Add "and not ..." only if people really mix the two up.
- Lists of typical AI writing signs: [Wikipedia](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [Pangram](https://www.pangram.com/signs-of-ai-writing). The test looks for the ones that can be counted.
- Overview pictures are drawn by `draw-media.mjs` in the main folder. Change the words there, and run `node draw-media.mjs`.
- This is true for captions, side notes, glossary entries and buttons too.

## The check

At least 120 words before the exercise, a heading, a worked example whose output is right, a question, and a recap. These are the least a lesson needs. Whether it is a good one, a reader has to say.

    ONLY=tokenizer node tests/lessons.mjs

## Theory chapters

The chapters in `content/chapters` follow the same idea, with a little more room. `node tests/chapters.mjs` checks them.

1. **An opening**, before the first `## `. It picks up the chapter before, names a problem, says "After this chapter you can:" with a list, and says what a reader should know already.
2. **Sections in the order in which they are needed.** Each begins with a sentence that connects it to the one before. An idea is explained before a table, a program or an exercise uses it.
3. **Programs with a question.** Say what the program does and ask for a guess before it. After it, say what the output showed, with the real numbers.
4. **`## What to remember`**, with four or five points, a link to the next chapter and a project to build. Then the quiz.

Do not rename a section without searching for its title: `book-map.txt`, `places.txt` and the `deep:` lines of the lessons point to it.

## Real-world briefs

The briefs in `content/projects` are for building something real, outside the app. Nobody checks the code there, so the text has to be clear about what to do and how to know that it is done. `node tests/briefs.mjs` checks the shape.

1. **An opening**, like that of a chapter: a problem, "When you have finished, you can:", and what to do first. It names the project in the app that builds the same thing with stand-ins, and says what is new here.
2. **The whole picture before the first stage**: what it is, one example followed from beginning to end, the parts, and "How the stages connect" with one line for each stage.
3. **Stages.** Each says what the stage before left you with and why this is next, then the work as a numbered list, then **Finished when** with something you can observe. A small program that explains an idea comes directly before the stage that uses it.
4. **For later**: decisions, numbers to watch, what breaks, and questions to ask at work.
5. **`## What to remember`**, with a link to the next brief. Then the quiz.

Write links instead of "chapter 13", because the app shows no numbers. Keep "Stage N:" in the headings, because the app saves the ticks under that number.
