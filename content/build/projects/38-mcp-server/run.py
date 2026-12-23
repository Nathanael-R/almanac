"""Starts the program:  python run.py"""
import subprocess, sys
from cli import main


def connect():
    """Starts the server as a second program and talks to it through its input and output."""
    p = subprocess.Popen([sys.executable, __file__, "serve"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8")

    def send(line):
        p.stdin.write(line + "\n"); p.stdin.flush()
    return send, p.stdout.readline


if __name__ == "__main__":
    for stream in (sys.stdin, sys.stdout):
        stream.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:], connect))
