# Fieldbook

Learn AI engineering by building 32 projects, from a first program for people who have never coded to a platform for many customers. 313 lessons, each project a complete program you can download and run, 262 terms, 37 diagrams that show data moving, 17 small explainers, and 52 theory chapters and 12 real-world briefs behind them.

## Start

Needs Node 22 or newer. The first time, in this folder:

    npm install

Then, each time:

    npm start

Open http://localhost:4321.

## Your ContextTrace

The steps of that one project show the matching lines of your own code. The server reads Python files in the top folder of `C:/Code/contexttrace` and never writes there. For another place, set `CONTEXTTRACE_DIR`.

## Ask

The Ask panel answers with small interfaces: comparisons, walk-throughs, diagrams, sliders and quizzes. Without a key they are put together from the book (`app/answer.js`). With a key, a model designs them out of the same building blocks (`app/ui.js`), and nothing it writes is run as code.

### Let a model answer (optional)

Create a file called `.env` here with one line, then restart. Usage is billed by the Claude API.

    ANTHROPIC_API_KEY=your-key

## Your book

Library > Add a PDF, EPUB or text file. It is read in the browser and stays there. Each browser keeps its own books and progress.

## Change or add content

- `content/build/projects/NN-name`: one project. `project.md` is its first page, `NN-step.md` are its steps, and `.py` files are its helpers
- `content/build/systems.md`: the real systems on the home page, and which project explains each part
- `content/build/LESSONS.md`: how a lesson, a theory chapter and a brief are built, for anybody who writes one
- `content/build/roadmap.txt`: the Roadmap page. `Topic: b/project s/lesson c/chapter#Section t/term`
- `content/build/teasers.txt`: the brain teaser at the end of a lesson. The quick quiz uses them too
- `content/build/links.txt`: outside reading and practice, per project, chapter and lesson
- `content/build/terms.md`: the terms. Link one with `[[slug]]` or `[[slug|other words]]`
- `content/build/pictures.md`: the diagrams, one line per part and per step
- `content/build/places.txt`: where each diagram or explainer appears
- `content/build/lib`: drawing helpers for the demos, and `watch.py`, which runs code line by line
- `content/chapters`, `content/projects`: theory and project briefs

Run `npm test` afterwards. It runs every solution, demo, worked example, snippet and exercise, and rebuilds each project in one empty file. To test one project: `ONLY=tokenizer node tests/build.mjs`.

## Your book in the lessons

`content/build/book-map.txt` joins lessons and terms to sections of *AI Engineering* by hand. The text itself comes only from the copy you add in the Library and stays in your browser. Other books are matched by their words.
