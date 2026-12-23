---
title: Search pictures with words
level: Medium
summary: How does a model see? It cuts the picture into tiles and treats them like words. Build the tiles, the price of a picture, and the training trick that puts pictures and texts on one map.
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

## Where you meet it

- **Photo search** on your phone, product search by picture, moderation of images.
- **Documents**: reading scanned pages as pictures often beats extracting their text, because tables and layout survive.
- **The bill**: a full-page screenshot can cost more tokens than the question, the rules and the answer together.

## If you join a team that uses it

Look for `CLIP`, `SigLIP` or "multimodal embeddings", and for where pictures are **resized**. Too small and the model cannot read the fine print. Too large and you pay for pixels that get thrown away on arrival. The right size is a decision, and often nobody has made it.
