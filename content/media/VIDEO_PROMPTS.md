# Fieldbook Illustrated Diagrams & Short Video Clips

Fieldbook automatically discovers any image (`.jpg`, `.png`, `.webp`) and video (`.mp4`, `.webm`) in `content/media/` matching a diagram slug in `content/build/pictures.md`.

When `<slug>.mp4` is added alongside `<slug>.jpg`:
- The interactive diagram gains a **Watch clip** tab automatically (using `<slug>.jpg` as its poster frame).
- The corresponding theory chapter upgrades its visual card to an inline HTML5 `<video>` player (with HTTP `Range` scrubbing in `server.mjs`) plus a **View diagram** lightbox button.

## Generating Short Explainer Videos (Flow, Veo, or Gemini Omni 1.2 Flash)

Each prompt below is written for **first-frame-to-video** (`8s`–`10s`, `16:9`, `720p` or `1080p`, single continuous motion-graphic shot, no dialogue) using the matching illustration in `content/media/` as the starting frame so the video matches Fieldbook's exact visual identity.

### 1. `ai-app.mp4` (First frame: `content/media/ai-app.jpg`)
> Use this image as the starting frame. In a single unbroken, calm editorial motion-graphic shot, softly animate the cobalt data packets pulsing along the curved lines: first from Your Question into Your Program, then down to Your Documents and back up with amber retrieved passages, then right to the Language Model chip which glows gently and streams a grounded answer back, lighting up the Trace Log bars and ending with a crisp green pulse on the Cited Answer badge. Subtle ambient electronic chime sound design, no dialogue, keep all text sharp and stationary.

### 2. `contexttrace-map.mp4` (First frame: `content/media/contexttrace-map.jpg`)
> Use this image as the starting frame. In a single unbroken editorial motion-graphic shot, animate numbered amber chunks sliding cleanly out of Documents into Keyword Search and Vector Search simultaneously, converging into the Hybrid + Rerank funnel, then passing through the Evidence Check shield. First show a bright green path flowing through the Language Model to light up Grounded Answer [1][2]; then subtly pulse the lower terracotta Abstain branch to show how weak matches stop safely. Calm minimal sound effects, no dialogue, keep all labels sharp and fixed.

### 3. `harness-map.mp4` (First frame: `content/media/harness-map.jpg`)
> Use this image as the starting frame. In a single unbroken isometric motion-graphic shot, gently illuminate the central cobalt Model core as signals travel around the outer Agent Harness ring: a Skill card slides open from Skills, a tool activates from Tools on Demand, a call passes down to the green Hooks gate which flashes briefly to inspect and approve it, a large log slides into File Offload, and a gentle steering pulse arrives from Human Steering. Crisp mechanical-editorial sound design, no dialogue, keep all labels legible and stationary.

### 4. `transformer.mp4` (First frame: `content/media/transformer.jpg`)
> Use this image as the starting frame. In a single unbroken editorial motion-graphic shot, softly animate the cobalt self-attention arcs sweeping backward from the highlighted token "it" toward "animal" (strong glow) and "street" (soft glow), while below in the KV Cache triangle the pale blue cached cells stay calmly lit and the vivid cobalt "Computed Now" cell pulses as one new bar rises smoothly on the amber GPU Memory chart. Subtle rhythmic pulse audio, no dialogue, keep all text sharp and stationary.

### 5. `tokenizer-map.mp4` (First frame: `content/media/tokenizer-map.jpg`)
> Use this image as the starting frame. In a single unbroken editorial motion-graphic shot, gently animate the sentence "The tokenizer reads text" splitting smoothly down the arrows into the five pastel token blocks and numeric IDs, then smoothly sweep a soft highlight left-to-right across the One Shared Context Window bar — System Prompt & Tools with its green Prefix Cached lock gleaming, Retrieved Docs, Chat History, and Room for Answer stopping cleanly at the terracotta Window Limit line. Minimal tactile clicks, no dialogue, keep all labels crisp and stationary.

### 6. `serving-map.mp4` (First frame: `content/media/serving-map.jpg`)
> Use this image as the starting frame. In a single unbroken editorial motion-graphic shot, softly animate a vertical time cursor sweeping left-to-right across both timelines simultaneously: in Static Batching above, Seat 1 and Seat 3 stall inside the grey hatched Idle GPU gaps waiting for Seat 2 at the Batch 1 Barrier; in Continuous Batching below, blocks slide smoothly into Seats 1, 2, and 3 one right after another with zero wasted space, illuminating the green High GPU Utilization badge. Subtle rhythmic tick sound design, no dialogue, keep all labels sharp and fixed.

## CLI Example (once `GEMINI_API_KEY` is configured)

```sh
# With gemini-api CLI (Gemini Omni 1.2 Flash):
gemini-api video -m gemini-omni-1.2-flash \
  -i content/media/ai-app.jpg \
  --aspect-ratio 16:9 --resolution 720p \
  --out content/media/ai-app.mp4 \
  "Use this image as the starting frame. In a single unbroken, calm editorial motion-graphic shot..."
```
