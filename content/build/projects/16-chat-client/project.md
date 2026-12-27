---
title: A chat client that behaves
level: Small
summary: Sending one prompt to a model takes a single HTTP call. Building a chat client that remembers context, streams replies smoothly, recovers from transient errors, and trims long histories is real engineering, and you will build it without hiding behind a framework.
teaches: Stateless APIs, message history, server-sent events, retries, context trimming
milestones: The parts that do the work :: It remembers, streams and survives errors | The working program :: You can really chat, and continue tomorrow
run: python run.py
---
```play Your chat
text first = My name is Ada :: First message
text second = What is my name? :: Second message
check memory = on :: Send the history along
===
from conversation import Chat
from fake_api import answer
import view
c = Chat("You are friendly.", answer)
view.message("You", first); view.message("Model", c.send(first))
if not memory: c.messages.clear()
view.message("You", second); r = c.send(second); view.message("Model", r, "good" if memory else "bad")
```

## Where you see this in real products

Almost every AI-powered application has a thin wrapper module (usually named `llm.py`, `ai_client.py`, or `chat.ts`) that manages the conversation between your app and a model provider:

- **Customer-facing chat interfaces.** Because model APIs are stateless by default, every "chat" product maintains the message history itself and resends the conversation on each turn, while streaming tokens over Server-Sent Events so users see text appear immediately instead of staring at a spinner.
- **SDKs and agent frameworks.** Official client libraries and orchestration frameworks wrap retries, timeouts, and stream parsing for you, which feels effortless until a subtle streaming bug or rate-limit storm hits at two in the morning and you need to trace what actually went over the wire.

## What to look for on an engineering team

Client wrapper code is often the most copy-pasted and least tested file in a young AI codebase. When you review one, ask three practical questions right away: *Where is the conversation history persisted?* (Because the provider usually forgets it the second the response finishes.) *How do we handle HTTP 429 rate limits and stalled connections?* (Without exponential backoff and timeouts, one slow upstream call can pile up worker threads.) *What happens on turn forty when the thread outgrows the context window?* If the team's answer to the third question is "users never chat that long," you have just found an outage waiting to happen.

## Production stack, trade-offs, and what blows up

The pure-Python client you build here speaks raw HTTP and keeps history in memory; in production, teams wrap provider SDKs (`openai`, `anthropic`, Vercel `AI SDK`) or route through an LLM gateway (`LiteLLM`, `Portkey`, `Cloudflare AI Gateway`) backed by `Postgres` or `Redis`. The trade-off is directness versus fleet control: direct SDK calls keep debugging transparent with no extra hop, while a gateway adds spend caps, provider fallback, and unified traces.

- **Retrying 429s and 500s without jittered exponential backoff:** a brief upstream hiccup triggers a synchronized retry storm that locks out your API key and drains worker pools.
- **Naive FIFO trimming that drops the system prompt or orphans tool calls:** mid-thread truncation breaks role validation (`400 Bad Request`) or strips safety rules mid-chat.
- **Missing stream timeouts and client-abort propagation:** a stalled SSE stream or closed browser tab keeps generating tokens to nowhere, leaking sockets and racking up phantom output bills.
