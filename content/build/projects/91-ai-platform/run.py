"""Runs the platform:  python run.py [PORT]     It prints two keys, one for each of two companies."""
import datetime, json, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from datastore import Store
from platformcore import Platform
from webapi import Keys, respond

CUSTOMERS = {"acme": {"ring": 0, "pinned": "v1"}, "globex": {"ring": 1}, "tiny": {"ring": 2}}


def model(name, version, question):
    """The stand-in model. Replace it with a call to your gateway."""
    return f"[{name} {version}] You asked: {question}", 0.01


def main(port=8093):
    platform = Platform(Store("platform.db"), CUSTOMERS, {"new": "v2", "old": "v1", "ring": 1}, model, lambda: datetime.date.today().isoformat())
    keys = Keys()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _go(self):
            raw = self.rfile.read(min(int(self.headers.get("content-length") or 0), 100_000))
            status, body = respond(platform, keys, self.command, self.path, {k.lower(): v for k, v in self.headers.items()}, raw)
            data = json.dumps(body).encode()
            self.send_response(status); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data))); self.end_headers()
            self.wfile.write(data)
        do_GET = do_POST = do_DELETE = _go

    print(f"http://localhost:{port}")
    print("Ada, admin at acme:   ", keys.issue({"name": "ada", "tenant": "acme", "role": "admin"}))
    print("Gus, member at globex:", keys.issue({"name": "gus", "tenant": "globex", "role": "member"}), flush=True)
    try: HTTPServer(("127.0.0.1", port), Handler).serve_forever()
    except KeyboardInterrupt: pass


if __name__ == "__main__":
    main(*map(int, sys.argv[1:2]))
