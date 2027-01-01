---
title: Search pictures with words
level: Medium
summary: How can a program find "sunset at the beach" in a folder of photos that nobody has labelled? You build it step by step: cut pictures into pieces, count what they cost, and put pictures and words on the same map.
teaches: Patches, image tokens, multimodal embeddings, contrastive learning
milestones: The parts that do the work :: It sees tiles and matches them with words | The working program :: It searches a folder of real picture files
run: python run.py
---
```play Find a picture
look :: Before training, the words mean nothing to it. Compare.
select words = one star in a dark sky, vertical stripes, bright sky over dark ground, a chessboard :: Describe it
pick training = 200:Trained, 20:A little trained, 0:Not trained :: The model is
===
from contrast import train_maps, similarity_table
from pictures import KINDS, CAPTIONS, picture
import view
maps = train_maps(KINDS, training)
t = similarity_table(maps, KINDS); row = [CAPTIONS[k] for k in KINDS].index(words)
best = max(range(4), key=lambda j: t[row][j])
view.bars([(k, max(0, t[row][j]), f"{t[row][j]:.2f}", "good" if j == best else "") for j, k in enumerate(KINDS)], "Similarity to each picture")
view.grid(picture(KINDS[best]), [""] * 8, [""] * 8, "Best match")
```

## What you will build

First the three ideas that let language models work with pictures. Then a program that searches a folder: which pictures look like this one, and which exist twice? The pictures are tiny, 8 by 8 dots, so you can follow every number. The methods are the same as for photos.

## Before you start

You need nested lists and list comprehensions. **Support message sorter** explains embeddings and the dot product, which come back here. If you have done **Attention, by hand**, the first lesson will feel familiar.

## How the lessons connect

1. **How a model sees.** A picture is cut into tiles, which take the place of words (lesson 1), and each tile costs money (lesson 2).
2. **How words find pictures.** Both are placed on one common map (lesson 3).
3. **A working program.** Read real picture files (lesson 4), compare them (lesson 5), and search a whole folder, even if some files are damaged (lesson 6).

## Why this matters at work

Photo apps that find "dog on a beach", shops with "more like this", platforms that recognise stolen pictures: they all work in this way. Many companies also give scanned pages directly to a model that understands pictures, because tables and check boxes get lost if only the text is read out.

In a team that works with pictures, look first at the place where they are made smaller. Too small, and nobody can read the fine print. Too large, and every request costs several times as much as necessary.

## In production

Teams use trained models such as CLIP or SigLIP to turn pictures into vectors, and store these in a vector database. For questions about a **single** picture, they send it to a large model that can see. The first way searches millions of pictures quickly. The second understands much more, and costs much more.

What goes wrong most often:

- **Photos are sent as they come from the phone.** The provider makes them smaller anyway, and you have paid for the upload.
- **Scans are made too small.** The model cannot read the numbers and invents plausible ones.
- **Too much is expected of the comparison.** It finds "chairs", but not "two chairs without arms".
