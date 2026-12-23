"""Runs the gateway on this computer:  python serve.py"""
import random, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import world
from gateway import Gateway
from keys import KeyStore
from server import respond

SETTINGS = """{
  "routes": {"smart": ["alpha-large", "beta-large"], "fast": ["alpha-small", "beta-small"]},
  "budgets": {"search": 100, "mobile": 20},
  "per_minute": 60000
}"""

def main(port=8080):
    world.clock = clock = world.RealClock()
    keys = KeyStore(); key = keys.issue("search")
    gateway = Gateway(SETTINGS, keys, world.open_db("gateway.db"), clock, random.random, lambda line: print(line, flush=True))

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.0"
        def log_message(self, *a): pass
        def _go(self):
            length = int(self.headers.get("content-length") or 0)
            raw = self.rfile.read(min(length, 2_000_000))
            status, headers, body = respond(gateway, self.command, self.path, {k.lower(): v for k, v in self.headers.items()}, raw)
            self.send_response(status)
            for k, v in headers.items(): self.send_header(k, v)
            self.end_headers()
            try:
                for part in ([body] if isinstance(body, bytes) else body):
                    self.wfile.write(part); self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                if hasattr(body, "close"): body.close()
        do_GET = do_POST = _go

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    def tidy():
        while True: time.sleep(60); gateway.ledger.expire(600)
    threading.Thread(target=tidy, daemon=True).start()
    print(f"The gateway listens on http://localhost:{port}\nA key for the team search: {key}")
    try: server.serve_forever()
    except KeyboardInterrupt: gateway.draining = True

if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 8080)
