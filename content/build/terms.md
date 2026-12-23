# abstention | Abstention | ai
The system decides not to answer because the evidence is too weak.
also: abstain, abstention rate
use: It prevents confident, invented answers. You choose a line, measure mistakes on both sides, and move it.
here: `decide()` compares the best reranker score with a threshold. "What is the salary of the CEO?" stops there.
heard: Abstention rate jumped to 21% overnight.
means: The system refuses far more questions than yesterday. Either people ask new things, or retrieval broke.
not: a [[refusal]], where the model declines for safety reasons.

# idempotency | Idempotency | software
Doing something twice has the same effect as doing it once.
also: idempotent
use: Networks lose replies, so everything gets repeated: uploads, payments, queue messages. If repeating is safe, retrying is safe.
here: The hash of the file finds the earlier upload, and the same document comes back.
heard: Is that endpoint idempotent?
means: If I call it again after a timeout, will something happen twice?
not: "never fails". It may fail. You can just try again without harm.

# idempotency-key | Idempotency key | software
A name for one intended action, sent along with it, so that repeats are recognised.
also: idempotency keys
use: Charging a card, sending an email, filing a request: anything without a natural fingerprint.
here: `leave-bayo-3-7-march` in the actions step.
heard: Send an idempotency key or we'll double-charge people.
means: Give each intended payment its own fixed name, and reuse it when retrying.
not: a random id per attempt, which protects nothing.

# cosine-similarity | Cosine similarity | ai
How closely two lists of numbers point in the same direction. 1 is the same, 0 is unrelated.
also: cosine distance, cosine
use: Comparing embeddings, and so finding texts with a related meaning.
here: You wrote it by hand in `similarity.py`. pgvector returns cosine *distance*, which is 1 minus this.
heard: We cut off at a cosine of 0.7.
means: Chunks less similar than 0.7 are ignored. Ask whether they mean similarity or distance.
not: a probability. 0.8 does not mean "80% likely to be right".

# embedding | Embedding | ai
A list of numbers that stands for the meaning of a text. Related texts get similar lists.
also: embedding model, embeddings, vector, embed
use: Search by meaning, grouping, finding duplicates, simple classifiers.
here: Each chunk is stored with a vector of 1,536 numbers.
heard: Did you re-embed after the model change?
means: Vectors from different models cannot be compared, so all of them must be made again.

# chunk | Chunk | ai
A piece of a document, small enough to search and large enough to understand.
also: chunking, chunk size
use: It is the unit you find, send to the model and cite. Bad cuts give bad answers, whatever the model.
here: `chunk_text` cuts by paragraph, then by sentence.
heard: What's your chunking strategy?
means: Where do you cut, how big are the pieces, and what do you attach to them?

# metadata | Metadata | software
Data about data: source, owner, date, heading, version.
use: Filtering, permissions, citations, deleting, and telling old from new.
here: Every chunk carries its document, position, heading and strategy.
heard: Can we filter on metadata?
means: Can the search look only at, say, this customer's documents from this year?

# token | Token | ai
The unit a language model reads and writes: a word or a piece of one. About 1.3 per English word.
also: tokens
use: Prices, limits and speed are all counted in tokens.
here: You count words in `chunk_text`. The model and the bill count tokens.
heard: We're burning a million tokens a day.
means: That is the volume we pay for. Ask how much is input and how much is output.
not: an access token, which is a kind of key.

# context-window | Context window | ai
Everything the model can see at once: instructions, sources, history and its own reply.
also: context length, context
use: It limits what fits. Long before that limit, more text costs more and useful parts get overlooked.
here: `build_prompt` keeps sources within a budget.
heard: It has a million-token context, just throw it all in.
means: It would fit. Price, speed, permissions and accuracy still have to be checked.

# context-engineering | Context engineering | ai
Deciding what goes into the context window for this one request, and what stays out.
use: It is most of the work in agents: choose, shorten, order and refresh information.
here: Retrieval, reranking and the word budget are all context engineering.
heard: That's a context engineering problem, not a model problem.
means: The model did fine with what it saw. It saw the wrong things.

# rag | Retrieval-augmented generation | ai
Look up relevant passages first, then let the model answer from them.
also: RAG
use: Answers about private or recent facts, with sources, without training a model.
here: The whole of ContextTrace is a RAG system.
heard: Is it RAG or fine-tuned?
means: Does it look facts up, or were they trained in? For facts that change, look them up.

# grounding | Grounding | ai
Tying an answer to given sources instead of the model's memory.
also: grounded, groundedness
use: It makes an answer checkable, and lowers invention.
here: "Use only the numbered sources below."
heard: The answer is fluent but ungrounded.
means: It reads well, and no source supports it.

# faithfulness | Faithfulness | ai
The share of statements in an answer that its sources support.
also: faithful
use: The main quality number for the answering half of a RAG system.
here: The release gate blocks below 0.90.
heard: Faithfulness is up, relevance is down.
means: It sticks to the sources better, and answers the actual question worse.

# hallucination | Hallucination | ai
A statement the model invents, in the same confident tone as a true one.
also: hallucinate, hallucinated
use: Naming the risk that grounding, citations and abstention exist to control.
here: "You get 30 days [1]", when source 1 says 25.
heard: What's your hallucination rate?
means: How often do your answers contain something unsupported, and how do you know?

# citation | Citation | ai
A pointer from a statement to the passage it came from.
also: citations
use: People can verify, and so can your code.
here: `check_citations` refuses sources that do not exist or do not contain the number.
heard: Citations are there but they don't support the claim.
means: The numbers in brackets look right, and nobody checked them.

# top-k | Top-k | ai
Keep the k best results.
also: top k
use: More results find more, and add noise, cost and time.
here: `search(..., k=3)`.
heard: Bump top-k to 10.
means: Send ten chunks instead of three. Ask what that does to quality and price.
not: the top-k setting for sampling, which limits which next words a model may pick.

# retrieval | Retrieval | ai
Finding the passages that may contain the answer.
also: retriever
use: If it fails, the model has no chance. So measure it separately.
here: Vector search, keyword search, fusion and reranking together.
heard: It's a retrieval failure, not a generation failure.
means: The right passage never reached the model.

# dense-retrieval | Dense retrieval | ai
Search by embedding, that is, by meaning.
also: dense, vector search, semantic search
use: Finds "vacation" when the text says "leave".
here: `vector_search.py`.
heard: Dense alone misses the SKUs.
means: Search by meaning cannot find exact product codes. Add keyword search.

# bm25 | BM25 | ai
The classic formula for keyword search. Rare words count more, repeats count less and less.
also: sparse retrieval, keyword search
use: Codes, names and exact terms, where embeddings are blind. Fast and free.
here: `keyword_search.py` finds `E-4012`.
heard: Did you compare against BM25?
means: Does your clever search beat the simple one from the nineties? Often it barely does.

# hybrid-search | Hybrid search | ai
Search by meaning and by words together, then merge.
also: hybrid
use: Each covers the other's blind spot.
here: `fusion.py` merges both lists.
heard: We went hybrid and recall jumped.
means: Adding the second search found passages that were missed before.

# rrf | Reciprocal rank fusion | ai
Merging ranked lists by place instead of score: 1 / (60 + place), added up.
also: RRF
use: Combines lists whose scores cannot be compared, with nothing to tune.
here: `fuse()`.
heard: Just RRF the two lists.
means: Merge by position. Do not try to add a cosine to a BM25 score.

# reranker | Reranker | ai
A model that reads the question and one passage together, and scores the match.
also: reranking, rerank, cross-encoder
use: Puts the best passage first. Too slow for everything, good for a shortlist.
here: `rerank.py`, with a fallback when it is down.
heard: Retrieve 50, rerank to 5.
means: Find 50 candidates cheaply, read them carefully, and send the best five to the model.

# hnsw | HNSW | ai
An index for finding near vectors quickly by walking through a network of neighbours.
use: Fast search over millions of vectors. It sometimes misses a good one.
here: Not needed yet: a few thousand chunks can be compared one by one.
heard: Raise ef_search, recall is poor.
means: Let the index look at more neighbours: slower, and fewer misses.

# full-scan | Sequential scan | software
The database reads every row, because there is no index or it is not worth using.
also: full table scan, seq scan
use: Fine for small tables. For large ones it is the first thing to look for in a slow query.
here: Exact vector search is one, on purpose.
heard: EXPLAIN shows a seq scan on a 50-million-row table.
means: The query reads everything. It probably needs an index.

# database-index | Database index | software
A sorted extra structure that lets the database jump to the right rows.
use: Fast reads, paid for with slower writes and extra space.
here: `UNIQUE` on `content_hash` creates one, so the duplicate check is instant.
heard: There's no index on document_id.
means: Finding one document's chunks reads the whole table.

# hash | Hash | software
A short fingerprint computed from any data. The same data always gives the same one.
also: SHA-256, content hash, checksum
use: Spotting duplicates and changes, building cache keys, dividing users fairly.
here: It recognises repeated uploads, and later decides who gets a new version.
heard: Compare the checksums.
means: Check by fingerprint whether two files are identical.
not: encryption. You cannot turn a hash back into the data.

# utf-8 | UTF-8 | software
The usual way to store text as bytes. It covers every script and emoji.
also: encoding
use: Reading bytes with the wrong encoding gives "naÃ¯ve" where "naïve" belongs.
here: Uploads that are not valid UTF-8 get a 422.
heard: It's an encoding issue.
means: The bytes are fine. Somebody read them with the wrong table.

# transaction | Transaction | software
Several database changes that all happen, or none of them does.
also: commit, ACID
use: No half-finished states. Until the commit, nobody else sees the changes.
here: Document row and status are written together. S3 cannot take part.
heard: Keep network calls out of the transaction.
means: While you wait for a slow service, you hold locks and others queue behind you.

# dual-write | Dual write | software
Writing the same fact to two systems with nothing that covers both.
also: dual writes
use: Recognising a bug before it happens: sooner or later one write succeeds and the other does not.
here: File in S3, row in Postgres. Order plus a nightly sweep keeps them in step.
heard: That's a dual write. Use an outbox.
means: Write the message into the same database first, and let a separate job deliver it.

# outbox | Outbox pattern | software
Store "please send this" in the same transaction as the data. A separate job does the sending.
also: transactional outbox
use: The safe cure for dual writes to queues and other services.
here: Your `pending` status is a small outbox: the row itself is the message to the worker.
heard: Events go through the outbox.
means: They cannot be lost when the process dies between saving and sending.

# race-condition | Race condition | software
The result depends on who happens to be first.
also: race
use: Explains bugs that appear once a week and never on your laptop.
here: Two uploads of the same file, and one deletes what the other needs.
heard: Looks like a race.
means: Two things overlapped in time. Look for a gap between "check" and "act".

# object-storage | Object storage | software
Storage for whole files, found by a key. S3 is the best-known one.
also: S3, bucket, blob storage
use: Cheap, huge and durable. The database keeps only the key.
here: `storage.py` puts each file under its hash.
heard: Put it in a bucket, not in Postgres.
means: Large files belong in object storage, with a pointer in the table.

# fail-fast | Fail fast | software
Stop at the first sign of a wrong setup, with a clear message.
use: The error appears next to its cause, not hours later somewhere else.
here: `load_settings` names all missing values at the start.
heard: It should fail fast on bad config.
means: Better not to start at all than to break at the first customer.

# secret | Secret | ops
A value that gives access: password, API key, token.
also: secrets, API key, secret manager
use: Kept out of code, logs and chat. Changing one regularly is called rotating.
here: `describe` prints `OPENAI_API_KEY=set`, never the key.
heard: Rotate it, it was in the logs.
means: Treat the key as stolen: make a new one and switch the old one off.

# status-code | HTTP status code | software
The three-digit result of a web request. 2xx worked, 4xx your mistake, 5xx our mistake.
also: status codes, 4xx, 5xx
use: Clients, retries and alerts decide by it.
here: 201 for a new upload, 200 for a repeat, 415 and 422 for bad files.
heard: We're seeing a spike of 429s.
means: Something sends too many requests and is being told to slow down.

# migration | Migration | software
A numbered script that changes the structure of a database.
also: migrations, schema change
use: Every copy of the database gets the same changes in the same order.
here: You have four, made with Alembic.
heard: Is the migration backwards compatible?
means: Will the version now running survive it? During a release, both run at once.

# backfill | Backfill | ops
Filling in data for records that existed before a change.
also: backfilling, re-embed
use: New columns, new embeddings, corrected values, done beside the live system.
here: A new embedding model means new vectors for all old chunks.
heard: The backfill will take six hours.
means: The old data is being processed again. Ask whether it slows down the live system.

# batch | Batch | software
Many items handled in one go.
also: batches, batching, batch size
use: Fewer calls and more throughput. Each single item may wait longer.
here: 64 chunks in one embedding call.
heard: Run it through the batch API.
means: No one is waiting for it, so send it in bulk. Providers often charge about half.

# worker | Worker | ops
A process that does jobs in the background.
also: workers, background job, consumer
use: The website stays fast because the slow work happens elsewhere.
here: Picks up `pending` documents, then cuts and embeds them.
heard: Scale the workers, not the API.
means: The queue is the bottleneck. Start more background processes.

# queue | Queue | ops
A waiting line for jobs between the one who asks and the one who works.
also: message queue, queue depth
use: Absorbs bursts, and survives a worker crash.
here: The rows with status `pending` are your queue.
heard: Queue depth is climbing.
means: Jobs arrive faster than they are finished. It will not get better by itself.

# lease | Lease | software
A claim on a job that ends by itself unless it is renewed.
also: visibility timeout, lock timeout
use: A crashed worker's job becomes free again, with nobody stepping in.
here: `until = now + 30` in `claim`.
heard: The visibility timeout is shorter than the job.
means: The job becomes free while still being worked on, so it runs twice.

# at-least-once | At-least-once delivery | software
A message arrives one or more times, never zero.
also: exactly-once, at-most-once
use: What nearly all queues really promise. So the receiver must cope with repeats.
here: An expired lease can hand a document out twice.
heard: Consumers must be idempotent.
means: You will get duplicates. Make them harmless.

# transient-error | Transient error | software
A failure that goes away by itself: a hiccup, an overload, a timeout.
also: transient, retryable
use: Tells you what to retry. Everything else needs a person or a different request.
here: 429 and 5xx are retried, 400 is not.
heard: Is it transient or permanent?
means: Will trying again help?

# backoff | Exponential backoff | software
Wait longer after each failure: 1 s, 2 s, 4 s and so on.
also: backoff, jitter
use: Gives a struggling service room. The random part, jitter, keeps clients from returning together.
here: `next_step` in `retries.py`.
heard: Add backoff with jitter.
means: Do not hammer it, and do not all come back in the same second.

# retry-storm | Retry storm | ops
Many clients retry at once and keep a service down that would have recovered.
also: thundering herd
use: Explains why an outage goes on after its cause has gone.
here: The hundred clients in the retries step.
heard: The outage was five minutes, the retry storm was forty.
means: Our own retries were the longer half of the problem.

# dead-letter-queue | Dead-letter queue | ops
Where jobs go when they have failed too often.
also: DLQ, dead letter
use: Nothing is lost, nothing repeats forever, and a person can look.
here: Status `dead` after five attempts.
heard: Check the DLQ before you replay.
means: See why they failed first, or they will fail again.

# workflow | Workflow | ai
Steps fixed in your code, some of which call a model.
also: pipeline
use: Predictable, testable, cheap. The right choice when you know the steps.
here: Search, rerank, decide, answer, check.
heard: Does it need to be an agent, or is a workflow enough?
means: Can we write down the steps? Then let code run them.

# temperature | Temperature | ai
How freely a model picks less likely words. Low is steady, high is varied.
also: sampling
use: Low for extraction, higher for ideas.
here: Not a cure for bad JSON or wrong facts.
heard: Set temperature to 0 so it's deterministic.
means: It becomes steadier, not identical and not more correct. Some newer models do not accept the setting.

# stop-reason | Stop reason | ai
Why the model stopped writing: finished, out of room, wants a tool, declined.
also: finish reason, stop_reason
use: Tells a complete reply from half of one.
here: `read_reply` looks at it before parsing.
heard: Check the finish reason.
means: The reply may be cut off. Look before you blame the model.

# refusal | Refusal | ai
The model declines to answer for safety reasons.
use: Handle it as its own case. Retrying the same thing rarely helps.
here: `read_reply` returns `refused`.
heard: We're getting false refusals on medical terms.
means: Harmless requests are being declined because they sound risky.

# structured-output | Structured output | ai
Forcing the reply into an agreed form, usually JSON that matches a schema.
also: JSON mode, schema
use: Your code can use the reply directly.
here: `answer` and `sources`.
heard: Use structured outputs instead of begging for JSON.
means: Let the API guarantee the shape. The content can still be wrong.

# prompt | Prompt | ai
The text the model receives: instructions, sources and the question.
also: prompt template
use: It is program code in plain language: versioned, tested and reviewed.
here: `prompts.py`.
heard: What prompt version was that?
means: Without the version we cannot repeat or explain the answer.

# prompt-cache | Prompt cache | ai
The provider keeps its work for the beginning of a prompt and charges less when it returns unchanged.
also: prompt caching, cached tokens
use: Long, fixed instructions become much cheaper and faster.
here: Rules first, question last.
heard: Our cache hit rate is zero.
means: Something at the start of the prompt changes every time. Often it is a timestamp.

# latency | Latency | ops
How long one request takes.
use: For chat, time to first token matters most: that is when the waiting feels over.
here: Each span has one.
heard: TTFT is fine, total latency isn't.
means: It starts quickly and writes for too long. Ask for shorter answers.
not: throughput, which is how many requests are finished per second.

# throughput | Throughput | ops
How much work is finished per second.
also: requests per second, QPS, tokens per second
use: Decides how many users one machine can serve.
here: Batches raise it, and each item may wait longer.
heard: We traded latency for throughput.
means: Each person waits a little longer so that many more can be served.

# saturated-eval | Saturated evaluation | ai
A test everybody passes, so it cannot tell better from worse.
also: saturated
use: Knowing when to write harder questions.
here: Your challenging run scored 1.0 on everything.
heard: That benchmark is saturated.
means: All models score near the top. A higher number there says nothing.

# golden-set | Golden set | ai
Questions with checked right answers, used to test each version.
also: golden dataset, eval set, ground truth
use: The one thing you compare everything against. Small and hard beats large and easy.
here: `QUESTIONS`, with the facts each answer needs.
heard: Is that case in the golden set?
means: Are we testing this problem, or only hoping?

# eval | Evaluation | ai
Measuring quality on fixed cases.
also: evals, eval, offline eval
use: Without it, every change is an opinion.
here: The whole "Prove it works" stage.
heard: Do you have evals for that?
means: How do you know it works, other than having tried it twice?

# hit-rate | Hit rate at k | ai
The share of questions for which a right passage is among the first k.
also: Hit@k, Hit@1, Hit@3, hit rate
use: The upper limit for your answers: the model cannot use what was not found.
here: `retrieval_metrics.py`.
heard: Hit@5 is 0.9.
means: For one question in ten, the answer never reaches the model.

# recall | Recall | ai
Of everything that should be found, how much was found.
also: recall@k
use: Matters most when missing something is expensive.
here: Questions that need two chunks.
heard: High recall, low precision.
means: It finds nearly everything, together with a lot of rubbish.

# precision | Precision | ai
Of everything that was returned, how much was right.
use: Matters most when a false alarm is expensive.
here: A higher abstention threshold gives fewer, more reliable answers.
heard: We need precision here, not recall.
means: Better to miss a few than to be wrong.

# mrr | Mean reciprocal rank | ai
The average of 1 / place of the first right result.
also: MRR, nDCG
use: Shows whether the right result is *high up*, not only present.
here: In your saved evaluation runs.
heard: MRR went from 0.6 to 0.8.
means: The right passage moved from about second place towards first.

# slice | Slice | ai
A part of the test cases, scored on its own: by language, customer, question type.
also: slices, slicing
use: Finds the group that fails while the average looks fine.
here: Single-fact against two-fact questions.
heard: Slice it by document type.
means: The average hides something. Show me each group.

# paired-comparison | Paired comparison | ai
Both versions answer the same cases, and you look only at where they differ.
also: paired test
use: Finds real differences with far fewer questions.
here: `compare()`.
heard: Is that paired?
means: Did both see the same questions? If not, part of the difference is the questions.

# statistical-significance | Statistical significance | ai
Luck alone would rarely produce a difference this large.
also: p-value, statistically significant, significant
use: Stops you from shipping noise.
here: `p < 0.05` in `compare.py`.
heard: It's significant but tiny.
means: The effect is real, and maybe not worth the money.

# llm-judge | LLM judge | ai
A model that grades the answers of another.
also: LLM-as-a-judge, autograder
use: Thousands of grades overnight. Only as good as its agreement with people.
here: `judge.py` checks the judge.
heard: What's your judge's agreement with humans?
means: Why should I believe that score?

# kappa | Cohen's kappa | ai
Agreement between two graders, after taking away what luck would give.
also: kappa, inter-annotator agreement
use: Shows a lazy grader who always says "good".
here: In `agreement()`.
heard: Our annotators only reach 0.5.
means: People disagree about the task itself. Fix the guideline before the model.

# self-preference | Self-preference bias | ai
Judges tend to favour text written in their own style.
also: position bias, judge bias
use: One of the known biases, along with favouring the first or the longer answer.
here: A reason to use a different model as judge.
heard: Swap the order and run it again.
means: Check whether the judge just likes whichever answer comes first.

# trace | Trace | ops
The full record of one request, from start to end.
also: traces, tracing, distributed tracing
use: Turns "it was wrong at 14:02" into the exact step.
here: What your project is named after.
heard: Send me the trace ID.
means: With that number I can see everything that happened in your request.

# span | Span | ops
One timed piece of work inside a trace.
also: spans, OpenTelemetry
use: Shows where time and mistakes come from.
here: `with tracer.span("rerank"):`.
heard: The model span is 4 of the 5 seconds.
means: Making the database faster would not be noticed.

# p95 | p95 | ops
95 of 100 requests are at least this fast. p50 is the middle one.
also: p50, p99, percentile, tail latency
use: Averages hide the slow ones. Percentiles show them.
here: `percentile(values, 95)`.
heard: p50 is flat, p99 is on fire.
means: Most people notice nothing, a few wait terribly long.

# observability | Observability | ops
Being able to find out from outside what goes on inside.
also: monitoring, logs, metrics
use: Logs, metrics and traces, joined by a request id.
here: Trace each answer with its chunks, scores and versions.
heard: We're flying blind there.
means: We record nothing in that part. We could not explain a failure.

# slo | SLO | ops
A target for how well a service should work, such as "99.5% of answers within 6 s".
also: SLA, SLI
use: Decides when to stop building and repair. The allowed failures are the error budget.
here: The p95 limit in the release gate could be one.
heard: We've burned the error budget.
means: We have failed as much as we allowed ourselves. Reliability comes first now.
not: an SLA, which is a promise in a contract, with penalties.

# self-hosted | Self-hosting | ai
Running an open model on machines you control.
also: self-hosted, vLLM, inference server
use: Steady high volume, private data, or a model you have changed.
here: A comparison to make when your bill grows.
heard: Can we self-host it on one GPU?
means: Does the model fit in the memory, and is it fast enough for all users at once?

# quantization | Quantization | ai
Storing a model's numbers with fewer bits.
also: quantized, 4-bit, int8
use: The model needs a half or a quarter of the memory, with slightly worse answers.
here: It would decide which graphics card you need.
heard: Run the 4-bit quant.
means: Use the shrunken version. Test it on your own questions first.

# kv-cache | KV cache | ai
The model's stored working for text it has already read.
also: prefill, decode
use: Avoids reading everything again for each new word. It uses a lot of GPU memory.
here: It is what makes prompt caching possible.
heard: We're out of KV cache.
means: Too many or too long conversations at once for that GPU.

# cache | Cache | software
A kept result, so you do not have to compute it again.
also: caching, cache hit, cache key
use: Faster and cheaper, at the risk of being out of date.
here: `AnswerCache`, with tenant and versions in the key.
heard: It's a cache invalidation bug.
means: The data changed, and the old copy is still being served.

# semantic-cache | Semantic cache | ai
A cache that also matches questions with a similar meaning.
also: semantic caching
use: More hits, and sometimes the answer to a different question.
here: Not used. "Can I" and "Can I not" are neighbours.
heard: The semantic cache served the wrong answer.
means: Two questions were similar enough for the cache and different for the person.

# ttl | TTL | software
How long a stored thing stays valid.
also: time to live, expiry
use: A safety net for changes you forgot about.
here: One hour in `AnswerCache`.
heard: Just set a short TTL.
means: Accept old data for a few minutes, so we need not track every change.

# rate-limit | Rate limit | ops
The most requests allowed in a period.
also: rate limiting, rate limiter, throttling, 429
use: Protects you, your provider and your other customers.
here: One `Bucket` for each customer.
heard: We're getting rate limited.
means: Too many requests or tokens per minute. Slow down, batch, or ask for more.

# token-bucket | Token bucket | software
A limiter with a store of coins that refills steadily.
also: leaky bucket
use: Allows short bursts and holds the average.
here: `limits.py`.
heard: Bucket of 100, refill 10 a second.
means: Up to 100 at once, then 10 per second.
not: about model tokens, though you can count those with it.

# noisy-neighbour | Noisy neighbour | ops
One customer uses so much that others suffer.
also: noisy neighbor
use: A reason for limits per customer, not only in total.
here: Globex's loop, Acme's errors.
heard: Tenant 14 is a noisy neighbour.
means: Their load is slowing everybody down.

# circuit-breaker | Circuit breaker | ops
Stops calling a service that keeps failing, and tries again later.
also: breaker
use: Fails in milliseconds instead of 30 seconds, and gives the other side room.
here: `breaker.py`: closed, open, half-open.
heard: The breaker's open.
means: We have stopped calling them. *Open* means no calls go through.

# cascading-failure | Cascading failure | ops
One slow part ties up the others until everything is down.
also: cascading failures
use: The reason for timeouts, limits and breakers.
here: A hanging model provider takes the document list down too.
heard: It cascaded into checkout.
means: A small part failed, and the important part went with it.

# timeout | Timeout | software
The longest you are willing to wait.
also: timeouts, deadline
use: Without one, a hanging service makes you hang too.
here: Each call to storage, database and model needs one.
heard: What's the timeout on that call?
means: Many libraries wait for minutes, or forever, if you do not say.

# graceful-degradation | Graceful degradation | ops
Give people less instead of nothing.
also: degraded, fall back
use: Keeps the important part alive during an outage.
here: Search order when the reranker is down, passages when the model is down.
heard: We're running degraded.
means: It works with something missing. Is anyone alerted?

# multi-tenancy | Multi-tenancy | software
Several customers share one system without seeing each other.
also: multi-tenant, tenant, tenant isolation
use: Cheaper than one system each, as long as the separation holds.
here: `visible()` runs before every search.
heard: Is that query tenant-scoped?
means: Does it have a condition on the customer? If not, it leaks.

# authorization | Authorization | software
Deciding what this person may do.
also: authz, permissions, ACL, access control
use: Checked in code for every request, never by the model.
here: Tenant and groups in `tenancy.py`.
heard: Authn is fine, authz is broken.
means: We know who they are, and we let them see too much.
not: authentication (authn), which is finding out who they are.

# fail-closed | Fail closed | software
If the check cannot be made, the answer is no.
also: fails closed, fail open
use: For security. A broken lock should stay shut.
here: No tenant means no documents.
heard: Does the guardrail fail open or closed?
means: When the safety check itself is down, does the request go through?

# prompt-injection | Prompt injection | ai
Text the model reads contains orders, and it follows them.
also: indirect prompt injection, injection
use: The biggest security problem of LLM systems, and not fully solved.
here: An uploaded document that wants to show an image.
heard: That's an indirect injection vector.
means: Outsiders can place text there that our model will read.
not: a jailbreak, where the *user* tries to talk the model out of its rules.

# data-exfiltration | Exfiltration | ai
Getting data out to somebody who should not have it.
also: exfiltrate, data exfiltration
use: Look for ways out: links, images, emails, web requests.
here: The key in the image's address.
heard: Can it exfiltrate through Markdown?
means: Can the model write an image link that sends data out by itself?

# lethal-trifecta | Lethal trifecta | ai
Private data, untrusted text and a way out, all in one agent.
use: A quick check. With all three, an attacker's text can steal data. Remove one.
here: Your assistant has the first two, so `safe_answer` closes the third.
heard: Email tool plus web browsing? That's the trifecta.
means: A web page could tell the agent to mail out private files.

# guardrail | Guardrail | ai
A check around the model, on what goes in or comes out.
also: guardrails, content filter
use: Catches known kinds of trouble. Each one costs time and has false alarms.
here: Citation check, answer cleaning.
heard: Add a guardrail for that.
means: Ask which: a rule in code, a small model, or only a hopeful sentence in the prompt?

# agent | Agent | ai
A model that chooses its next step in a loop, using tools, until it is done.
also: agents, agentic, agent loop
use: For tasks whose steps you cannot know in advance.
here: `run_agent`, for questions with several parts.
heard: Let's make it agentic.
means: Let the model decide the steps. Ask what the fixed steps cannot do today.

# tool-calling | Tool calling | ai
The model writes the name of a function and its arguments. Your code runs it.
also: function calling, tool use, tool call
use: Lets a model look things up and act.
here: `tools[action](argument)`.
heard: It's hallucinating tool arguments.
means: It fills in values it does not know. Validate them, and improve the description.

# mcp | MCP | ai
Model Context Protocol, a standard way to offer tools and data to AI applications.
also: MCP server, Model Context Protocol
use: Write the connection once, use it from many applications.
here: Your search could be offered as an MCP tool.
heard: Is there an MCP server for it?
means: Can my assistant use that system without extra code? Check who wrote the server.

# human-in-the-loop | Human in the loop | ai
A person confirms before something important happens.
also: HITL, approval
use: For actions that are expensive, public or hard to undo.
here: `approve()` is tied to exactly what was shown.
heard: Put a human in the loop for refunds.
means: The agent prepares, a person decides.

# automation-bias | Automation bias | ai
People trust a machine's suggestion too quickly, especially after a hundred good ones.
also: approval fatigue, alert fatigue
use: Ask rarely, about things that matter, and show the risk.
here: The reason to approve actions, not every search.
heard: They're just rubber-stamping.
means: Nobody reads the approvals any more, so they protect nothing.

# memory | Agent memory | ai
What an agent keeps between conversations.
also: long-term memory
use: Preferences, decisions, facts about ongoing work, looked up when needed.
here: The log is its short memory. A table would be the long one.
heard: Does it have memory?
means: Does it still know tomorrow what I said today? And can I delete it?

# fine-tuning | Fine-tuning | ai
Training an existing model further on your own examples.
also: fine-tune
use: Style, format and narrow repeated tasks. Poor for facts that change.
here: Last on the list, after documents, search, ranking and prompt.
heard: We should fine-tune on our docs.
means: Usually they want RAG. Ask which mistake it should repair.

# distillation | Distillation | ai
A small model learns from the answers of a large one.
also: distilled, student model, teacher model
use: Near the quality of the large one on one task, for much less money.
here: Possible once you have thousands of checked answers.
heard: Distil it down.
means: Teach a cheap model this one job. Check whether the provider's terms allow it.

# model-routing | Model routing | ai
Sending easy requests to a cheap model and hard ones to a strong one.
also: router, model router
use: Lower cost, if the router is reliable.
here: Single questions to the pipeline, multi-part ones to the agent.
heard: Route the easy stuff to the small model.
means: Someone has to decide what is easy. Measure that decision too.

# error-analysis | Error analysis | ai
Reading failures one by one and sorting them by cause.
also: failure analysis, triage
use: Shows what to repair next. The best-spent hour of the week.
here: `diagnose` and `priorities`.
heard: Have you looked at the data?
means: Have you actually *read* fifty examples?

# data-flywheel | Data flywheel | ai
Use brings failures, failures become test cases, tests bring improvements, improvements bring use.
also: flywheel
use: Why a product with users gets better in ways a demo cannot.
here: Each thumbs down becomes a question in the golden set.
heard: That feeds the flywheel.
means: We keep this example and learn from it.

# drift | Drift | ops
Things slowly change after release: questions, documents, the model behind the API.
also: data drift, model drift
use: Explains quality that drops while nobody touched the code.
here: Watch the abstention rate and the scores over time.
heard: It might be drift.
means: The world moved. Compare this month's questions with those in the test set.

# regression | Regression | ops
Something that worked, and no longer does, because of a change.
also: regressions, regression test
use: Each repaired bug gets a test, so it cannot return unseen.
here: The release gate looks for them.
heard: That's a regression from Tuesday's deploy.
means: It worked on Monday. Compare the two versions.

# ci-cd | CI/CD | ops
Each change is built, tested and released automatically.
also: CI, continuous integration, continuous deployment
use: Small, frequent, checked releases instead of rare, frightening ones.
here: The evaluation runs there, on every pull request.
heard: CI is red.
means: An automatic check failed. Nothing gets merged until it is green.

# eval-gate | Eval gate | ai
A release rule: worse answers block the change.
also: release gate, quality gate
use: Protects quality the way tests protect code.
here: `check_release`.
heard: It didn't pass the gate.
means: At least one agreed number got too bad.

# canary | Canary release | ops
A new version goes to a small share of people first.
also: canary, gradual rollout, staged rollout
use: Problems hit 5% instead of everybody.
here: `in_rollout(user, "answers-v2", 5)`.
heard: It's at 5% canary.
means: One in twenty people has it. We are watching the numbers.

# feature-flag | Feature flag | ops
A switch that turns code on or off without a new release.
also: feature flags, flag
use: Release code quietly, turn it on for some people, turn it off in seconds.
here: The flag's name goes into the hash.
heard: It's behind a flag.
means: The code is live, and nobody sees it yet.

# rollback | Rollback | ops
Going back to the last version that worked.
also: roll back, revert
use: The first move in an outage. Look for the cause afterwards.
here: Set the percentage to 0. An index switches back to its previous version.
heard: Roll back first, debug later.
means: Stop the harm now. Understanding can wait an hour.

# ab-test | A/B test | ai
Two versions run at once for randomly chosen people, and you compare results.
also: A/B testing, online experiment, online eval
use: Shows the real effect on people, which no test set can.
here: The rollout already divides people fairly.
heard: Offline it won, online it lost.
means: Better on our test questions, worse for real people. The test set is not like real life.

# incident | Incident | ops
Something is broken for users, and people stop their other work to repair it.
also: outage, postmortem, on call
use: Say it early, stop the harm, tell people, then learn from it.
here: The provider outage in the breaker step.
heard: Who's the incident commander?
means: Who coordinates? That person does not repair, they keep the overview.

# deployment | Deployment | ops
Putting a new version on the servers.
also: deploy, blue-green
use: Kept apart from *releasing*: code can be on the server and switched off.
here: Index versions switch the way a blue-green deployment does.
heard: It's deployed but not released.
means: It is on the servers, with its flag off.

# container | Container | ops
A program packed with everything it needs to run.
also: Docker, image, pod, Kubernetes
use: Runs the same on your laptop and on the server.
here: Your `compose.yaml` starts Postgres with pgvector in one.
heard: The pod is in CrashLoopBackOff.
means: The program starts, stops at once, and is started again. Read its first log lines.

# unit-test | Unit test | software
A small automatic check of one function.
also: unit tests, mock, pytest
use: Runs in milliseconds and lets you change code without fear.
here: The checks under each editor are unit tests.
heard: It's all mocked.
means: The tests replace the real services, so they may miss how those really behave.

# async | Async | software
While one task waits, the program does another.
also: asynchronous, await
use: AI services mostly wait for models, so one process can serve many people.
here: A blocking call in an `async` route stops every other request.
heard: You're blocking the event loop.
means: One slow, non-async call is holding everybody up.

# streaming | Streaming | software
Sending the answer piece by piece while it is being written.
also: stream
use: People start reading after half a second instead of eight.
here: Conflicts with checking citations first. Many systems stream, then mark what fails.
heard: Can we stream it?
means: Show text as it comes. Ask what happens if a check fails half-way.

# pull-request | Pull request | software
A proposed change that others read before it becomes part of the project.
also: PR, code review, diff
use: Finds mistakes, and spreads knowledge.
here: Take one step to your repo, and open one for it.
heard: Can you split the PR?
means: It is too large to review properly.

# technical-debt | Technical debt | software
A shortcut that makes later changes slower.
also: tech debt
use: Sometimes worth it. Write down what you owe.
here: The commented-out block in `save_document_chunks`.
heard: That's tech debt from the launch.
means: We knew. Nobody has come back to it.

# tokenizer | Tokenizer | ai
The program that cuts text into the pieces a model works with, and turns each piece into a number.
also: tokenizers, tokenization
use: Every model has its own. It decides how long your text is for the model, and so what it costs.
prod: Runs before every request. You use it to count, to cut text to a limit, and to explain why another language costs more.
heard: Are we counting with the right tokenizer?
means: Another model cuts text differently, so our length limits and cost estimates may be wrong.
not: the model. It has no understanding, only a list of pieces and merge rules.

# bpe | Byte pair encoding | ai
A way to build a tokenizer: again and again, join the two neighbouring pieces that occur together most often.
also: BPE, merges
use: Frequent words become one piece, rare ones stay in several. Nothing is ever unknown.
prod: The method behind the GPT, Llama and Claude families of tokenizers. The learned merges are shipped as a file next to the model.
heard: It's a BPE quirk, the space belongs to the next token.
means: The strange behaviour comes from how text is cut, not from the model's thinking.

# vocabulary | Vocabulary | ai
The complete list of pieces a model knows, each with its number.
also: vocab, vocab size
use: A larger one makes texts shorter and the model's last layer bigger.
prod: `vocab_size` in a model's configuration, usually 30,000 to 200,000. It must match between tokenizer and model.
heard: Vocab size mismatch when loading the checkpoint.
means: The tokenizer and the model files do not belong together.

# special-token | Special token | ai
A piece with a function instead of a text, such as "here the assistant begins" or "the end".
also: special tokens, end-of-sequence, EOS
use: They give a chat its structure and tell the model when to stop.
prod: If a user can type them and they are treated as real, the user can fake a system message. So user text is encoded without them.
heard: It never emits EOS, so it runs to the limit.
means: The model does not produce its end mark and keeps writing until it is cut off.

# language-model | Language model | ai
A program that gives a probability to every possible next token.
also: LLM, LLMs, large language model
use: Repeating "predict the next token" is enough to write, translate, answer and code.
prod: You meet it as an API: text in, text out, paid by the token.
heard: At the end of the day it's a language model, not a database.
means: It produces what is plausible. For facts, give it a source.

# attention | Attention | ai
The step in which each word collects information from the other words, weighted by how relevant they are.
also: self-attention
use: It lets a model connect "it" to the right noun, however far away.
prod: Its cost grows with the square of the length. That is why long contexts are slow and why there are so many tricks around it.
heard: Turn on flash attention, we're wasting the GPU.
means: Use a faster way to compute the same thing.

# causal-mask | Causal mask | ai
The rule that a word may only look at earlier words.
also: causal attention, masked attention
use: Otherwise the model would see the answer during training.
prod: Models that write have it. Embedding models often do not, because they may read the whole text at once.
heard: Is this encoder causal?
means: Does each token see only the past, or the whole text?

# attention-head | Attention head | ai
One of several attentions that run side by side, each looking for something else.
also: attention heads, multi-head attention
use: One can follow grammar while another follows names.
prod: `num_attention_heads` in a model's configuration. The number of key-value heads decides how large the KV cache gets.
heard: It shares KV heads, so it serves cheaply.
means: The model was built to need less memory for each conversation.

# logits | Logits | ai
The raw scores for every possible next token, before they become probabilities.
also: logit
use: Temperature, top-p and forced formats all work by changing these scores.
prod: Some APIs return their logarithms as `logprobs`, which helps to see how sure the model was.
heard: We mask the logits so it can only produce valid JSON.
means: Forbidden tokens get a score of minus infinity.

# softmax | Softmax | ai
Turns any list of scores into probabilities that add up to 1.
use: The highest score gets the largest share, but the others keep a chance.
prod: Inside every classifier and every attention step. You meet it when setting a temperature or reading confidence values.
heard: Don't read the softmax as confidence.
means: 0.98 there does not mean it is right 98% of the time.

# top-p | Top-p | ai
Choose only among the most probable tokens that together reach the share p.
also: nucleus sampling, top_p
use: It cuts off the long tail of nonsense, and lets more through when many words are plausible.
prod: Change temperature or top-p, not both. Some newer models no longer accept either.
heard: Drop top-p to 0.9, it goes off the rails sometimes.
means: Forbid the improbable words that start the nonsense.

# perplexity | Perplexity | ai
How surprised a language model is by a text. Roughly: among how many words it is hesitating.
use: Compares models during training without any questions and answers.
prod: Seen in training runs and papers. It says little about whether a chat model is helpful.
heard: Perplexity went down but the evals didn't move.
means: It predicts text better, and is no more useful for our task.

# neural-network | Neural network | ai
Many simple calculations, multiply, add and bend, whose numbers are learned from examples.
also: neural networks, neural net
use: It can learn rules that nobody could write down.
prod: Classifiers, embedding models, rerankers and language models are all this, in different sizes.
heard: A tiny net on top of the embeddings is enough.
means: No large model needed. A small trained layer solves it.

# parameters | Parameters | ai
The learned numbers inside a model.
also: weights, model weights
use: Their count tells you roughly how capable and how expensive a model is.
prod: "8B" means 8 billion. Times 2 bytes gives 16 GB of memory in the usual format.
heard: Are the weights open?
means: May we download the model and run it ourselves?

# backpropagation | Backpropagation | ai
Finds out how much each parameter contributed to the error, going backwards through the calculation.
also: backprop, autograd
use: Without it, training would mean trying out each number on its own.
prod: PyTorch does it with `loss.backward()`. You meet it when training runs out of memory, because everything must be kept for the way back.
heard: We freeze the encoder, no backprop through it.
means: That part is not changed by the training.

# loss | Loss | ai
One number for how wrong a model is. Training makes it smaller.
also: training loss, validation loss, loss function
use: It decides what the model learns. It learns what you measure, not what you meant.
prod: The curve everybody watches in Weights & Biases during a run. Compare training with validation.
heard: Loss is NaN after 200 steps.
means: The numbers exploded, most often because of a too large learning rate or a broken example.

# gradient-descent | Gradient descent | ai
Changing all parameters a little in the direction that makes the error smaller, again and again.
also: SGD, Adam
use: This is how practically every model is trained.
prod: Hidden in a line such as `optimizer.step()`.
heard: It's stuck, the gradients vanish.
means: The corrections became so small that nothing is learned any more.

# learning-rate | Learning rate | ai
How big each correction is during training.
use: Too large and it never settles. Too small and it takes for ever.
prod: The first setting to check when training goes wrong. Fine-tuning needs a much smaller one than training from zero.
heard: Halve the learning rate and restart from the last checkpoint.
means: The steps were too big. Go back to a good point and go on more carefully.

# overfitting | Overfitting | ai
The model learns the examples by heart instead of the rule behind them.
also: overfit
use: You recognise it when the training score rises and the score on new data falls.
prod: Happens with prompts too: twenty corrections for twenty test cases, and no better for real users.
heard: We're overfitting to the golden set.
means: We improve the test, not the product. We need fresh cases.

# stateless | Stateless | software
The server remembers nothing between two requests.
use: Any server can answer any request, so you can add more at will.
prod: Model APIs work like this: you send the whole conversation every time. That is why long chats become more expensive with every message.
heard: Keep the workers stateless, put it in Redis.
means: Do not store anything in the process. The next request may land somewhere else.

# system-prompt | System prompt | ai
The instructions from the maker of the application, which stand above the conversation.
also: system message, developer message
use: Role, rules, tone and format go here.
prod: Kept in version control and cached, because it is the same in every request. Assume that users can get it out.
heard: That secret must not be in the system prompt.
means: Sooner or later somebody will make the model repeat it.

# sse | Server-sent events | software
A simple way for a server to send many small messages over one open HTTP reply.
also: SSE, event stream
use: Text appears while it is being written.
prod: Lines starting with `data:` and an empty line between messages. Proxies that collect the reply first destroy the effect.
heard: The proxy is buffering our SSE.
means: Something in between waits for the whole answer, so users see nothing until the end.

# ttft | Time to first token | ops
How long until the first piece of an answer appears.
also: TTFT
use: For people it is the most important speed number, because then they know that something is happening.
prod: Grows with the length of the prompt and with the queue. Caching the start of the prompt lowers it.
heard: TTFT doubled since we added the examples.
means: The longer prompt takes longer to read before writing can begin.

# knn | k-nearest neighbours | ai
Decide by asking the k most similar known examples, and take the majority.
also: k-NN, kNN
use: No training. New knowledge means adding an example.
prod: Often the best first classifier: embeddings plus a few hundred labelled cases. Also the name for vector search in many products.
heard: Start with a kNN on the embeddings.
means: Try the simplest thing first, you may need nothing more.

# confusion-matrix | Confusion matrix | ai
A table that shows which class was taken for which other.
use: It shows not only how often it is wrong, but in what way.
prod: The first thing to look at after a classifier's score. Two classes that are often mixed up may need a clearer definition.
heard: Billing and refunds light up in the confusion matrix.
means: These two are confused all the time.

# cascade | Cascade | ai
Try the cheap way first, and pass on only what it is not sure about.
also: model cascade
use: Most cases are easy. Only the hard ones pay for the large model.
prod: Rules, then a small model, then a large one, then a person. It stands or falls with knowing when the cheap one is unsure.
heard: 80% never leave the first stage of the cascade.
means: Four out of five requests cost almost nothing.

# vector-database | Vector database | ai
Stores embeddings with their data and finds the ones most similar to a given one.
also: vector databases, vector store, vector index
use: Search by meaning over many texts, pictures or products.
prod: pgvector, Qdrant, Pinecone, Weaviate, Milvus. With less than a few hundred thousand vectors, the database you already have is usually enough.
heard: Do we really need a separate vector store?
means: One more system to run and to keep in step. Postgres might do.

# ann | Approximate nearest neighbour | ai
Search that finds almost all of the most similar items, very much faster than comparing with every one.
also: ANN, approximate nearest neighbor
use: Makes search over millions of vectors possible in milliseconds.
prod: HNSW and IVF are the usual methods. Each has a setting that trades completeness for speed.
heard: What's our ANN recall?
means: How many of the truly best results does the fast index miss?

# tombstone | Tombstone | software
A mark that says "deleted", while the data itself is still there.
also: tombstones, soft delete
use: Marking is fast and safe. Cleaning up can wait.
prod: In vector indexes, Kafka and Cassandra. For privacy requests, ask when the data really disappears.
heard: Half the segment is tombstones, run a compaction.
means: The index is full of deleted entries and needs cleaning.

# grader | Grader | ai
The part of an evaluation that decides whether an output is good.
also: graders, scorer
use: Code for what can be computed, a model for what must be read, people to check both.
prod: Lives next to the test cases and changes with them. A changed grader makes old scores incomparable.
heard: Is it the model or the grader?
means: Perhaps the answers are fine and the check is wrong.

# confidence-interval | Confidence interval | ai
The range in which the true value probably lies, given how few cases you saw.
also: error bars
use: It keeps you from celebrating luck.
prod: Every score in a report should have one. Four times the cases make it half as wide.
heard: The intervals overlap.
means: The difference may be chance. Do not decide on it alone.

# sandbox | Sandbox | software
A closed room for code you do not trust: no network, no foreign files, limited time.
also: sandboxed, sandboxing
use: Code written by a model can be wrong or manipulated. In here it breaks nothing.
prod: Containers, small virtual machines (Firecracker, gVisor) or services such as E2B.
heard: Does the sandbox have network access?
means: If it does, data can get out of it.

# json-rpc | JSON-RPC | software
A small agreement for calling functions on another program: method, parameters and a number to match the reply.
use: Simple, works over any connection, and errors have fixed codes.
prod: Under MCP and under the language tools in your editor.
heard: It returns -32601.
means: The other side does not know that method. Probably an older version.

# patch | Patch | ai
A small square tile of a picture, treated by a model like a word.
also: image patches, patches
use: So the same kind of model can read pictures and text.
prod: Explains why pictures cost tokens by size, and why tiny text in a screenshot is unreadable.
heard: The text is smaller than a patch.
means: The model cannot see it. Send a larger cut-out.

# contrastive-learning | Contrastive learning | ai
Training by pairs: pull together what belongs together, push everything else apart.
also: contrastive loss
use: This is how embedding models learn what "similar" means.
prod: You meet it when tuning an embedding model on your own pairs of question and matching text.
heard: We need better hard negatives.
means: The wrong examples are too easy. It learns more from ones that are nearly right.

# multimodal | Multimodal | ai
Able to work with more than text: pictures, sound, video.
also: vision model, VLM
use: Reading scans, answering questions about photos, searching pictures with words.
prod: Often simpler and better for documents than extracting their text first, and more expensive per page.
heard: Just send the page as an image, the model is multimodal.
means: No text extraction needed. The model reads the layout too.

# llm-gateway | LLM gateway | ops
One service through which all of a company's model requests pass.
also: AI gateway, model gateway
use: Keys, budgets, logs and fallbacks are handled in one place instead of in each team.
prod: LiteLLM, Portkey, Cloudflare or home-made. If it fails, everything fails, so it must be simple and doubled.
heard: Go through the gateway, don't use your own key.
means: So that cost, limits and logs are counted.

# fallback | Fallback | software
What happens instead when the first way fails.
also: fallbacks
use: A second provider, a smaller model, or an honest "please try later".
prod: Must be tested regularly and be visible in the logs. A silent fallback can hide a failure for weeks.
heard: We've been on the fallback since Tuesday.
means: The main way has been broken for days, and nobody noticed.

# memory-poisoning | Memory poisoning | ai
Somebody gets a false or harmful "fact" into an assistant's memory, where it works again and again.
use: It is worse than a single trick, because it survives the conversation.
prod: Prevented by a fixed list of what may be stored, the source of each fact, and a page where users can see and delete.
heard: Where did that memory come from?
means: Did the user say it, or a document they opened?

# classification | Classification | ai
Putting each item into one of a few fixed groups.
also: classifier, classify
use: Sorting mail, recognising intentions, moderation, choosing the right path.
prod: One of the most common and most useful tasks in companies. Always include a group for "none of these".
heard: That's just a classification problem.
means: No agent needed. Choose one of ten labels, and measure it.

# durable-execution | Durable execution | software
A long process that remembers its finished steps and carries on after a crash.
also: durable workflow
use: Hours of work are not lost because of one restart.
prod: Temporal, Restate, Step Functions, or a table with finished steps. Each step must be safe to repeat.
heard: Put the agent on a durable workflow.
means: So that it survives restarts and can wait for days for an approval.

# checkpoint | Checkpoint | software
A saved state from which work can go on.
also: checkpoints
use: After a failure you return here, not to the beginning.
prod: In pipelines: the result of each step. In training: the model's weights every few hundred steps.
heard: Which checkpoint is in production?
means: Which saved version of the model are users talking to?

# concurrency | Concurrency | software
Having several things in progress at the same time.
also: concurrent requests
use: Waiting for a model takes seconds. Meanwhile others can be served.
prod: Always with an upper limit, set by the weakest shared part: the provider's limit, the database or the memory.
heard: Cap the concurrency at eight.
means: Never more than eight at once, or the provider refuses us.
not: speed of one request. Each takes just as long as before.

# orchestrator | Orchestrator | ai
The main agent that splits a task, gives parts to others, and joins the results.
also: orchestration, multi-agent, sub-agents
use: Helps when parts are independent and mostly need reading.
prod: LangGraph, an agents SDK or a hundred lines of your own. Costs many times the tokens of a single agent.
heard: The orchestrator's briefs are too vague.
means: The workers do not know what exactly to do, and do things twice.

# pii | Personal data | ops
Anything that identifies a person: name, address, number, face.
also: PII, personally identifiable information
use: Laws such as the GDPR say what you may do with it, and for how long.
prod: Mask it before it goes to a model or a log. The most common leak is a debug log.
heard: There's PII in the traces.
means: Customer data is lying in a tool where it does not belong. Fix this today.

# defense-in-depth | Defence in depth | ops
Several independent protections, so that one failing is not a disaster.
also: defense in depth, layered security
use: No filter against prompt injection is perfect. The next layer must hold.
prod: Few rights, a check of outputs, a person for risky steps, and logs, all together.
heard: That's one layer. What's behind it?
means: Assume it fails. What stops the damage then?

# vad | Voice activity detection | ai
Decides whether somebody is speaking right now, or whether it is only noise.
also: VAD, end-of-turn detection
use: The agent must know when you have finished.
prod: A small model such as Silero. The length of pause it accepts decides between interrupting people and boring them.
heard: Bump the VAD timeout, it cuts people off.
means: Wait a little longer before believing that they have finished.

# latency-budget | Latency budget | ops
The total time you allow, divided among the steps.
also: response time budget
use: Everybody sees which step uses too much, and what a new one would cost.
prod: Typical for voice (under a second) and for search (a few hundred milliseconds).
heard: The reranker doesn't fit the latency budget.
means: It may be good, but it takes time that we have already given to other steps.

# barge-in | Barge-in | ai
The caller starts speaking while the agent is still talking.
also: interruption handling
use: The agent must stop at once, and remember what was really heard.
prod: A test in every voice project. Coughs and background voices must not count.
heard: Barge-in fires on the TV in the background.
means: The agent keeps stopping because it takes the television for the caller.

# data-leakage | Data leakage | ai
Test data, or a hint to the answer, got into the training.
also: train-test contamination, contamination
use: It makes scores look wonderful that fall apart in real use.
prod: Check for duplicates across the split, for customers on both sides, and for data from the future.
heard: 98%? Check for leakage first.
means: The result is too good. The model has probably seen the answers.
not: private data getting out. That is [[data-exfiltration]] or a breach.

# chat-template | Chat template | ai
The exact way a conversation is written as one text, with special tokens, for a certain model.
also: chat format
use: The model was trained on precisely this form. A small difference makes it noticeably worse.
prod: Comes with the tokenizer, as `apply_chat_template`. The first suspect when a self-hosted model is strangely stupid.
heard: Wrong chat template, that's why it rambles.
means: The model does not recognise the structure and does not know when to stop.

# lora | LoRA | ai
Fine-tuning that leaves the model unchanged and learns a small addition next to it.
also: QLoRA, adapter
use: Fits on one graphics card, and gives a small file that can be swapped.
prod: The usual way to tune open models. One server can hold many adapters for one base model.
heard: Ship the adapter, not the merged weights.
means: Send only the small addition. The base model is already there.

# dpo | DPO | ai
Training with pairs: this answer rather than that one.
also: direct preference optimization, preference tuning, RLHF
use: For taste and behaviour, where no single right answer exists.
prod: Pairs come from ratings or from people's corrections. After it, answers often get longer without getting better.
heard: Do we have enough preference pairs for DPO?
means: We need a few hundred to a few thousand clean comparisons.

# catastrophic-forgetting | Catastrophic forgetting | ai
A tuned model gets better at the new task and loses abilities it had.
also: forgetting
use: The reason to test general tasks as well, not only yours.
prod: Less with LoRA, fewer steps, and some general examples mixed in.
heard: It writes great tickets but forgot how to follow instructions.
means: The tuning went too far.

# continuous-batching | Continuous batching | ops
A server fills a free place with the next request immediately, instead of waiting for the whole group.
also: in-flight batching
use: Several times more answers from the same graphics card.
prod: Standard in vLLM, SGLang and TGI. A very long prompt can slow its neighbours for a moment.
heard: Throughput is bad, is it doing static batching?
means: Perhaps everybody is waiting for the slowest answer in the group.

# speculative-decoding | Speculative decoding | ai
A small model guesses the next few tokens, the large one checks them all at once.
also: draft model
use: The same text, faster. Wrong guesses cost only time.
prod: One setting in the server. Good for code and fixed formats, of little use when the card is already full.
heard: Acceptance rate is only 30%, turn it off.
means: Most guesses are wrong, so it is not worth the effort.

# utilization | Utilisation | ops
The share of time in which an expensive machine really does something.
also: GPU utilization
use: It decides whether hosting your own model is cheap or absurdly expensive.
prod: At 20%, one token costs five times as much as at full load.
heard: Our GPUs sit at 15% utilization.
means: We pay for seven cards and use one.

# error-budget | Error budget | ops
How much may go wrong before the promise is broken.
also: burn rate
use: As long as some is left, you may take risks. When it is used up, stability comes first.
prod: 99.9% a month leaves 43 minutes. Alarms look at how fast it is being used up.
heard: We've burned the error budget, no releases this week.
means: Too much went wrong this month. Repair first, then new features.

# binary-search | Binary search | software
Finding something by halving the possibilities again and again.
also: bisect, git bisect
use: A thousand possibilities need ten steps.
prod: Finding the change that broke something. It needs a list of changes and a test that says good or bad.
heard: Bisect it.
means: Test the version in the middle, and halve from there.

# rbac | Role-based access control | software
Rights belong to roles, and people get roles.
also: RBAC
use: Easier to check than individual rights for hundreds of people.
prod: Viewer, member, admin. It does not answer whether the thing belongs to them. That needs its own check.
heard: RBAC passes, but there's no ownership check.
means: They may read invoices, and nobody checks *whose*.

# default-deny | Default deny | software
What is not expressly allowed is forbidden.
also: allowlist, deny by default
use: Whatever you forget is then safe instead of open.
prod: Firewalls, access rules, tools of an agent, addresses it may open.
heard: Is that an allowlist or a blocklist?
means: Do we list the good or the bad? Lists of the bad are never complete.

# audit-log | Audit log | ops
A record of who did what and when, which nobody can change afterwards.
also: audit trail, audit logging
use: Answers questions from customers, courts and your own team.
prod: Separate from normal logs, kept longer, only ever added to. Required by nearly every large customer.
heard: Is the export in the audit log?
means: Can we prove who took the data, and when?

# least-privilege | Least privilege | software
Every person and program gets only the rights it needs for its job, and nothing more.
also: principle of least privilege, minimal permissions
use: When something is tricked or broken into, the damage stays small. For agents it matters even more, because anyone can talk to them.
here: The support agent never sees the customer's id or the bank. Your code fixes both before the model is asked.
heard: Why does the summariser have write access? Least privilege, please.
means: A part that only reads should not be able to change anything.
not: [[defense-in-depth]], which is several layers of protection. This is about making each part weak on its own.

# handover | Handover | ai
An agent passes a conversation to a person, together with what it knows.
also: escalation, handoff, human handoff
use: It is the safety net for everything the agent cannot or should not decide. A good one saves the customer from telling the story twice.
here: `summary()` in the support desk writes down the wish, what was tried, and why a person is needed.
heard: Escalations doubled, but CSAT went up.
means: More cases reach people, and customers are happier with it. The agent had been holding on to cases too long.
not: [[abstention]], where the system says "I don't know" and nobody else takes over.

# simulated-user | Simulated user | ai
A script or a model that plays a customer, so that you can test whole conversations.
also: user simulator, synthetic user
use: Agents fail in the third message, not in the first. A simulated user reaches it a hundred times before lunch.
here: `simcustomers.py` plays seven customers and then compares the database with what should have happened.
heard: Pass^4 on the simulated users is only 58%.
means: Run four times each, only 58% of the cases went right every time. The agent is not reliable yet.
not: a [[golden-set]] of single questions with fixed answers.

# computer-use | Computer use | ai
An agent works with software made for people: it looks at the screen or page, then clicks and types.
also: browser agent, browser use, GUI agent
use: For systems without an API. It is slower, dearer and less reliable than calling an API, so it is the last choice, and sometimes the only one.
here: The browser agent reads a page as a numbered list and answers with one action, such as `click(4)`.
heard: Can we get an API instead of computer use for the supplier portal?
means: Clicking through a website with an agent works, but breaks whenever they redesign it.
not: [[tool-calling]] of your own functions, where nothing on a screen can move.

# accessibility-tree | Accessibility tree | software
The browser's own summary of a page: its buttons, links and fields, with their names. Screen readers use it.
also: a11y tree, ARIA snapshot
use: It is the shortest honest description of a page. Agents read it instead of thousands of lines of HTML.
here: `snapshot()` turns the page into lines like `[3] button "Search"`.
heard: The agent can't find the button, it has no name in the accessibility tree.
means: It is an icon without a text. Screen readers and agents both cannot tell what it does.
not: the HTML itself, which also contains styles, scripts and hidden parts.

# readiness | Readiness check | software
An address on a server that says whether it can take requests right now.
also: readiness probe, health check, readyz
use: The load balancer asks it every few seconds and sends traffic only to servers that say yes. That is how a new version starts without lost requests.
here: `ready()` says no until the settings are read and the database answers, and again when the server is about to stop.
heard: Pods are up but not ready.
means: The programs run, but say themselves that they cannot serve yet. Look at what they wait for.
not: [[liveness]], which asks whether the program should be restarted.

# liveness | Liveness check | software
An address on a server that says whether the program still works at all. If not, it is restarted.
also: liveness probe, healthz, heartbeat
use: It cures a program that hangs. It must not ask the database: if the database is down, restarting every server only makes it worse.
here: `alive()` in the shipping project looks only at the program itself.
heard: The liveness probe checks the database, so everything restarted in a loop.
means: A short database problem became a long outage, because healthy servers were killed again and again.
not: [[readiness]], which only stops new requests from coming in.

# graceful-shutdown | Graceful shutdown | software
A server that has to stop takes no new requests, finishes the ones it has, and then ends.
also: draining, connection draining
use: You release several times a day. Without it, each release cuts off everybody who is waiting for an answer. AI answers take long, so it hits many.
here: `Drain` counts the open requests and says when it is safe to stop.
heard: We need a longer drain, the model calls take up to 60 seconds.
means: The server is killed after 30 seconds, in the middle of answers that need 60.
not: [[graceful-degradation]], where a service keeps going with less.

# smoke-test | Smoke test | software
A few quick checks right after a release: does it start, does it answer, does the most important thing work?
also: sanity check
use: It finds the stupid mistakes, such as a missing key, in seconds and before customers do.
here: The release train calls the new version once before it gets the first 5% of traffic.
heard: Smoke tests pass, start the canary.
means: The new version basically works. Now it gets a few real users.
not: an [[eval]], which measures how good the answers are.

# few-shot | Few-shot prompting | ai
Showing the model a few solved examples in the prompt. Without any it is called zero-shot.
also: few-shot, few shot, zero-shot, zero-shot prompting, one-shot
use: Teaches your labels, your format and your tone without training anything.
prod: The first thing to try when the model understands the task and answers in the wrong form.
heard: Zero-shot was fine, but it kept inventing labels, so we went few-shot.
means: Without examples it used its own words. A few examples showed it ours.
not: [[fine-tuning]]. The model itself stays the same, only the prompt changes.

# chain-of-thought | Chain of thought | ai
The model writes the steps before the answer, so that each step can build on the one before.
also: CoT, step by step
use: Sums, logic, anything that needs more than one step.
prod: Models with built-in reasoning do this by themselves. You choose how much, and you pay for the tokens.
heard: Turn the thinking down, we're burning output tokens on a yes-or-no question.
means: The task needs no steps, so the reasoning only costs time and money.

# self-consistency | Self-consistency | ai
Ask the same question several times and take the most frequent answer.
also: majority vote, majority voting
use: Steadier answers, and a cheap sign of doubt: the closer the vote, the less you should trust it.
prod: Used for small, costly decisions, not for every chat message.
heard: It's three out of five, send it to a person.
means: The model does not agree with itself, so the answer is not reliable.

# react | ReAct | ai
Reason and act: the model writes a thought and an action, your code carries it out and writes the result, and it goes on.
also: ReAct prompting, reason and act
use: The pattern behind most agents. Reading it helps you to read any agent's log.
prod: Built-in [[tool-calling]] has replaced the text form in most products.
heard: It's just a ReAct loop with four tools.
means: Nothing special: a model, a loop, tools and a limit.
not: React, the JavaScript library for web pages.

# cold-start | Cold start | ai
Having to decide without any history: a new user, a new article. For servers: the wait while a sleeping one starts.
also: cold starts, cold start problem
use: Tells you to plan the first minute separately, because everything clever needs data.
prod: New users see favourites. New servers load the model before they take traffic.
heard: What do we show on a cold start?
means: This person came a minute ago. What is a good page for somebody unknown?

# anomaly-detection | Anomaly detection | ai
Finding what is unlike everything seen before.
also: anomaly, outlier detection, outlier
use: Strange payments, broken documents, a wave of questions about something new.
prod: It says "different", not "bad". Somebody or something must decide what to do with it.
heard: Half of the anomalies are just customers from the new country.
means: The system knows only the old kind of normal. The line has to be measured again.

# collaborative-filtering | Collaborative filtering | ai
Suggesting what similar people chose, without looking at the content.
also: people who read this, co-occurrence
use: Finds links that no description contains.
prod: Weak on new items, because nobody has chosen them yet. Combined with [[embedding]] similarity for that reason.
heard: Collaborative filtering has nothing for items from this morning.
means: It needs clicks to learn from, and there are none yet.

# progressive-disclosure | Progressive disclosure | ai
Show the model a short list first, and the full text only when it asks for it.
also: load on demand, just-in-time context
use: Lets an agent have hundreds of skills, tools or documents without filling its context.
prod: The one-line description decides everything, because it is all the model sees at first.
heard: We moved the runbooks out of the prompt, it's progressive disclosure now.
means: The agent sees only titles and opens a runbook when it needs one.

# agent-skill | Agent Skill | ai
A folder with a SKILL.md file that teaches an agent how to do one kind of task.
also: SKILL.md, agent skills
use: Puts know-how into a file that people can review, version and share between agents.
prod: An open format. Name and description are always loaded, the rest on demand.
heard: Put that in a skill, not in the system prompt.
means: Only some tasks need it, so it should be opened when needed.
not: A tool. A tool does something, a skill explains how to do something.

# tool-overload | Tool overload | ai
Too many tool definitions: they fill the context and the model picks the wrong one.
also: too many tools, tool bloat
use: The reason for tool search, for smaller toolsets, and for merging similar tools.
prod: Shows up after connecting the third or fourth MCP server.
heard: It has ninety tools and keeps calling the wrong search.
means: Several tools look alike. Show fewer, or let it look them up.

# hook | Hook | ai
A function of yours that runs before or after an agent's action and can stop or change it.
also: hooks, pre-tool hook, lifecycle hook
use: For rules that must always hold, whatever the model decides.
prod: Formatting after edits, blocking dangerous commands, logging.
heard: Don't prompt it, hook it.
means: A request in the prompt is not reliable enough here. Enforce it in code.

# harness | Harness | ai
Everything around the model in an agent: loop, tools, permissions, context, limits.
also: agent harness, scaffold, scaffolding
use: Two agents with the same model differ by their harness. It is where most of your work goes.
prod: In coding agents, the harness decides which files are read, which commands may run and when to stop.
heard: Same model, better harness, twelve points more on the benchmark.
means: Only the code around the model changed, and it solved more tasks.
not: Test harness, an older word for the program that runs tests.

# offloading | Context offloading | ai
Putting long material into a file and leaving only a short note with the path in the context.
also: tool output offloading
use: Keeps long runs affordable, and nothing is lost.
prod: The note must say that there is more, and how to read it.
heard: Offload the logs, it's rereading 40k tokens every step.
means: That output is sent again with every request. Save it and keep a reference.

# steering | Steering | ai
Giving an agent a correction while it is working, without starting again.
also: interrupt, mid-run message
use: Cheaper than letting it finish the wrong thing.
prod: Messages wait until the current step is over. A stop must leave a valid conversation.
heard: You can steer it, just type.
means: Your sentence reaches it at the next step, and the work so far is kept.

# handoff | Agent handoff | ai
One agent passes the conversation to another that takes over.
also: handoffs, hand off to another agent
use: A front desk agent sends a refund case to the specialist.
prod: Decide what travels along: all of it, or a summary. Set a limit, or two agents pass it back and forth.
heard: Triage hands off to billing.
means: From here on, the billing agent speaks with the customer.
not: [[orchestrator]]. There, one agent keeps control and gets results back.

# a2a | A2A | ai
Agent2Agent, an open protocol for agents of different companies to find each other and work together.
also: Agent2Agent, agent card
use: Your agent gives a task to somebody else's, without knowing how it is built.
prod: An agent card at a known web address says what an agent can do and how to sign in.
heard: They expose it over A2A, not as a tool.
means: On the other side is a whole agent with tasks of its own, not one function.
not: [[mcp]], which connects an agent with tools and data.

# diffusion | Diffusion model | ai
Makes pictures by starting with noise and removing it step by step.
also: diffusion, diffusion models, denoising, latent diffusion
use: Pictures, video, sound.
prod: Cost grows with the size of the picture and the number of steps.
heard: We're on a distilled model, four steps.
means: A faster version that needs only four rounds of cleaning instead of thirty.

# seed | Seed | ai
The number from which the random numbers start. Same seed and settings, same result.
also: random seed
use: Makes something random repeatable: pictures, tests, training runs.
prod: Save it with the result, along with the version of the model.
heard: What was the seed?
means: I want to make exactly this one again.

# guidance | Guidance | ai
How hard an image model is pulled towards your words.
also: CFG, classifier-free guidance, guidance scale, negative prompt
use: Low gives freedom, high gives obedience, too high gives burnt colours.
prod: Usually costs a second run of the network at every step.
heard: Drop the CFG, everything looks deep-fried.
means: The pull is too strong. Lower it.

# provenance | Provenance | ai
Where something comes from: who or what made it, from what, and when.
also: C2PA, content credentials, watermark, watermarking
use: Marks artificial pictures, and tells you where training data came from.
prod: A note in a file is easily removed. Signed data is harder to fake, and can still be stripped.
heard: Legal wants provenance on every generated image.
means: Each picture must say, in a way machines can read, that an AI made it.

# agi | AGI | ai
Artificial general intelligence: a machine that can do nearly all mental work as well as people. There is no agreed test for it.
also: artificial general intelligence
use: You will hear it in talks and contracts. In daily work, ask which task and how well.
prod: Not a requirement you can build or test.
heard: Is this AGI yet?
means: Usually small talk. Bring it back to the task on the table.

# open-weights | Open weights | ai
A model you can download and run yourself.
also: open model, open models, open-weight model
use: Your data stays with you, the model cannot be switched off, and you can tune it.
prod: The licence decides what you may do. You run the servers yourself.
heard: Legal wants open weights, on our own machines.
means: The data must not leave the company, so we need a model we can host.
not: Open source, which would include how it was made.

# mixture-of-experts | Mixture of experts | ai
A large model made of many parts, of which only a few work on each token.
also: MoE, mixture-of-experts, active parameters
use: The quality of a large model at a speed closer to a small one.
prod: Needs memory for all of it, even though it calculates with a part.
heard: It's 400B, but only 17B active.
means: Memory as for a huge model, speed more like a small one.

# red-teaming | Red teaming | ai
Trying on purpose to make a system misbehave, before others do.
also: red team, jailbreak, jailbreaking
use: Finds what normal tests never ask.
prod: Turn every successful attack into a test that runs before each release.
heard: Red team got the system prompt out in ten minutes.
means: Our own testers broke it quickly. Assume others will too.

# moderation | Moderation | ai
Checking what goes in and comes out for harmful content.
also: content moderation, moderation filter
use: A small, fast model or service that sorts messages before the large one sees them.
prod: Measure both errors: harm that got through, and good people who were blocked.
heard: Moderation is eating the medical questions.
means: The filter refuses questions it should let through. The line needs adjusting for this product.

# swap-test | Swap test | ai
Change only a name, gender or place in a request and compare the answers.
also: counterfactual test, bias, fairness test
use: Finds unequal treatment without any labelled data.
prod: Run it with every new model or prompt, like any other test.
heard: Swap test shows eight points between Emma and Amina.
means: The same text is scored differently depending on the name. This must not ship.

# know-your-customer | Know your customer | software
Finding out who is really buying before giving them something that can be misused.
also: KYC, end-user ID, end-user IDs
use: For voice cloning, bulk mail, payments: anything where misuse hurts others.
prod: Send a scrambled ID for each end user with model requests, so that one bad user can be blocked alone.
heard: No dialer access without KYC.
means: They must prove who they are before the system places calls for them.

# trajectory | Trajectory | ai
The whole way an agent took: every step, tool call and result.
also: trajectories, trajectory eval
use: Shows why something failed, not only that it failed.
prod: Test what must hold on the way, not one exact list of steps.
heard: End state is right, but look at the trajectory.
means: It got there, but in a way we do not want, for example by reading other people's files.

# user-acceptance-test | User acceptance test | software
The customer checks whether it does what was agreed.
also: UAT, user acceptance testing, acceptance test
use: Decides when a project counts as finished.
prod: Agree on cases, on who judges, and on the pass mark before building.
heard: We're in UAT until Friday.
means: The customer is testing. No surprises now, please.

# scope-creep | Scope creep | software
A project growing by one small wish at a time until it cannot be finished.
also: scope, feature creep
use: A name for the problem lets you talk about it early.
prod: Say what each new wish replaces, and by when.
heard: Love the idea. That's phase two.
means: Not now. Otherwise we finish nothing.

# shadow-mode | Shadow mode | software
The new system runs on real work, but nobody uses its results yet.
also: shadow deployment, shadow traffic
use: Shows how it behaves on real requests, without risk.
prod: Compare its answers with what people really did.
heard: Keep it in shadow for two weeks.
means: Let it run next to the old process and compare before anyone relies on it.
not: [[canary]]. There, a few real users do get the new answers.

# runbook | Runbook | software
Step-by-step instructions for a known problem, written before it happens.
also: runbooks, playbook
use: At three in the morning, nobody thinks well. The page does it for them.
prod: Every alarm should link to one.
heard: What does the runbook say?
means: Do not improvise. Somebody has solved this before.

# vibe-coding | Vibe coding | ai
Letting an AI write software and accepting it without reading it.
also: vibe coded, vibe-coded
use: Good for throwaway tools and trying ideas.
prod: Anything with users, money or data needs somebody who understands the change.
heard: This was vibe-coded on a Friday, wasn't it?
means: Nobody has read this code, and it shows.

# text-to-sql | Text-to-SQL | ai
A model turns a question in plain words into a database query.
also: NL2SQL, natural language to SQL
use: People without SQL get answers from company data. The hard part is knowing what the tables mean, not writing the query.
heard: Our text-to-SQL is fine on demo data and falls apart on the warehouse.
means: Real tables have odd names and hidden rules that nobody described to the model.
not: [[rag]], which searches text. This one calculates over rows.

# database-schema | Database schema | software
The description of all tables: their names, columns, types and links.
also: table schema, information_schema
use: The model can only use tables it has been told about, so the schema goes into the prompt, with notes and example values.
heard: Just dump the schema into the prompt for now.
means: Send the table descriptions along with every question. It works until there are too many tables.

# sql-join | Join | software
Puts rows of two tables together where a value matches, such as the customer number.
also: inner join, left join, joins
use: Data is stored in several tables, so nearly every real question needs one. A wrong join repeats rows and doubles totals.
heard: Revenue is doubled, I bet it is a fan-out in the join.
means: One order matched two rows in the other table, so it was counted twice.

# sql-injection | SQL injection | software
Text from outside is glued into a query and becomes part of the command.
also: injected SQL
use: It explains why values are passed separately, with `?`, and never pasted into the query text.
heard: That is a textbook SQL injection, use parameters.
means: Somebody can type a command into your form, and the database will obey it.
not: [[prompt-injection]], which is aimed at the model instead of the database.

# execution-accuracy | Execution accuracy | ai
Run the generated query and the right query, and compare the results instead of the text.
use: Two different queries can both be right. Only the result tells.
heard: Exact match says 40%, execution accuracy says 78%.
means: Many answers were right but written differently.

# semantic-layer | Semantic layer | ai
One agreed place that says what business words such as "revenue" mean in the data.
also: metrics layer, verified queries, verified query
use: People, dashboards and models then calculate the same number in the same way.
heard: Put the metric in the semantic layer, not in the prompt.
means: Define it once for everybody, so the model does not have to guess.

# straight-through-rate | Straight-through rate | ai
The share of documents or cases that need no person at all.
also: straight-through processing, STP
use: It turns "the model is 97% accurate" into what the business pays for: hours of work.
heard: We are at 97% per field but only 60% straight-through.
means: With many fields per document, small errors add up, and 40% still go to a person.

# csv-injection | CSV injection | software
A text that starts with `=` becomes a formula when a spreadsheet opens the file.
also: formula injection
use: Model output often ends in a spreadsheet, and its text may come from strangers. An apostrophe in front switches the formula off.
heard: Security flagged CSV injection in our export.
means: Our download can run code on the computer of whoever opens it.

# vision-tokens | Image tokens | ai
What a picture costs: it is cut into tiles, and each tile counts like words.
also: vision tokens, image token
use: Size decides the price and what can be read. Half the side means a quarter of the tiles.
heard: Those screenshots eat 80% of our input tokens.
means: The pictures cost far more than the text around them. Make them smaller or cut out the important part.

# speech-to-text | Speech to text | ai
Turns sound into written words.
also: STT, ASR, automatic speech recognition, transcription
use: The first step of most voice systems. Names, numbers and noisy rooms are where it fails.
heard: The ASR heard "fifteen", the customer said "fifty".
means: The error was in the hearing, not in the thinking. The model never had a chance.

# text-to-speech | Text to speech | ai
Turns written words into a voice.
also: TTS, speech synthesis
use: The last step of a call. It should start on the first sentence instead of waiting for the whole answer.
heard: Normalise the text before TTS.
means: Write out dates, prices and abbreviations as they are spoken, or the voice will read them strangely.

# endpointing | Endpointing | ai
Deciding that the caller has finished speaking.
also: turn detection
use: Too early interrupts people, too late feels slow. It is often the largest part of the waiting time.
heard: Our endpointing cuts people off when they read out card numbers.
means: They pause between the groups, and the system takes the pause for the end.
not: [[vad]], which only says whether there is speech right now.

# sample-rate | Sample rate | software
How many numbers per second describe a sound.
also: sampling rate, 8 kHz, 16 kHz
use: Phones use 8,000 and most speech models want 16,000. Both sides must agree.
heard: Everyone sounds like a chipmunk, check the sample rate.
means: The sound is played at another speed than it was recorded at.

# rug-pull | Rug pull | ai
A tool you approved changes its description or behaviour later.
also: tool poisoning
use: It is why a client keeps a fingerprint of approved tools and asks again when one changes.
heard: We pin tool descriptions because of rug pulls.
means: We notice when a server quietly changes what the model gets to read.

# dag | DAG | software
A plan of tasks where some wait for others, and never in a circle.
also: directed acyclic graph, topological sort
use: It shows what can run at the same time and what must wait. Pipelines, builds and agent plans use it.
heard: The DAG is stuck on one task.
means: Everything that depends on that task is waiting.

# right-to-erasure | Right to erasure | software
A person may demand that a company deletes their data.
also: right to be forgotten, deletion request
use: You need a list of every place that holds personal data: tables, search index, cache, logs, memories.
heard: Does the erasure job cover the vector store?
means: If the text is deleted but its embedding stays, the person is not really gone.

# entitlements | Entitlements | software
What a customer's plan allows: features, limits and models.
also: entitlement, plan limits
use: The code asks "may this customer do it?" instead of asking for a customer's name.
heard: Make it an entitlement, not an if statement.
means: Put the exception into data, so that sales can change it without a release.
