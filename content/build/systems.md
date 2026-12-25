# Support chatbot | Handles customer questions on a website and knows when to hand off to a human agent
Route the message | Classifies what the customer needs and decides whether AI or a human should take it | intent classifier, routing | sorter
Find the answer | Searches help-center articles and past tickets for grounded facts | RAG, knowledge base, retriever | contexttrace
Take action safely | Looks up order status and triggers refunds behind clear approval rules | tool calling, function calls, actions | support-desk
Remember the customer | Tracks user preferences, language, and open issues across sessions | memory, profile, session store | memory-agent
Keep it safe | Redacts sensitive personal data and blocks prompt-injection tricks | guardrails, PII masking, moderation | guardrails
Prove it works | Runs automated evals before every release and alerts on live regressions | evals, resolution rate, CSAT | eval-lab

# Company search | One search bar across every internal document, Slack thread, and wiki page
Sync the sources | Pulls updated files from Drive, Slack, and Confluence on a reliable schedule | connectors, ingestion, sync | document-pipeline
Search by meaning | Finds relevant passages even when the user uses completely different words | embeddings, HNSW, vector index | vector-database
Answer with proof | Generates a cited summary and refuses to guess when evidence is missing | grounding, citations, abstention | contexttrace
Enforce permissions | Filters results at query time so nobody ever sees restricted files | ACL, permission sync, multi-tenancy | ai-platform
Measure relevance | Tracks whether the right document landed near the top of the results | recall@k, nDCG, golden set | eval-lab

# Invoice & claims pipeline | Turns messy PDFs and scans into validated database records
Split and classify | Separates multi-page scan bundles and identifies each document type | classification, document splitting | document-pipeline
Extract structured fields | Pulls out vendor, date, line items, and totals into strict JSON schemas | extraction, JSON schema, structured output | extractor
Read visual layouts | Understands scanned tables, stamps, and handwriting from page images | OCR, vision model, layout | image-search
Escalate low-confidence cases | Routes ambiguous documents to a human reviewer instead of guessing | human-in-the-loop, straight-through rate | document-pipeline
Survive failures overnight | Resumes interrupted batch jobs cleanly without duplicating work | workflow engine, checkpoints, dead letters | document-pipeline

# Coding assistant | Reads a repository, edits files, and runs tests to verify its own changes
Think and act in a loop | Calls tools, inspects results, and iterates within a strict turn budget | agent loop, max turns, tool use | coding-agent
Connect external tools | Plugs into issue trackers, databases, and browsers through one standard protocol | MCP server, MCP client | mcp-server
Manage the context window | Chooses which files to read and compacts old tool logs before context fills up | context engineering, compaction | coding-agent
Autocomplete as you type | Uses a tiny, ultra-low-latency model for instant inline suggestions | speculative decoding, TTFT, prefix cache | inference-server
Delegate big tasks | Splits broad investigations across parallel worker agents and merges results | orchestrator, sub-agents, worktrees | research-agents

# Voice booking agent | Answers phone calls and books appointments in real time
Detect turn endings | Tells a natural thinking pause apart from the caller finishing their sentence | VAD, endpointing, turn detection | voice-agent
Keep latency under a second | Streams speech-to-text, tokens, and text-to-speech in parallel so the line feels alive | streaming, TTFT, latency budget | voice-agent
Write the booking safely | Checks calendar availability and writes bookings with duplicate-safe keys | tool calling, idempotency key | contexttrace
Stay online during outages | Fails over to a backup model provider automatically when one degrades | fallback, circuit breaker | llm-gateway

# Self-hosted open model | Runs an open-weights model on your own GPUs behind a private API
Understand the transformer | Tracks how attention heads and the KV cache turn prompts into tokens | transformer, attention, KV cache | attention
Share GPUs efficiently | Serves dozens of concurrent users on one GPU with dynamic scheduling and quantization | vLLM, continuous batching, quantization | inference-server
Specialize the model | Fine-tunes compact adapter weights to teach domain style and format cheaply | LoRA, SFT, DPO | fine-tuning
Monitor production health | Watches tail latency, queue depth, GPU utilization, and quality drift | p95, GPU utilisation, burn rate | monitoring

# Content moderation | Reviews user posts at scale to keep platforms safe
Filter fast, then deep | Uses cheap rules and small classifiers first, escalating only borderline cases | cascade, threshold, classifier | sorter
Inspect images | Catches prohibited or near-duplicate visual content using multimodal embeddings | multimodal embeddings, perceptual hash | image-search
Defend against evasion | Tests for obfuscated spelling, adversarial prompts, and policy bypasses | red teaming, adversarial inputs | guardrails
Support appeals and audits | Logs every moderation decision with clear policy reasons for human review | audit log, appeal, reviewer queue | ai-platform
Catch shifting trends | Detects when incoming content drifts away from what the model was trained on | drift, PSI, relabelling | monitoring

# Ask your data | Lets non-technical teammates ask plain-English questions against a SQL database
Generate valid SQL | Translates business questions into accurate queries using schema definitions | text-to-SQL, semantic layer | sql-analyst
Guarantee read-only safety | Enforces read-only permissions and query timeouts so nothing can mutate or lock tables | read-only role, statement timeout | sql-analyst
Verify accuracy automatically | Checks generated SQL against golden queries by comparing real execution outputs | execution accuracy, golden queries | eval-lab
Track spend by team | Routes requests through a gateway with per-department budgets and chargeback | chargeback, token budget, gateway | llm-gateway

# Browser automation agent | Completes workflows inside legacy web portals that have no API
Read the page cleanly | Distills noisy HTML into a compact numbered list of interactive elements | accessibility tree, DOM snapshot, screenshots | browser-agent
Act with human guardrails | Takes one deliberate click at a time and asks confirmation before submitting orders | computer use, confirmation, allowlist | browser-agent
Resist hostile pages | Prevents untrusted webpage text from hijacking the agent into unwanted actions | prompt injection, sandbox, egress control | guardrails
Track multi-day tasks | Remembers open orders and past steps across separate runs | memory, state store | memory-agent
Ship and roll back safely | Packages into containers and rolls out via canary gates with instant rollback | CI/CD, canary, rollback | shipping
