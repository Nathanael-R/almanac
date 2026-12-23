"""Six invoices as a person would type them, the right answers, and a stand-in model that makes typical mistakes."""
import re, json
INVOICES = [
 ("Acme Ltd\nInvoice 1042, 3 March 2026\n2 x Desk lamp at 40.00\nShipping 12.50\nTotal 92.50 EUR", {"supplier": "Acme Ltd", "number": "1042", "date": "2026-03-03", "total": 92.5, "currency": "EUR"}),
 ("INVOICE No. 77-B\nfrom Lagos Print House\n14 April 2026\nposters 300.00\nTotal 300.00 USD", {"supplier": "Lagos Print House", "number": "77-B", "date": "2026-04-14", "total": 300.0, "currency": "USD"}),
 ("Nord Kaffe\nInvoice 9\n1 May 2026\nbeans 18.00\nmugs 6.00\nTotal 24.00 EUR", {"supplier": "Nord Kaffe", "number": "9", "date": "2026-05-01", "total": 24.0, "currency": "EUR"}),
 ("Bright Clean\nInvoice 5530\n20 June 2026\nTotal due: see attachment", {"supplier": "Bright Clean", "number": "5530", "date": "2026-06-20", "total": None, "currency": None}),
]
MONTHS = "January February March April May June July August September October November December".split()
def model(text, complaint=""):
    """Fences its JSON, writes dates its own way, and invents a missing total, until you complain."""
    lines = text.split("\n")
    sup = next((l.replace("from ", "") for l in lines if not re.search(r"invoice|\d", l, re.I)), lines[0])
    num = re.search(r"invoice (?:no\. )?([\w-]+)", text, re.I).group(1)
    d, m, y = re.search(r"(\d+) (\w+) (\d{4})", text).groups()
    iso = f"{y}-{MONTHS.index(m) + 1:02d}-{int(d):02d}"
    t = re.search(r"Total ([\d.]+) (\w+)", text)
    out = {"supplier": sup, "number": num, "date": iso if "date" in complaint else f"{d} {m} {y}",
           "total": float(t.group(1)) if t else (None if "total" in complaint else 100.0), "currency": t.group(2) if t else None}
    return "Here is the data you asked for:\n```json\n" + json.dumps(out) + "\n```"
