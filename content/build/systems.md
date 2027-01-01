# Support chatbot | Answers customers on a website, and knows when to call a person
Sort the message | Finds out what the customer needs, and if an AI or a person should answer | intent classifier, routing | sorter
Find the answer | Looks for it in the help pages and in old messages | RAG, knowledge base, retriever | contexttrace
Do something about it | Looks up an order or pays money back, but only within fixed rules | tool calling, function calls, actions | support-desk
Remember the customer | Still knows their language and their open questions next time | memory, profile, session store | memory-agent
Keep it safe | Covers up private data, and doesn't fall for tricks | guardrails, PII masking, moderation | guardrails
Prove that it works | Tests each new version, and raises the alarm if the answers get worse | evals, resolution rate, CSAT | eval-lab

# Company search | One search box for all the documents and messages of a company
Collect everything | Regularly fetches what is new from Drive, Slack and the wiki | connectors, ingestion, sync | document-pipeline
Search by meaning | Finds the right passage, even if it uses completely different words | embeddings, HNSW, vector index | vector-database
Answer with sources | Sums up what it found and shows where it is from. If it finds nothing, it says so | grounding, citations, abstention | contexttrace
Respect the rights | Everybody only finds what they are allowed to see | ACL, permission sync, multi-tenancy | ai-platform
Measure how good it is | Checks if the right document was near the top | recall@k, nDCG, golden set | eval-lab

# Invoice & claims pipeline | Turns piles of scanned paper into tidy data
Split and sort | Divides a thick pile into single documents, and finds out what each one is | classification, document splitting | document-pipeline
Pick out the data | Finds the sender, the date, the items and the total | extraction, JSON schema, structured output | extractor
Read what is hard to read | Understands tables, stamps and handwriting in a picture | OCR, vision model, layout | image-search
Ask if unsure | Passes doubtful cases on to a person, and doesn't guess | human-in-the-loop, straight-through rate | document-pipeline
Get through the night | Carries on after a crash, and does nothing twice | workflow engine, checkpoints, dead letters | document-pipeline

# Coding assistant | Reads a project, changes files, and tests if it still works
Think and act | Does one step, looks at the result, and decides what comes next | agent loop, max turns, tool use | coding-agent
Connect other tools | Gets at tickets, databases and browsers through one common plug | MCP server, MCP client | mcp-server
Keep an overview | Chooses which files to read, and shortens old results before there is no more room | context engineering, compaction | coding-agent
Suggest while you type | Uses a tiny, very fast model for that | speculative decoding, TTFT, prefix cache | inference-server
Share out big jobs | Lets several helpers look at the same time, and puts the results together | orchestrator, sub-agents, worktrees | research-agents

# Voice booking agent | Answers the phone and books appointments
Notice when somebody is finished | Tells a pause for thought from the end of a sentence | VAD, endpointing, turn detection | voice-agent
Answer in less than a second | Listens, thinks and speaks nearly at the same time, so that the line doesn't seem dead | streaming, TTFT, latency budget | voice-agent
Book without mistakes | Checks if the time is free, and never books it twice | tool calling, idempotency key | contexttrace
Keep going if something fails | Changes over to another provider by itself | fallback, circuit breaker | llm-gateway

# Self-hosted open model | Runs a free model on your own graphics cards
Understand the model | Shows you how words look at each other, and why a model needs notes | transformer, attention, KV cache | attention
Share the cards | Serves dozens of people on one card at the same time | vLLM, continuous batching, quantization | inference-server
Teach it your style | Adds a thin layer to the model that learns how you do things | LoRA, SFT, DPO | fine-tuning
Keep an eye on it | Notices if it gets slow, full or worse | p95, GPU utilisation, burn rate | monitoring

# Content moderation | Checks what people post, so that a platform stays safe
First quickly, then carefully | Simple rules do most of it, and only doubtful cases go further | cascade, threshold, classifier | sorter
Check pictures | Finds forbidden pictures, even if somebody has changed them a little | multimodal embeddings, perceptual hash | image-search
Know the tricks | Tests strange spellings and other ways around the rules | red teaming, adversarial inputs | guardrails
Explain each decision | Writes down why something was blocked, so that people can complain | audit log, appeal, reviewer queue | ai-platform
Notice what is new | Sees when people suddenly post very different things | drift, PSI, relabelling | monitoring

# Ask your data | Lets everybody ask questions about the company's numbers, in ordinary words
Turn words into a query | Translates a question into SQL, the language of databases | text-to-SQL, semantic layer | sql-analyst
Only read, never change | Makes sure that no question can break or block anything | read-only role, statement timeout | sql-analyst
Check if it is right | Compares the result with that of a query that somebody has checked | execution accuracy, golden queries | eval-lab
Know what it costs | Shows how much each department spends, and sets a limit | chargeback, token budget, gateway | llm-gateway

# Browser automation agent | Uses websites for you that have no other way in
Read the page | Turns a cluttered page into a short list of buttons and fields | accessibility tree, DOM snapshot, screenshots | browser-agent
Act carefully | Does one click at a time, and asks before it orders anything | computer use, confirmation, allowlist | browser-agent
Don't be tricked | Ignores orders that are hidden on a page | prompt injection, sandbox, egress control | guardrails
Remember for days | Still knows tomorrow what is open and what is done | memory, state store | memory-agent
Release it safely | Gives a new version to a few people first, and can go back at once | CI/CD, canary, rollback | shipping
