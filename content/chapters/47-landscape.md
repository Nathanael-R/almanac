---
title: The tools by name
part: Working with models
minutes: 14
summary: Models, frameworks, databases and dashboards you will hear about, what each is for, and which part of it you have already built.
book: 1:35-48; 10:449-472
terms: AI engineering stack application development model development infrastructure tools frameworks
---
## Read a name as a job

A new colleague says: "We're on LangGraph with Qdrant, LiteLLM in front, Langfuse for traces." It sounds like four things to learn. It is four **jobs**, each of which you build across Fieldbook: an agent loop with saved state, a vector index, a gateway, and a record of what happened.

So when you hear a new name, ask three questions. Which job does it do? What would I write if it did not exist? What happens to us if it disappears?

```flow Where the names belong
Your app | framework or plain code -> Gateway | LiteLLM, OpenRouter -> Models | rented or your own -> Traces and tests | Langfuse, LangSmith, Phoenix
```

## Models you rent

| Company | Known for | Worth checking |
|---|---|---|
| Anthropic | Claude | Coding, long agent tasks |
| OpenAI | GPT models, Responses API | Large ecosystem |
| Google | Gemini | Very long input, video |
| Mistral, Cohere | European hosting, search and reranking | Contracts, languages |
| AWS Bedrock, Google Vertex AI, Microsoft Foundry | Many models under one cloud contract | Often what a large company allows |

Lists like this age within months. The skill that stays is the one from [Choosing a model](#/c/choosing-a-model): your own test set, run on the candidates.

**OpenAI-compatible** means that a server accepts the same request format as OpenAI's older chat API. Many providers and nearly all servers for open models do. You change the address and the model name, and most things work. *Most* is the word: tool calls, caching and reasoning settings differ, so test them.

```note dated Old interfaces go away
OpenAI switched off its Assistants API on 26 August 2026 and [points to the Responses API](https://developers.openai.com/api/docs/assistants/migration). If a tutorial creates "assistants" and "threads" at OpenAI, it is out of date.
```

## Models you can download

**Llama, Qwen, DeepSeek, Mistral, Gemma** and others publish their weights. Three words are often mixed up:

- **Open weights**: you can download and run the model.
- **Open source**: you also get what is needed to make it, such as code and information about the data. This is rare.
- **Licence**: what you may do with it. Two models from the same company can differ. Read the licence of the exact version, above all for commercial use.

| To run one | Use |
|---|---|
| On your laptop, from the command line | Ollama, llama.cpp |
| On your laptop, with a window | LM Studio |
| In a web page, on the visitor's device | Transformers.js |
| In Python, to experiment or train | Hugging Face Transformers |
| On a server for many users | vLLM, SGLang, TensorRT-LLM |

**Hugging Face** is where most of these models live. Look at the *model card*: size, licence, languages, known weaknesses. A card without weaknesses is an advert.

## Frameworks for agents and RAG

| Name | In one sentence | Build it in |
|---|---|---|
| LangChain | Ready-made connections to models, files and databases | Several projects |
| LangGraph | Agents as a graph of steps with saved state | [Research agents](#/b/research-agents) |
| LlamaIndex, Haystack | From documents to answers | [ContextTrace](#/b/contexttrace) |
| OpenAI Agents SDK | Loop, handoffs, guardrails, sessions, tracing | [Coding agent](#/b/coding-agent) |
| Claude Agent SDK | The harness of Claude Code as a library | [Agent harness](#/b/agent-harness) |
| Google ADK, Microsoft Agent Framework | The same job, close to each company's cloud | [Agent harness](#/b/agent-harness) |
| CrewAI | Teams of agents with roles | [Research agents](#/b/research-agents) |
| Pydantic AI | Typed inputs and outputs in Python | [Invoice reader](#/b/extractor) |
| Vercel AI SDK, Mastra | TypeScript, close to the web page | [Chat client](#/b/chat-client) |

Microsoft's framework [reached version 1.0 in April 2026](https://devblogs.microsoft.com/agent-framework/microsoft-agent-framework-version-1-0/) and follows two older ones, Semantic Kernel and AutoGen. You will still meet both in existing code.

### Do you need one?

Start without. A loop with three tools is forty lines, and you can read them. Reach for a framework when you need something that is hard to build well: saved state across restarts, many connectors, a visual trace. Then keep your prompts, tools and tests in plain functions of your own, so that the framework can be replaced.

```note production Plain SDKs vs heavyweight orchestration frameworks
All-in-one agent frameworks speed up week-one prototypes with pre-built loaders, yet teams routinely strip them out months later when upgrades silently alter prompt wrappers, swallow streaming errors, or block custom prompt caching. In production, official provider SDKs (`anthropic`, `openai`, `@google/genai`) or thin typed wrappers (`Pydantic AI`, `Vercel AI SDK`) plus OpenTelemetry tracing cover most apps cleanly — add `LangGraph` or `Temporal` only when you genuinely need durable multi-step state machines.
```

```note pitfall The demo that nobody can debug
With a framework, ten lines give you a working demo. When it answers wrongly, look at the exact text sent to the model. If you cannot print it within a minute, you do not control the system.
```

## Places for vectors

| Situation | Usual choice |
|---|---|
| You already have PostgreSQL | pgvector |
| Experiments on your laptop | Chroma, LanceDB, FAISS |
| A separate service, large or heavily filtered | Qdrant, Weaviate, Milvus, Pinecone |
| Search exists already | Elasticsearch or OpenSearch, which do vectors too |

FAISS is a library and not a database: no server, no permissions, no backup. Embedding models come from the providers above, or as open ones through **Sentence Transformers**. Jina, Cohere and Voyage are further names for embeddings and rerankers.

## Seeing and testing

- **Traces**: Langfuse, LangSmith, Arize Phoenix, Datadog. What you build in [Production monitoring](#/b/monitoring).
- **Tests of quality**: Ragas for RAG, DeepEval and promptfoo for test cases, or a script of your own. What you build in the [Evaluation lab](#/b/eval-lab).
- **Standard format**: OpenTelemetry. If a tool speaks it, you can change the tool later.

```note dated Tools change hands
Langfuse was bought by ClickHouse in January 2026 and stays open source. Helicone [was bought by Mintlify](https://www.helicone.ai/blog/joining-mintlify) and only gets maintenance. This is why you ask what happens to you if a tool disappears.
```

```note contexttrace How every category maps to a Fieldbook project
Whenever a new vendor or framework makes headlines, you can map it back to a system you build yourself: serving engines like vLLM map to **A model server** (`gpumemory.py`, `batching.py`), gateways like LiteLLM map to **An LLM gateway** (`routing.py`), agent frameworks map to **Coding agent** and **Agent harness** (`hooks.py`, `toolbox.py`), and observability stacks map to **Production monitoring** (`tail.py`, `bisect_change.py`).
```

## Coding agents

Claude Code, Codex, Cursor, GitHub Copilot, Gemini CLI. They read the project, change files, run tests. **Vibe coding** means accepting what they write without reading it. For a weekend toy, fine. For anything with users, somebody must understand the change, and that person is you. See [Coding with AI](#/c/coding-agents).

## A calm way to choose

```python run Score the choice, then look at the weights
needs = {"does the job": 5, "can leave it": 4, "team knows it": 3, "price": 2, "popular": 1}
tools = {
    "plain code":     {"does the job": 3, "can leave it": 5, "team knows it": 5, "price": 5, "popular": 1},
    "big framework":  {"does the job": 5, "can leave it": 2, "team knows it": 2, "price": 4, "popular": 5},
    "cloud service":  {"does the job": 4, "can leave it": 1, "team knows it": 3, "price": 2, "popular": 3},
}
for name, s in sorted(tools.items(), key=lambda t: -sum(needs[k] * v for k, v in t[1].items())):
    print(f"{name:14} {sum(needs[k] * v for k, v in s.items()):3}   weakest: {min(s, key=s.get)}")
```

The points are invented. The useful part is the argument about the weights, before anybody falls in love with a product.

```quiz
Q: A team wants to add a vector database. They have PostgreSQL and 80,000 text pieces. What do you suggest first?
- The fastest one in a benchmark > Benchmarks use many millions of vectors. You also get a second system to run and back up.
+ pgvector in the database they have > 80,000 is small. One system, one backup, and permissions stay in the same query.
- FAISS in memory on each server > Every copy needs its own index and you must build updates and permissions yourself.
> Add a system only when the one you have is measured to be too slow.

Q: What does "OpenAI-compatible" promise?
- The model is as good as OpenAI's > It says nothing about quality.
+ The server accepts the same request format, at least for the basics > Tool calls, caching and reasoning options may still differ.
- The model was made by OpenAI > Mostly the opposite: open models served by other software.
> It is about the shape of the request. Test everything beyond plain chat.
```
