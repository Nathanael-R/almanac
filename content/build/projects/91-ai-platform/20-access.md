---
title: Who may do what, to whose data?
stage: The parts that do the work
file: access.py
gives: One door that every request goes through
prod: [[rbac]] is the part with roles. The other half, "is it *theirs*?", is forgotten more often. The result is called **IDOR**: change the number in the address, and see somebody else's invoice.
deep: security | rag#Permissions belong in the query
---
Two questions, always both. **Role**: may a member delete? **Ownership**: does the thing belong to their company? And one question for the plan: did they pay for it? Whatever is not expressly allowed is refused, which is known as [[default-deny]].

```build
=== task
Return `(allowed, reason)`. Check in this order: another tenant's data → `(False, "Not found.")`; role lacks the action → `(False, "Your role may not do this.")`; `export` without `exports` in the configuration → `(False, "Not in your plan.")`; else `(True, "")`.
=== starter
ROLES = {"viewer": {"ask"}, "member": {"ask", "export"}, "admin": {"ask", "export", "delete"}}

def allowed_to(config: dict, user: dict, action: str, owner: str) -> tuple[bool, str]:
    if action == "delete" and user["role"] != "admin":
        return False, "Your role may not do this."
    return True, ""
=== lines
if action == "delete" and :: Lists what is **forbidden**. Somebody adds the action `share` tomorrow, forgets this file, and everybody may share. Ask instead whether the action is in the role's list. Then forgetting means "no".
return True, "" :: Nobody asked whose data it is. For another company's data say "Not found", not "Forbidden": the second one tells a curious person that it exists.
=== check
Members may export :: allowed_to(_C, _u("member"), "export", "acme") == (True, "")
Members may not delete :: allowed_to(_C, _u("member"), "delete", "acme") == (False, "Your role may not do this.")
Not even an admin sees others :: allowed_to(_C, _u("admin"), "ask", "globex") == (False, "Not found.")
The plan counts :: allowed_to({"exports": False}, _u("admin"), "export", "acme") == (False, "Not in your plan.")
Unknown means no :: not allowed_to(_C, _u("intern"), "ask", "acme")[0] and not allowed_to(_C, _u("admin"), "share", "acme")[0]
=== helpers
_C = {"exports": True}
def _u(role): return {"tenant": "acme", "role": role}
=== hint
`if action not in ROLES.get(user["role"], set())` covers unknown roles and unknown actions.
=== solution
ROLES = {"viewer": {"ask"}, "member": {"ask", "export"}, "admin": {"ask", "export", "delete"}}

def allowed_to(config: dict, user: dict, action: str, owner: str) -> tuple[bool, str]:
    if user["tenant"] != owner:
        return False, "Not found."
    if action not in ROLES.get(user["role"], set()):
        return False, "Your role may not do this."
    if action == "export" and not config["exports"]:
        return False, "Not in your plan."
    return True, ""
```
