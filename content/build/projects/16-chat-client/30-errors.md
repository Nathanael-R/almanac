---
title: Retry the errors that will pass
stage: The parts that do the work
file: calling.py
gives: Short outages that nobody notices
prod: Most official SDKs already retry temporary errors twice. If you wrap that in your own loop of three, one bad moment can turn into nine requests. Check what the SDK does before you add retries.
deep: model-apis#Errors | model-apis#Rate limits | reliability#Retries
---
Even large providers have bad minutes. A server is overloaded, or you have sent too many requests. If your program gives up at once, the user sees an error for a problem that would have been gone two seconds later. If it repeats everything blindly, it wastes time on requests that can never work.

## The status code tells you which kind it is

Every answer on the web comes with a number, the [[status-code]]:

| Code | Meaning | Try again? |
|---|---|---|
| 400 | the request is malformed | No, it will be just as malformed in a second |
| 401, 403 | the key is wrong, or you may not do this | No, somebody has to fix it |
| 429 | too many requests | Yes, after a pause |
| 500 and above | a problem on their side | Yes, after a pause |

## Wait longer each time

If a service is struggling, a flood of repeated requests keeps it down. So you wait before each new try, and double the pause: 1 second, 2, 4. This is [[backoff|exponential backoff]]. Sometimes the server says how long to wait, and then you do what it says:

```python
for n in range(4):
    print("after try", n + 1, "wait", 2 ** n, "seconds")

asked_by_server = 7
print(asked_by_server or 2 ** 0)
print(None or 2 ** 0)
```

```output
after try 1 wait 1 seconds
after try 2 wait 2 seconds
after try 3 wait 4 seconds
after try 4 wait 8 seconds
7
1
```

`**` means "to the power of". `a or b` gives `a` if there is one, and otherwise `b`.

## And stop at some point

After a few tries, give up and pass the error on, so that the program can tell the user. Inside an `except` block, `raise` without anything after it passes on the same error:

```python
def careful():
    try:
        int("abc")
    except ValueError:
        print("noticed it")
        raise

try:
    careful()
except ValueError as e:
    print("the caller sees:", e)
```

```output
noticed it
the caller sees: invalid literal for int() with base 10: 'abc'
```

One more detail: `sleep` is a parameter of the function you write. The real program passes `time.sleep`. A test passes a function that only takes notes, so it does not have to wait.

```predict
Q: Which of these is worth repeating without any change?
- 400, bad request >> The same request will be just as bad in a second.
- 401, not signed in >> A wrong key stays wrong. Somebody has to fix it.
+ 429, too many requests >> Wait as long as the `retry-after` header says. 500 and above are worth another try too.
```

```build
=== task
`call(send, sleep, tries)` runs `send()` and returns its result. The error it may raise is an `ApiError` with `e.status` and `e.wait` (a number of seconds, or `None`).

1. Make at most `tries` attempts, instead of going on for ever.
2. If the status is neither 429 nor 500 or higher, raise the error at once.
3. If it was the last attempt, raise the error too.
4. Otherwise sleep: as long as the server asks, or else 1, 2, 4 … seconds.
=== starter
from fake_api import ApiError

def call(send, sleep, tries: int = 4):
    while True:
        try:
            return send()
        except ApiError:
            pass
=== lines
while True :: This never ends if the outage does not. Use a `for` loop over the number of tries.
except ApiError :: Give the error a name with `as e`, so that you can look at `e.status` and decide.
pass :: The error is swallowed and the next try follows immediately. Decide here: raise, or wait.
=== check
Recovers :: _go([529, 500, "ok"]) == ("ok", [1, 2])
Listens to the server :: _go([(429, 7), "ok"]) == ("ok", [7])
Does not repeat a bad request :: _go([400, "ok"]) == (400, [])
Gives up :: _go([500] * 9) == (500, [1, 2, 4]) :: Four calls have three pauses between them.
=== helpers
def _go(script):
    waits, it = [], iter(script)
    def send():
        x = next(it)
        if x == "ok": return x
        raise ApiError(*(x if isinstance(x, tuple) else (x,)))
    try: return call(send, waits.append), waits
    except ApiError as e: return e.status, waits
=== hint
`for n in range(tries)`, `except ApiError as e`, `if not (e.status == 429 or e.status >= 500) or n == tries - 1: raise`, then `sleep(e.wait or 2 ** n)`.
=== solution
from fake_api import ApiError

def call(send, sleep, tries: int = 4):
    for n in range(tries):
        try:
            return send()
        except ApiError as e:
            temporary = e.status == 429 or e.status >= 500
            if not temporary or n == tries - 1:
                raise
            sleep(e.wait or 2 ** n)
```

## What you have now

Short outages pass without anyone noticing, and real mistakes appear immediately. Before you add retries at work, check whether the provider's library already has them. If it tries three times, and your loop around it tries three times as well, one bad moment turns into nine requests.

There is one error that no retry can fix: a conversation that has become too long.
