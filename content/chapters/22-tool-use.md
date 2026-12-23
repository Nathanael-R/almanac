---
title: Tool use
part: Agents
minutes: 16
summary: How a model that only writes text gets to act, and how to design tools it uses well.
book: 6:275-281
terms: tools function calling agent actions tool selection
---
## The model asks, your code acts

You describe some functions. When one would help, the model stops and returns a structured request: this tool, these arguments. **Your code** decides whether to run it, runs it, and sends back the result. The model never touches your systems directly, and that gap is where all your control lives.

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

## Write tools for a reader, not a compiler

- **Describe when to use it**, and when to use something else. This is the most valuable text you will write.
- **Fewer, larger tools.** `schedule_meeting` beats `list_users`, `list_rooms`, `check_calendar` and `create_event` chained together.
- **Return what is needed.** Twenty useful fields, not a 40 KB API response. Page long lists.
- **Make mistakes hard.** Use enums, require IDs rather than names, and offer a `dry_run`.
- **Write errors that say what to do next**: "No order 118. IDs have four digits. Ask the customer to check."

## Validate, then dispatch

Arguments come from a model reading untrusted text. Treat them like input from the internet.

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

## Reading and writing are different

| Kind | Example | Control |
|---|---|---|
| Read | Look up an order | Run freely, as the user, within limits |
| Reversible write | Add a label, create a draft | Run and log, offer undo |
| Irreversible | Refund, send, delete | Ask a person, and make it safe to repeat |

Authorisation belongs in the tool, using the signed-in user's identity. If the model supplies `customer_id`, an attacker can supply someone else's.

## The whole exchange, message by message

```text One tool call, four messages
you   → "Where is order 1182?" + the tool definitions
model → tool call  id=t1  get_order {"order_id": "1182"}      stop reason: tool_use
you   → tool result for t1: {"status": "shipped", "eta": "Friday"}
model → "It has shipped and should arrive on Friday."          stop reason: end_turn
```

Rules that cause most integration bugs:

- **Every call needs a result with the same id**, even if it failed or you refused to run it. Leave one out and the next request is rejected.
- The model may ask for **several calls at once**. Run independent reads in parallel, and return *all* results in one message.
- Send its own message back unchanged, including thinking blocks, before your results.
- Mark errors as errors. A stack trace is a poor result. "Order not found. Ask for the 4-digit number" is a good one.

## Rewriting a bad tool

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

The new one says when to use it, what comes back, what its limits are and where to go next. If a new colleague could not choose the right tool from the descriptions alone, the model cannot either.

## Shape the result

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

Your code keeps the table from `ref 3` to the real id. The model cannot misspell an id it never saw.

## Making writes safe

| Danger | Protection |
|---|---|
| Runs twice after a time-out | An idempotency key made from the *run and step*, not a random one per try |
| Wrong amount | Limits in code, checked at the moment of running |
| Wrong person | Identity from the session |
| Right action, wrong time | Check the state again just before writing |
| Nobody knows what happened | Audit record: who, what, why, from which conversation |
| Cannot be undone | Prefer a reversible form: a draft, a hold, a soft delete |

A **dry run** that returns "this would refund $45 to card ending 1881" is cheap to build. It gives the model a chance to notice a mistake and a person something concrete to approve.

## Many tools

Quality falls as the list grows, and every definition costs tokens on every call. In order: merge overlapping tools, give each kind of task only its own set, then let the model *search* for tools and load the definitions it needs. Another option is one tool that runs code against a small library. The model then combines ten calls in one script and only the result enters the context. This is powerful, and it needs a real sandbox.

## Testing tools

1. **Unit tests** for each function, with no model.
2. **Selection tests:** 50 sentences with the expected tool, including "no tool". Run after every change to any description, because descriptions compete with each other.
3. **Argument tests:** does "last Tuesday" become the right date? (Put today's date in the context.)
4. **Error tests:** the tool fails. Does the model recover, tell the truth, or claim success?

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
