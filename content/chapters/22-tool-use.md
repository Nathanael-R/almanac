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

Now it is **your code's** turn. It looks at the request and checks if it is allowed. Then it runs the real function and gives the result back, so that the model can write its answer. The model never touches your systems itself. It only asks, and you do it. All your control is in this small gap.

Follow one request through the lab, and watch who does what. After that, you will see what such a tool looks like to the model. It sees only a name, a description and a form to fill in.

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

Ready-made libraries often hide what is really sent back and forth. That is convenient, until there is an error that you don't understand. So look at the four messages once yourself:

```text One tool call, four messages
you   → "Where is order 1182?" + the tool definitions
model → tool call  id=t1  get_order {"order_id": "1182"}      stop reason: tool_use
you   → tool result for t1: {"status": "shipped", "eta": "Friday"}
model → "It has shipped and should arrive on Friday."          stop reason: end_turn
```

Most mistakes with tools happen because one of four rules is broken:

- **Each request needs an answer with the same number.** That is true even if it failed or wasn't allowed. If one is missing, the provider refuses your next message.
- **There may be several requests at once.** Models often ask for three things in one go. Do them at the same time, so that nobody waits longer than necessary. Then send **all** the results back together.
- **Don't change what the model said.** Send its message back exactly as it was, with its thinking if there is any. Then add your results.
- **Mark errors cleanly and write them for the model.** A 40-line Python stack trace wastes tokens and encourages the model to apologise and give up. Flag the result as an error and return a plain sentence such as `"Order not found. Ask the customer for the 4-digit order number."`

## Write tools for a reader, not a compiler

In this exchange, the model chose the right tool because of one thing: the description it had read.

Most engineers instinctively design tools the way they design internal REST APIs: small, normalised endpoints with terse names and loose JSON payloads. That works well for deterministic code, which reads documentation once at build time. A language model, however, has to pick the right tool on the fly by reading short English descriptions inside a crowded context window. Design your tools for a smart new colleague who has never seen your codebase:

- **Say when to use it, and when not to.** If two tools are similar, the model has to know which one to take. This sentence helps more than any other. Name the other tool: "For invoices, use `find_invoice`."
- **A few big tools are better than many small ones.** One `schedule_meeting` is better than four tools that have to be used one after the other. Each step takes time, and something can go wrong in each.
- **Return only what the model needs.** Twenty clean fields beat a raw 40 KB API payload stuffed with internal metadata. Always paginate long lists and tell the model how many items remain.
- **Make bad calls hard to construct.** Use enums for fixed choices, require canonical IDs rather than fuzzy display names, and expose a `dry_run` flag for anything consequential.
- **Write errors that explain the next step.** A bare `"Not found"` leaves the model guessing. `"No order 118. Order IDs have four digits. Ask the customer to double-check"` turns a dead end into a clean recovery.

## Rewriting a bad tool

How much does a good description help? Compare two versions of the same tool. One was made quickly, and the other was written for a model:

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

The second version says **when** to use it, **what** comes back, **how much** comes back, and **which tool** comes next. For `status`, there is a list to choose from, so the model can't invent anything.

There is a simple test. Would a new colleague know which tool to take, just from the descriptions? If not, the model won't either.

## Validate, then dispatch

A good description prevents many wrong calls. It does not prevent all of them.

The model can also fill in the form wrongly. It invents a tool that doesn't exist, or forgets a field. Or a sentence in an email has talked it into something. So treat each request as if it came from a stranger on the internet, and check it.

And don't let an error stop everything. If a tool fails, catch the error, and tell the model in clear words what went wrong. Then it can correct itself and try again. That is often the difference between an agent that breaks all the time and one you can rely on.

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

What a tool sends **back** matters just as much. Many systems answer with a huge pile of data: long internal numbers, links, empty fields. The model doesn't need any of that. But you pay for it at each further step, and the model loses track more easily. Compare the whole answer with a short version of the same facts:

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

Now the next question: which tools may simply run, and for which should somebody be asked? If you ask each time something is only looked up, it gets annoying. If you never ask, one day money is gone. So sort them by how much damage they can do:

| Kind | Example | Control |
|---|---|---|
| Read | Look up an order | Run freely, as the user, within limits |
| Reversible write | Add a label, create a draft | Run and log, offer undo |
| Irreversible | Refund, send, delete | Ask a person, and make it safe to repeat |

Who is asking is something your code has to know, and not the model. Suppose the model may fill in a `customer_id` itself. Then somebody can talk it into using a different number, and see a stranger's orders. So take the number from the login, where the model can't change it.

```note pitfall Two mistakes that become expensive
**The model chooses the customer.** If the tool asks for a customer number, somebody can talk the model into using another one. Then it shows a stranger's bills. So take the number from the login, never from the model.

**Paying twice.** The payment takes too long, and the agent tries again. Now the card has been charged twice. So give each action its own label, and let the payment service ignore repeats.
```

```note contexttrace Where you will build this
In **Coding agent**, the safety is in the code, and not in the prompt. `schema.py` describes your functions for the model. `tools.py` makes sure that it can't leave its folder. `permissions.py` asks a person before anything risky.

In **SQL analyst**, the database itself is set to "read only" (`readonly.py`). So it doesn't matter what the model tries.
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

A **dry run** is a rehearsal. The tool only says what it **would** do: `"This would refund $45.00 to card ending 1881"`. That is quick to build. The model can notice a mistake before anything happens. And a person who has to say yes can read a clear sentence, and not a pile of JSON.

## Many tools

One good tool is a matter of an afternoon. The trouble begins when there are fifty.

At the beginning, you have four or five tools, and everything works. After six months, there are fifty, and suddenly the agent often picks the wrong one. Many of them are nearly the same. And all the descriptions are sent along each time, which costs money.

Do the easy things first:

1. Remove tools that nobody uses, and join those that are nearly the same.
2. Give each task only the tools it needs. Somebody who looks after bills doesn't need the ones for the warehouse.
3. If there are still too many, let the model search for tools when it needs them.

For long tasks, there is another way. The model writes a short program that calls ten functions one after the other, and only the result goes into the conversation. That works very well. But such a program must only run in a closed-off environment.

```note production How many tools are too many?
Up to about 15 tools, just describe them all in the prompt. From 25 to 40, it gets difficult: the descriptions take up a lot of room, and the model picks the wrong one more often. Then give each task only the tools it needs, or let the model search for them.

If a task needs many small steps with data, it can be better to let the model write a short program. That has to run in a closed-off environment, of course.
```

## Testing tools

Last, how do you know that it all works?

The descriptions of your tools affect each other. If you make one sound better, the model may choose it more often, and another one less. So test your tools like any other code, at four levels:

1. **Test each function on its own**, without a model. Does it check its input? Does it stick to the rights? What about strange cases?
2. **Selection tests:** a suite of 50 realistic user requests paired with the expected tool, including cases where the right answer is *no tool at all*. Run this after every edit to any description, because descriptions compete with one another.
3. **Argument tests:** verify tricky extractions such as turning `"last Tuesday"` into the right ISO date (which also reminds you to inject today's date and timezone into the prompt).
4. **Break something on purpose.** Let a tool fail, find nothing, or say no. Does the model deal with it well? Is it honest about it? Or does it claim that everything worked?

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
