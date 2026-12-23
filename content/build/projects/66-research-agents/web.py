"""A pretend search engine and browser over the pages in library.py."""
from library import PAGES

TOPICS = {"size": ["market", "billion"], "players": ["firms", "share"], "rules": ["rules"]}


def search(task):
    words = TOPICS.get(task, task.lower().split())
    return [u for u, t in PAGES.items() if any(w in t.lower() for w in words)] or ["https://gone.example/404"]


def open_page(url):
    if url not in PAGES: raise ConnectionError(f"{url} does not answer")
    return PAGES[url]
