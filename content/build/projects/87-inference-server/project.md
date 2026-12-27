---
title: A model server
level: Expert
summary: Step behind the API curtain: one expensive GPU, dozens of concurrent requests, and a scheduler deciding who gets memory and compute next. Build continuous batching, quantization math, and speculative decoding so pricing, latency spikes, and GPU limits click.
teaches: Memory planning, continuous batching, quantization, speculative decoding
milestones: The parts that do the work :: You know what fits and who is served when | The working program :: A complete scheduler shares the memory and shows its limit
run: python run.py
brief: tune-and-serve
---
```play Serve eight people
look :: Compare the empty places. An empty place is a card you pay for and do not use.
select mode = continuous, one group at a time :: How requests share the card
pick slots = 3:3, 1:1, 8:8 :: Places on the card
===
from batching import run_batch
import view
jobs = [("Ada", 0, 3), ("Bo", 0, 12), ("Chen", 0, 4), ("Dina", 1, 3), ("Eli", 2, 6), ("Fay", 3, 2), ("Gus", 4, 5), ("Hana", 5, 3)]
r = run_batch(jobs, slots, continuous=mode == "continuous")
view.lanes([(f"Place {s + 1}", a, b, n) for n, s, a, b in r], title="Steps of the model")
wait = [a - next(j[1] for j in jobs if j[0] == n) for n, s, a, b in r]
view.figures([("All finished after", f"{max(b for *_, b in r)} steps"), ("Average wait", f"{sum(wait) / len(wait):.1f} steps", "good" if sum(wait) / len(wait) < 4 else "bad")])
```

## Where you see this in real products

Whether you self-host open-weight models or simply pay per token through a hosted API, inference-server mechanics govern your speed, capacity, and bill:

- **Production serving engines.** Systems like vLLM, SGLang, TensorRT-LLM, TGI, and `llama.cpp` all revolve around the scheduling and memory algorithms you build here, packing incoming requests into continuous batches, shrinking weights through quantization, and using small draft models to speed up decoding.
- **Why APIs behave the way they do.** Discounted overnight batch tiers, sudden "529 Overloaded" responses at peak hours, and slow time-to-first-token on long prompts are all direct consequences of GPU memory pressure and scheduler queueing.

## What to look for on an engineering team

When you open the telemetry dashboard for a self-hosted model, put two charts side by side: **KV-cache utilization** and **request queue depth**. If the queue grows while KV-cache memory sits pinned near 100%, you are genuinely memory-bound and need shorter contexts, tighter quantization, or more GPUs. If the queue grows while the KV cache is mostly empty, look at batching and concurrency limits in the server config before buying hardware. Finally, calculate the **real cost per million tokens including idle nighttime hours**: self-hosting only beats API pricing when GPU utilization stays high.

## Production stack, trade-offs, and what blows up

The pure-Python scheduler you build here simulates GPU slots in dozens of lines; production self-hosted stacks run **vLLM**, **SGLang**, or **TensorRT-LLM** (behind **KServe**, **Ray Serve**, **Baseten**, or **Modal**), using PagedAttention, FP8/AWQ quantization, and prefix caching on H100/B200 GPUs. Managed token APIs beat self-hosting for bursty or modest traffic because you pay nothing at 3 a.m., whereas self-hosting wins once sustained GPU utilization crosses ~50–60% or when custom weights and strict data residency rule out external endpoints.

- **KV-cache OOM under long-context bursts:** Under-provisioning KV-cache headroom triggers preemption thrashing or CUDA out-of-memory crashes the moment several users paste 64k-token documents at once.
- **Unvalidated aggressive quantization:** Dropping a tool-calling model to 4-bit without running your eval suite silently breaks JSON arguments and multi-step reasoning while throughput charts look great.
- **Prefix-cache busting from dynamic headers:** Putting per-request timestamps at the top of the system prompt wipes out prefix caching across replicas, multiplying time-to-first-token and halving effective GPU capacity.
