# Support chatbot | Answers customers on a website and hands over to people
Sort the message | Decides what it is about, and whether a person should take it | intent classifier, routing | sorter
Find the answer | Searches help pages and past tickets | RAG, knowledge base, retriever | contexttrace
Look things up | Reads the order, may start a refund | tool calling, function calls, actions | support-desk
Remember the customer | Keeps name, language and earlier problems | memory, profile, session store | memory-agent
Keep it safe | Hides personal data, blocks tricks | guardrails, PII masking, moderation | guardrails
Know that it works | Test cases before each change, alarms after | evals, resolution rate, CSAT | eval-lab

# Company search | One box for every document, message and page
Read the sources | Loads files from Drive, Slack and Confluence, again and again | connectors, ingestion, sync | document-pipeline
Search by meaning | Finds passages that say the same in other words | embeddings, HNSW, vector index | vector-database
Answer with proof | Writes an answer and names its sources | grounding, citations, abstention | contexttrace
Show only what they may see | Respects the rights of every file | ACL, permission sync, multi-tenancy | ai-platform
Improve it | Measures whether the right document came first | recall@k, nDCG, golden set | eval-lab

# Invoice and claims processing | Turns scans into rows in a database
Sort the pages | Splits a pile of scans and recognises each kind | classification, document splitting | document-pipeline
Read the fields | Pulls out sender, date and amount | extraction, JSON schema, structured output | extractor
See the page | Reads tables and stamps as a picture | OCR, vision model, layout | image-search
Ask when unsure | Sends doubtful ones to a person | human-in-the-loop, straight-through rate | document-pipeline
Survive the night | Carries on after a crash | workflow engine, checkpoints, dead letters | document-pipeline

# Coding assistant | Reads a repository, changes it and runs the tests
Think and act in turns | Asks the model, runs a tool, asks again | agent loop, max turns, tool use | coding-agent
Connect other tools | Tickets, databases, browsers | MCP server, MCP client | mcp-server
Fit a repository into the window | Decides what is read and what is dropped | context engineering, compaction | coding-agent
Complete while you type | A small model, extremely fast | speculative decoding, TTFT, prefix cache | inference-server
Split large tasks | Several agents at once | orchestrator, sub-agents, worktrees | research-agents

# Voice line | Takes bookings by phone
Know when they stop speaking | Tells a pause from the end | VAD, endpointing, turn detection | voice-agent
Answer within a second | Every stage passes on its first piece | streaming, TTFT, latency budget | voice-agent
Do the booking | Checks the calendar, writes the entry | tool calling, idempotency key | contexttrace
Never go silent | Another provider takes over | fallback, circuit breaker | llm-gateway

# Hosted open model | Your own model behind an API
How it works inside | Layers, heads, and a memory of what it read | transformer, attention, KV cache | attention
Serve many at once | Shares one card between people | vLLM, continuous batching, quantization | inference-server
Teach it your style | A small addition instead of a new model | LoRA, SFT, DPO | fine-tuning
Watch it | Speed, queue, quality | p95, GPU utilisation, burn rate | monitoring

# Content moderation | Decides what may stay online
Decide fast | Cheap rules first, a model for the rest | cascade, threshold, classifier | sorter
Look at pictures | Finds similar and known pictures | multimodal embeddings, perceptual hash | image-search
Withstand tricks | People try to get around it on purpose | red teaming, adversarial inputs | guardrails
Be able to explain it | Records each decision, allows an appeal | audit log, appeal, reviewer queue | ai-platform
Notice new trends | Tomorrow's posts are different | drift, PSI, relabelling | monitoring

# Ask your data | Questions in plain words, numbers from the database
Write the query | Turns a question into SQL | text-to-SQL, semantic layer | sql-analyst
Be harmless | Reads only, stops when it takes too long | read-only role, statement timeout | sql-analyst
Prove the number | Compares results with known ones | execution accuracy, golden queries | eval-lab
Pay per team | Every department has a budget | chargeback, token budget, gateway | llm-gateway

# Assistant that works in a supplier's website | Orders and checks things where there is no API
See the page | Turns a page into a short numbered list | accessibility tree, DOM snapshot, screenshots | browser-agent
Act carefully | One click at a time, and a question before anything binding | computer use, confirmation, allowlist | browser-agent
Resist the page | A text on a page must not become an order | prompt injection, sandbox, egress control | guardrails
Remember between days | Knows which orders are still open | memory, state store | memory-agent
Go live and stay live | Containers, slow release, way back | CI/CD, canary, rollback | shipping
