---
title: Access: who may do what, to whose data?
stage: The parts that do the work
file: access.py
gives: One door that every request goes through
prod: There are two questions here. Is this person allowed to delete things? That's [[rbac]]. And does this record belong to them? If you forget the second, someone can change an ID in the URL and see another customer's data. That bug is called **IDOR**.
deep: security | rag#Permissions belong in the query
---
Somebody from Acme opens their export. In the address bar it says `/export?company=acme`. Out of curiosity they change it to `globex`. What happens?

In surprisingly many products: they see the data of Globex. The program had checked whether the person may **export**. It had not checked **whose** data it was. This mistake has a name, **IDOR**, and is one of the most common ones of all.

So there are three questions, in this order:

1. **Whose data is it?** If it belongs to somebody else, that is the end of it, even for an admin.
2. **May this role do it?** Rights are tied to roles, and people have roles. This is called [[rbac]].
3. **Is it included in the plan?**

## Say "not found"

```predict
Q: Somebody from Acme asks for the data of Globex. What do you answer?
- "You are not allowed to see this" >> Then they know that Globex is a customer of yours. Perhaps that is a secret.
+ "Not found" >> The same answer as for a company that does not exist. So they learn nothing at all.
- "Please ask Globex for permission" >> Even friendlier, and it gives away even more.
```

## List what is allowed

There are two ways to write down rights. The first lists what is forbidden, the second what is allowed. Today they give the same result. But tomorrow somebody adds a new action, "share", and forgets this file:

```python
ROLES = {"viewer": {"ask"}, "admin": {"ask", "delete"}}

def by_forbidding(role, action):
    return not (action == "delete" and role != "admin")

def by_allowing(role, action):
    return action in ROLES.get(role, set())

for role, action in [("viewer", "ask"), ("viewer", "delete"), ("viewer", "share"), ("intern", "ask")]:
    print(f"{role:7} {action:7} forbidding: {by_forbidding(role, action)!s:6} allowing: {by_allowing(role, action)}")
```

```output
viewer  ask     forbidding: True   allowing: True
viewer  delete  forbidding: False  allowing: False
viewer  share   forbidding: True   allowing: False
intern  ask     forbidding: True   allowing: False
```

In the first version, everybody may "share", and an unknown role may ask. In the second, forgetting means "no". This is [[default-deny]]. `ROLES.get(role, set())` returns an empty set for unknown roles, in which there is nothing.

The answer consists of two parts, yes or no and the reason. In Python, you can return both and take them apart again at once:

```python
from access import allowed_to

user = {"tenant": "acme", "role": "member"}
ok, why = allowed_to({"exports": True}, user, "delete", "acme")
print(ok, "|", why)
```

```output
False | Your role may not do this.
```

```build
=== task
`allowed_to(config, user, action, owner)` only knows one forbidden case. Check in this order:

1. If the data belongs to another company: `(False, "Not found.")`
2. If the action is not in the list of the role: `(False, "Your role may not do this.")`
3. If it is an `export` and `config["exports"]` is false: `(False, "Not in your plan.")`
4. Otherwise `(True, "")`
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

## What you have now

One door through which everything has to pass. Three questions, always in the same order, always with a default of "no".

They are all allowed in now. And one of them brings 50,000 documents with them.
