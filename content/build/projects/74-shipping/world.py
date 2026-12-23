"""What surrounds the service: a stand-in for the model API, some knowledge, and users who send requests."""
import hashlib
from types import SimpleNamespace

HANDBOOK = {"vacation": "Ask for vacation in the HR portal, two weeks ahead.", "password": "Reset your password on the login page.",
            "ill": "Call your team lead before 9 o'clock.", "tickets": "Hand in train tickets within ten days."}


class FakeClient:
    """Has the same shape as the client of the `anthropic` package, so provider.py does not notice."""

    def __init__(self, stop: str = "end_turn", text: str | None = None):
        self.calls, self.stop, self.text = [], stop, text
        self.beta = SimpleNamespace(messages=self)

    def create(self, **request):
        self.calls.append(request)
        asked = request["messages"][-1]["content"].lower()
        text = self.text or next((a for word, a in HANDBOOK.items() if word in asked), "I don't know that.")
        blocks = [] if self.stop == "refusal" else [SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=text)]
        return SimpleNamespace(stop_reason=self.stop, content=blocks, model=request["model"],
                               usage=SimpleNamespace(input_tokens=len(str(request["messages"])) // 4, output_tokens=len(text) // 4))


ERRORS = {"1.4": 0.005, "1.5": 0.004, "1.6": 0.06}


def traffic(version: str, user: str, number: int) -> bool:
    """One request to a version. True if it went well. Version 1.7 does not start."""
    if version not in ERRORS:
        raise ConnectionError(f"version {version} does not answer")
    dice = int(hashlib.sha256(f"{version}/{user}/{number}".encode()).hexdigest()[:8], 16) / 16**8
    return dice >= ERRORS[version]
