"""Runs the database:  python run.py [SIZE] [PORT]     Try it:
curl -X PUT localhost:8092/points/a -d '{"vector": [1, 0, 0], "meta": {"lang": "en"}}'
curl localhost:8092/search -d '{"vector": [1, 0.2, 0]}'"""
import json, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from api import handle
from database import Database


def main(size=3, port=8092):
    db, lock = Database(f"vectors-{size}.db", size), threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _go(self):
            raw = self.rfile.read(min(int(self.headers.get("content-length") or 0), 5_000_000))
            with lock:
                status, body = handle(db, self.command, self.path, raw)
            data = json.dumps(body).encode()
            self.send_response(status); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data))); self.end_headers()
            self.wfile.write(data)
        do_GET = do_POST = do_PUT = do_DELETE = _go

    print(f"{len(db.at)} vectors of {size} numbers on http://localhost:{port}", flush=True)
    try: ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
    except KeyboardInterrupt: db.journal.close()


if __name__ == "__main__":
    main(*map(int, sys.argv[1:3]))
