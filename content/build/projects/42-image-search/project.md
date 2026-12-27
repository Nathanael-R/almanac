---
title: Search pictures with words
level: Medium
summary: How does a language model actually see an image? It slices the picture into patch tiles and embeds images and text into the same shared space. Build the tiling, token math, and contrastive training loop from scratch.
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

## Where you see this in real products

Multimodal models no longer treat vision and language as separate worlds: putting pixels and words on the same map unlocks features across consumer and enterprise apps:

- **Visual search and content moderation.** Searching your phone's photo library for "beach sunset," matching a snapshot of a jacket to a store catalog, or automatically flagging unsafe user uploads all rely on shared image-text embeddings.
- **Layout-aware document understanding.** For messy scanned invoices, slide decks, and multi-column PDFs, feeding page images directly into a vision-language model frequently outperforms traditional OCR pipelines because tables, checkboxes, and visual hierarchy stay intact.
- **Hidden token costs.** Because images turn into grids of patch tokens, a single high-resolution full-page screenshot can consume more input tokens (and add more latency) than your entire system prompt, user question, and answer combined.

## What to look for on an engineering team

In production codebases you will encounter models like `CLIP`, `SigLIP`, or hosted multimodal embedding endpoints alongside vision-capable LLMs. One of the first places to look is the **image preprocessing step** where uploads get resized before hitting the model. Shrink images too aggressively and fine print or table numbers become unreadable; send raw 4K screenshots and you pay for thousands of wasted tokens that the API downscales anyway. Choosing resolution deliberately (and testing it on real edge-case documents) is an engineering decision many teams overlook.

## Production stack, trade-offs, and what blows up

The pure-Python patch tiler and contrastive loop you build here show how pixels and text share one space; in production, teams embed catalogs with `OpenCLIP`, `SigLIP`, `Cohere Embed`, or `Voyage Multimodal` in `Qdrant` or `pgvector`, reserving vision-LLMs (`Gemini`, `GPT-4o`, `Claude`) or `ColPali` for dense document layouts. The trade-off is speed and cost versus comprehension: bi-encoder embeddings search millions of images in milliseconds for pennies, whereas vision-LLMs read fine tables accurately at much higher token cost and latency.

- **Sending raw unresized uploads straight to vision APIs:** 4K screenshots explode into thousands of patch tokens per image, multiplying API bills and latency even when the provider downscales them anyway.
- **Over-shrinking dense scans before embedding or reading:** aggressive resizing blurs small table numbers and checkboxes, causing silent extraction errors where the model invents plausible-looking figures.
- **Expecting CLIP-style embeddings to handle negation, counting, or SKUs:** contrastive vectors capture broad visual vibe well but fail on "two chairs without arms" or exact codes unless paired with OCR and reranking.
