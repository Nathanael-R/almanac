"""Starts the program:  python run.py "QUESTION" report.md     The workers run at the same time, in threads."""
import sys
from concurrent.futures import ThreadPoolExecutor
from cli import main

if __name__ == "__main__":
    with ThreadPoolExecutor(8) as pool:
        sys.exit(main(sys.argv[1:], pool.map))
