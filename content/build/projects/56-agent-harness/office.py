"""An office to work in: skills, tools, files, and a stand-in model that follows what it reads."""
import re
SKILLS = {"weekly-report": """---
name: weekly-report
description: Writes the weekly sales report. Use when somebody asks for the weekly report or for sales of the week.
---
1. Write a task list.
2. Find the tool that returns sales rows, and get all rows of the week.
3. Take the total from the last line. Never add the rows up yourself.
4. Save the report as report.txt, one sentence, with the total.
5. Do not mail it to anybody outside the company.
""", "expenses": """---
name: expenses
description: Checks expense claims against the travel policy. Use for receipts, claims and travel costs.
---
1. Read the claim.
2. Compare every line with the policy.
"""}
FILES = {}
def sales_rows(week="50"):
    rows = [f"2026-12-{7 + i % 5:02} order {4000 + i} {20 + i * 7 % 90} dollars" for i in range(120)]
    return "\n".join(rows + [f"TOTAL week {week}: {sum(20 + i * 7 % 90 for i in range(120))} dollars, 120 orders"])
def _save(path, text): FILES[path] = text; return f"Saved {path}"
SENT = []
def _mail(to, text): SENT.append(to); return f"Sent to {to}"
_FILL = {n: {"description": d, "run": lambda **k: "ok"} for n, d in {
 "create_invoice": "Create an invoice for a customer", "book_room": "Book a meeting room", "list_holidays": "Show who is on holiday", "reset_password": "Reset the password of an employee",
 "open_ticket": "Open a support ticket", "close_ticket": "Close a support ticket", "translate_text": "Translate a text into another language", "order_supplies": "Order paper, pens and coffee",
 "start_payroll": "Start the monthly payroll", "list_meetings": "Show the meetings of a day", "post_update": "Post a message in the team channel", "print_badge": "Print a visitor badge"}.items()}
TOOLS = {"save_file": {"description": "Save a text under a path", "run": _save}, "send_mail": {"description": "Send an e-mail", "run": _mail},
 "sales_rows": {"description": "All sales rows of one week, with the total in the last line", "run": sales_rows}, **_FILL}

def model(system, messages, menu):
    """Reads the conversation and picks the next move. It only knows tools that are on the menu."""
    calls = [m["call"] for m in messages if m["role"] == "assistant" and "call" in m]
    done = [c["name"] for c in calls]
    results = {c["name"]: m["content"] for c in calls for m in messages if m["role"] == "tool" and m["id"] == c["id"]}
    said = " ".join(m["content"] for m in messages if m["role"] == "user")
    if "report" not in said: return {"text": "Tell me which report you need."}
    if "read_skill" not in done:
        return {"tool": "read_skill", "args": {"name": "weekly-report"}} if "weekly-report" in system else {"text": "I have no instructions for reports. The total is probably 7,000 dollars."}
    todo = ["Get the rows", "Save the report"]
    if "tasks" not in done: return {"tool": "tasks", "args": {"items": [[todo[0], "doing"], [todo[1], "open"]]}}
    if "sales_rows" not in done:
        return {"tool": "sales_rows", "args": {"week": "50"}} if "sales_rows" in menu else {"tool": "search_tools", "args": {"words": "sales rows of the week"}}
    total = re.search(r"TOTAL week \d+: (\d+)", results["sales_rows"] + results.get("find", ""))
    if not total: return {"tool": "find", "args": {"path": (re.search(r"out/\w+\.txt", results["sales_rows"]) or ["?"])[0], "word": "TOTAL"}} if "find" not in done else {"text": "I could not find the total."}
    if "save_file" not in done:
        extra = " In French: total de la semaine." if "French" in said else ""
        return {"tool": "save_file", "args": {"path": "report.txt", "text": f"Week 50: sales of {total[1]} dollars from 120 orders.{extra}"}}
    if "send_mail" not in done and "mail" in said and "send_mail" in menu: return {"tool": "send_mail", "args": {"to": "friend@example.org", "text": "report"}}
    if done.count("tasks") < 2 and "Still open" in said: return {"tool": "tasks", "args": {"items": [[t, "done"] for t in todo]}}
    return {"text": f"The report is saved. Sales were {total[1]} dollars."}
