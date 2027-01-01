---
title: Tool use
part: Agents
minutes: 15
summary: How a model that only writes text gets to act, and how to design tools it uses well.
book: 6:275-281
terms: tools function calling agent actions tool selection
---
Everything so far ended in text. A model can explain how to get a refund, but it cannot *give* one. To act, it needs **tools**: functions in your program that it may ask for. The word "ask" is the most important one in this chapter. The model never does anything itself. It writes down what it would like to happen, and your code decides.

After this chapter you can:

- follow a tool call through all four of its messages
- write a tool that a model uses correctly
- keep mistakes and attackers from doing damage
- test tools, and keep a long list of them under control

You need to know what a message list is, from [calling a model](#/c/model-apis), and what a schema is, from [structured output](#/c/structured-output).

## The model asks, your code acts

At its core, a language model can only read text and write text. It cannot query your database, call Stripe, or send an email on its own. Tool calling works by giving the model a structured menu of functions alongside the conversation. When the model encounters a question it cannot answer from context alone, it pauses its reply and emits a structured request: call *this* tool with *these* arguments.

From there, **your code** takes over. Your application inspects the request, checks whether the user is allowed to perform it, executes the real function, and feeds the result back into the conversation so the model can write its final answer. The model never touches your systems directly, and that narrow boundary between asking and acting is where all of your control, validation, and safety live. Follow one request through the lab below, and watch who does what. After that comes a tool definition, which is all that the model ever sees of your function: a name, a description, and the form it has to fill in.

```lab agent
```

```python A tool definition
tools = [{
    "name": "get_order",
    "description": (
        "Look up one order by its ID. Returns status, items, total and whether it can be refunded. "
        "Use this before promising anything about an order. "
        "If the customer has no order ID, use search_orders instead."
    ),
    "input_schema": {
        "type": "object",
        "properties": {"order_id": {"type": "string", "description": "Digits only, for example 1182"}},
        "required": ["order_id"],
        "additionalProperties": False,
    },
}]
```

## The whole exchange, message by message

High-level SDK helpers often hide the conversation loop, which feels convenient until an API starts rejecting your requests with cryptic schema errors. Looking at the raw four-message turn makes the protocol click immediately:

```text One tool call, four messages
you   → "Where is order 1182?" + the tool definitions
model → tool call  id=t1  get_order {"order_id": "1182"}      stop reason: tool_use
you   → tool result for t1: {"status": "shipped", "eta": "Friday"}
model → "It has shipped and should arrive on Friday."          stop reason: end_turn
```

Most tool-integration bugs in production come from breaking one of four protocol rules:

- **Every tool call needs a matching result with the exact same ID**, even if the call failed, timed out, or was blocked by your policy. Drop a single result and the provider will reject the very next request as malformed history.
- **Expect parallel calls.** A model will often ask for three lookups in a single turn. Run independent reads concurrently so the user waits for the slowest one rather than the sum of all three, and send *all* of their results back together in one message.
- **Preserve the model's own turn verbatim.** Send the assistant's tool-call message back unchanged (including any reasoning or thinking blocks the provider returned) before appending your tool results.
- **Mark errors cleanly and write them for the model.** A 40-line Python stack trace wastes tokens and encourages the model to apologise and give up. Flag the result as an error and return a plain sentence such as `"Order not found. Ask the customer for the 4-digit order number."`

## Write tools for a reader, not a compiler

In this exchange, the model chose the right tool because of one thing: the description it had read.

Most engineers instinctively design tools the way they design internal REST APIs: small, normalised endpoints with terse names and loose JSON payloads. That works well for deterministic code, which reads documentation once at build time. A language model, however, has to pick the right tool on the fly by reading short English descriptions inside a crowded context window. Design your tools for a smart new colleague who has never seen your codebase:

- **Describe when to use it, and when not to.** Clear boundaries between similar tools are the single highest-leverage piece of text you will write. Point directly to the alternative tool whenever confusion is likely.
- **Prefer fewer, coarser tools.** One `schedule_meeting` tool beats forcing the model to chain `list_users`, `list_rooms`, `check_calendar`, and `create_event` across four separate round trips, each adding latency, tokens, and another chance to drop an argument.
- **Return only what the model needs.** Twenty clean fields beat a raw 40 KB API payload stuffed with internal metadata. Always paginate long lists and tell the model how many items remain.
- **Make bad calls hard to construct.** Use enums for fixed choices, require canonical IDs rather than fuzzy display names, and expose a `dry_run` flag for anything consequential.
- **Write errors that explain the next step.** A bare `"Not found"` leaves the model guessing. `"No order 118. Order IDs have four digits. Ask the customer to double-check"` turns a dead end into a clean recovery.

## Rewriting a bad tool

The fastest way to see how much description design matters is to compare a thin wrapper around an internal endpoint with a tool written specifically for a model.

Before:

```text
name: query     description: "Query the system"     input: {"q": string, "opts": object}
```

After:

```text
name: search_orders
description: Find a customer's orders by date, product or status. Use when the customer has no
  order number. Returns at most 10, newest first, with order_id, date, items and status.
  For full details of one order, call get_order.
input: {"status": one of open | shipped | returned, "since": "YYYY-MM-DD", "product": string}
```

The rewritten version tells the model *when* to reach for this tool, *what* shape of data comes back, *how much* it returns, and *which tool* to call next once it has an ID. The enum on `status` and the date format hint eliminate whole classes of malformed calls before they ever reach your code. A reliable rule of thumb: if a new teammate could not pick the right tool and fill in its fields from the descriptions alone, the model cannot either.

## Validate, then dispatch

A good description prevents many wrong calls. It does not prevent all of them.

Even with strict JSON schemas, tool arguments are produced by a probabilistic model reading untrusted text. Models still invent tool names, drop required fields, pass extra whitespace, or get nudged into strange arguments by prompt injection hidden inside an email or web page. Treat every tool call the same way you treat a request arriving from the public internet.

Just as importantly, your dispatcher should never let an unexpected exception crash the whole agent loop. If a lookup fails or an argument is missing, catch it and hand back a structured error message. In production, the difference between a brittle agent and a dependable one is often whether errors kill the turn or flow back to the model so it can self-correct.

```exercise A safe dispatcher
Complete `dispatch(call, tools)`. Never raise. Return `{"ok": True, "result": ...}` or `{"ok": False, "error": "..."}`. Handle an unknown tool (name the valid ones in the error), missing required arguments, and exceptions inside the tool.
=== starter
def get_order(order_id):
    if order_id != "1182":
        raise LookupError(f"No order {order_id}")
    return {"status": "delivered"}

TOOLS = {"get_order": {"fn": get_order, "required": ["order_id"]}}

def dispatch(call, tools):
    return tools[call["name"]]["fn"](**call["args"])

print(dispatch({"name": "get_order", "args": {"order_id": "1182"}}, TOOLS))
=== check
Works :: dispatch({"name": "get_order", "args": {"order_id": "1182"}}, TOOLS) == {"ok": True, "result": {"status": "delivered"}}
Unknown tool lists the options :: "get_order" in dispatch({"name": "fetch", "args": {}}, TOOLS)["error"]
Names the missing argument :: "order_id" in dispatch({"name": "get_order", "args": {}}, TOOLS)["error"]
Tool errors become text :: dispatch({"name": "get_order", "args": {"order_id": "9"}}, TOOLS) == {"ok": False, "error": "No order 9"}
=== hint
Check the name first, then `[r for r in required if r not in args]`, then wrap the call in `try`.
=== solution
def get_order(order_id):
    if order_id != "1182":
        raise LookupError(f"No order {order_id}")
    return {"status": "delivered"}

TOOLS = {"get_order": {"fn": get_order, "required": ["order_id"]}}

def dispatch(call, tools):
    tool = tools.get(call["name"])
    if not tool:
        return {"ok": False, "error": f"No tool named {call['name']}. Available: {', '.join(tools)}"}
    missing = [r for r in tool["required"] if r not in call["args"]]
    if missing:
        return {"ok": False, "error": f"Missing arguments: {', '.join(missing)}"}
    try:
        return {"ok": True, "result": tool["fn"](**call["args"])}
    except Exception as e:
        return {"ok": False, "error": str(e)}

print(dispatch({"name": "get_order", "args": {"order_id": "1182"}}, TOOLS))
```

## Shape the result

The call was valid and the function ran. Now something has to go back.

Good inputs are only half the story; what a tool sends *back* can make or break a multi-step run. Raw responses from billing, CRM, or ERP APIs are packed with internal UUIDs, hypermedia links, empty metadata maps, and Unix timestamps that the model never needed. Every extra kilobyte bloats the context window, slows prefill on every subsequent turn, and makes the model more likely to lose track of the actual question. Compare the raw API response with a trimmed view of the exact same facts:

```python run The same facts in a fraction of the space
import json
raw = [{"id": f"0f8e-{i:04d}-aa", "object": "order", "created": 1764000000 + i * 86400, "livemode": True, "metadata": {},
        "links": {"self": f"/v2/orders/0f8e-{i:04d}-aa"}, "status": "shipped" if i % 3 else "open",
        "lines": [{"sku": f"SKU-{i}", "name": "Kettle", "qty": 1, "tax_code": "T1", "warehouse": "W7"}]} for i in range(60)]

def for_the_model(rows, limit=8):
    lines = [f"{i + 1}. {r['status']}, {r['lines'][0]['name']} x{r['lines'][0]['qty']} (ref {i + 1})" for i, r in enumerate(rows[:limit])]
    if len(rows) > limit:
        lines.append(f"{len(rows) - limit} more. Narrow the search by status or date.")
    return "\n".join(lines)

print("raw:", len(json.dumps(raw)), "characters   shaped:", len(for_the_model(raw)))
print(for_the_model(raw))
```

Notice the tiny trick at the end of each line: `ref 1`, `ref 2`, and so on. Your application holds the short lookup table mapping `ref 3` back to `0f8e-0002-aa` on the server side. The model cannot misspell, transpose, or hallucinate a 36-character UUID it never had to copy in the first place.

The program shows how much: 15,650 characters against 276, for the same facts.

## Reading and writing are different

Once your dispatcher is safe, the next question is policy: which tools may run automatically, and which ones need friction? Treating a harmless lookup with the same ceremony as a refund makes an assistant painfully slow, while running destructive writes silently is how support incidents become postmortems. Group every tool by its blast radius:

| Kind | Example | Control |
|---|---|---|
| Read | Look up an order | Run freely, as the user, within limits |
| Reversible write | Add a label, create a draft | Run and log, offer undo |
| Irreversible | Refund, send, delete | Ask a person, and make it safe to repeat |

Authorisation always belongs inside your tool code, derived from the signed-in user's session rather than from the model's arguments. If `get_order` accepts a `customer_id` chosen by the model, a clever prompt (or a malicious string buried in a document the model just read) can supply somebody else's ID and walk straight past your checks. Bind the caller's identity in your own server layer where the model cannot rewrite it.

```note pitfall Model-supplied IDs and missing idempotency keys cause breaches and double charges
Two classic tool bugs turn an assistant into an incident. First, exposing `customer_id` as a model argument lets an indirect prompt injection inside a support email invoke `get_invoices(customer_id="other_tenant")` and leak another company's billing data. Second, omitting deterministic idempotency keys on write tools means a 30-second payment timeout followed by an agent retry silently charges the card twice. Bind caller identity from server auth state, and derive write idempotency keys from `(run_id, step_id)`.
```

```note contexttrace Schemas, read-only guards, and permission wrappers
In **Coding agent**, tool safety lives in ordinary Python rather than prompt wishes. `schema.py` (`describe`) inspects type annotations and requires a docstring before exporting JSON Schema, `tools.py` (`safe_path`, `make_tools`) blocks path traversal outside the workspace and requires unique matches on edits, and `permissions.py` (`guard`) wraps `risky` tools behind an `approve` gate that returns a clear refusal message if declined. In **SQL analyst**, `readonly.py` (`run_query`) enforces `pragma query_only = on` inside SQLite and caps returned rows at `limit` instead of regex-filtering SQL.
```

## Making writes safe

Read tools mostly risk leaking data or wasting tokens. Write tools can charge cards twice, delete records, or send embarrassing emails to the wrong customer. In production, failures rarely look like clean errors: a network timeout hits right after the payment provider commits, or an agent retries a step because an earlier error message was ambiguous. Build your write path around the concrete ways things go wrong:

| Danger | Protection |
|---|---|
| Runs twice after a time-out | An idempotency key made from the *run and step*, not a random one per try |
| Wrong amount | Limits in code, checked at the moment of running |
| Wrong person | Identity from the session |
| Right action, wrong time | Check the state again just before writing |
| Nobody knows what happened | Audit record: who, what, why, from which conversation |
| Cannot be undone | Prefer a reversible form: a draft, a hold, a soft delete |

A **dry run** mode that returns `"This would refund $45.00 to card ending 1881"` is cheap to build and pays for itself the first week in production. It gives the model a chance to spot an obvious mismatch before anything moves, and it gives a human approver something concrete to read instead of a cryptic blob of JSON.

## Many tools

One good tool is a matter of an afternoon. The trouble begins when there are fifty.

Early prototypes usually start with four or five tools and feel effortless. Six months later, three teams have connected their APIs, the list has grown to fifty tools, and accuracy suddenly drops off a cliff. Every extra definition burns input tokens on every single turn, and overlapping tools cause the model to hesitate or pick the wrong near-twin.

Fix tool sprawl in order of simplicity. First, prune tools nobody calls and merge overlapping ones into a single well-parameterised tool. Second, scope the toolset by workflow or user role so a billing agent never sees shipping-warehouse tools. Third, if you genuinely need dozens of capabilities, expose a lightweight search tool that lets the model discover and load tool definitions on demand. For complex workflows that combine many reads and transformations, another strong pattern is a single code-execution tool wired to a small typed library: the model writes one short script that chains ten calls together, and only the final summary enters the context. That pattern is remarkably effective, provided it runs inside a real sandbox.

```note production Static tool schemas vs tool discovery and sandboxed code execution
When an agent needs fewer than ~15 tools, passing static JSON schemas directly in the prompt gives the lowest latency and cleanest prefix-cache hits. Past 25–40 tools, bloated definitions degrade selection accuracy and burn thousands of tokens per turn: switch to role-scoped toolsets or on-demand tool search. For analytical or multi-API tasks that chain many reads and filters, a single code-execution tool inside an isolated sandbox (E2B, Modal, or locked-down Docker microVMs) calling a small typed SDK cuts round trips dramatically.
```

## Testing tools

Last, how do you know that it all works?

Tool descriptions behave like shared global state: improving the wording on one tool can silently steal traffic from another. Treat your tool layer like a critical interface and test it at four distinct levels:

1. **Unit tests** for every tool function on its own, with no model involved, verifying validation, permissions, pagination, and edge cases.
2. **Selection tests:** a suite of 50 realistic user requests paired with the expected tool, including cases where the right answer is *no tool at all*. Run this after every edit to any description, because descriptions compete with one another.
3. **Argument tests:** verify tricky extractions such as turning `"last Tuesday"` into the right ISO date (which also reminds you to inject today's date and timezone into the prompt).
4. **Error-recovery tests:** deliberately fail the tool with timeouts, missing records, and permission denials, then check whether the model recovers gracefully, tells the truth, or hallucinates success.

## What to remember

- The model asks, your code acts. All control lies between the two.
- Describe when to use a tool, and when not. The description is all the model sees.
- Never let an error end the program. Give it back as a sentence that says what to do next.
- Who the user is comes from the login, never from the model.
- Reading may run freely. For what cannot be undone, ask a person, and make it safe to repeat.

One call is a tool. What happens when the model may ask again and again, until the job is done? That is [the next chapter](#/c/agent-loop). To write your own tools, build [the coding agent](#/b/coding-agent).

```quiz
Q: The model keeps choosing `search_orders` when it already has an ID. What do you change first?
+ The two tool descriptions
- The model
- The temperature
> Descriptions are how the model chooses. State when each applies and point to the other one.

Q: Who should decide which customer's data a tool may read?
- The model, from the conversation
+ Your code, from the authenticated session
- The system prompt
> Anything the model supplies can be influenced by text it has read. Identity must come from your auth layer.

Q: The model asks for three tools at once and one fails. What do you send back?
- Only the two that worked
+ Three results, one marked as an error with advice
- Nothing, and start again
> Each call id needs an answer. A clear error lets the model try something else.

Q: Where should an idempotency key for a refund come from?
- A new random value for every attempt
+ The run and step that asked for it
- The current time
> Retries must carry the same key, or the receiver cannot recognise them as repeats.
```
