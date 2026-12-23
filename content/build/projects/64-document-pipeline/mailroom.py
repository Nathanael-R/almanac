"""A morning's scans: pages in one long file, and a stand-in reader that is sometimes unsure."""
PAGES = ["INVOICE 1001\nFrom: Ada Ltd\nTotal: 120.00", "page 2 of invoice, terms and conditions", "CONTRACT\nBetween Acme and Bayo\nStart: 2026-02-01", "INVOICE 1002\nFrom: Chen AS\nTotal: 9,800.00", "INVOICE 1003\nFrom: ???\nTotal: 55.00", "photo of a cat"]
def read_fields(kind, text):
    """Returns field -> (value, confidence), as a model would."""
    out = {}
    for line in text.split("\n"):
        if ": " in line:
            k, v = line.split(": ", 1); out[k.lower()] = (v, 0.3 if "?" in v else 0.97)
    return out
