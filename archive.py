"""Collect Wikinews metadata and select the dated headline sample."""
import argparse
import json
import re
import time
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DAY = re.compile(r"[A-Z][a-z]+ [0-9]{1,2}, 20[0-9]{2}")
TOPICS = [
    ("Markets", {"2008 financial crisis", "2008-09 financial crisis", "Banking",
                 "Financial markets", "Stock markets", "Banks", "Finance"}),
    ("Energy", {"Energy", "Oil", "Petroleum", "Environment"}),
    ("Jobs", {"Labor", "Employment", "Unemployment", "Trade unions", "Strikes"}),
    ("Transport", {"Transport", "Aviation", "Rail transport", "Automobiles"}),
    ("Technology", {"Science and technology", "Computing", "Internet", "Software"}),
    ("Policy", {"Politics and conflicts", "Crime and law", "European Union"})
]


def select(pages, categories):
    by_title = {}
    for page in pages:
        tags = set(categories[str(page["pageid"])])
        if page["ns"] != 0 or "Published" not in tags or "News briefs" in tags:
            continue
        dates = [tag for tag in tags if DAY.fullmatch(tag)]
        if len(dates) != 1:
            continue
        date = datetime.strptime(dates[0], "%B %d, %Y").date()
        if not 2008 <= date.year <= 2010:
            continue
        title = page["title"]
        topic = next((name for name, keys in TOPICS if tags & keys), "Business")
        key = " ".join(re.findall(r"\w+", title.casefold()))
        by_title.setdefault(key, [page["pageid"], date.isoformat(), topic, title])
    return sorted(by_title.values(), key=lambda row: (row[1], row[0]), reverse=True)


def query(**params):
    time.sleep(1.5)
    encoded = urllib.parse.urlencode({"action": "query", "format": "json", **params})
    request = urllib.request.Request(
        "https://en.wikinews.org/w/api.php?" + encoded,
        headers={"User-Agent": "NewsSentimentDemo/1.0 (https://github.com/PawarSnehil/news-sentiment-analysis)"})
    with urllib.request.urlopen(request, timeout=45) as response:
        result = json.load(response)
    if "query" not in result:
        raise RuntimeError(result.get("error", "Invalid MediaWiki response"))
    return result


def collect(folder):
    folder.mkdir(parents=True, exist_ok=True)
    continuation, ids = {}, []
    for file in ["archive.json", "archive2.json", "archive3.json"]:
        result = query(list="categorymembers", cmtitle="Category:Economy and business",
                       cmlimit=500, cmprop="title|timestamp|ids", cmtype="page",
                       cmsort="timestamp", cmdir="desc", **continuation)
        (folder / file).write_text(json.dumps(result), encoding="utf-8")
        ids.extend(str(row["pageid"]) for row in result["query"]["categorymembers"])
        continuation = result.get("continue")
        if not continuation and file != "archive3.json":
            raise RuntimeError("Not enough category pages to rebuild the sample")
    for start in range(0, len(ids), 50):
        categories, continuation = {}, {}
        while True:
            result = query(prop="categories", cllimit=500,
                           pageids="|".join(ids[start:start+50]), **continuation)
            for key, page in result["query"]["pages"].items():
                categories.setdefault(key, []).extend(
                    c["title"].removeprefix("Category:") for c in page.get("categories", []))
            if "continue" not in result:
                break
            continuation = result["continue"]
        (folder / f"group-{start:04d}.json").write_text(json.dumps(categories), encoding="utf-8")


def build(folder):
    pages = []
    for file in ["archive.json", "archive2.json", "archive3.json"]:
        pages.extend(json.loads((folder / file).read_text(encoding="utf-8"))["query"]["categorymembers"])
    tags = {}
    for file in folder.glob("group-*.json"):
        tags.update(json.loads(file.read_text(encoding="utf-8")))
    rows = select(pages, tags)
    lines = ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows)
    content = "const HEADLINES = [\n" + lines + "\n];\nif (typeof module !== 'undefined') module.exports = HEADLINES;\n"
    (ROOT / "docs/headlines.js").write_text(content, encoding="utf-8")
    print(len(rows), Counter(row[2] for row in rows), Counter(row[1][:4] for row in rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path, nargs="?", default=ROOT / ".cache/news")
    parser.add_argument("--fetch", action="store_true", help="Refresh metadata via the MediaWiki API")
    args = parser.parse_args()
    if args.fetch:
        collect(args.folder)
    build(args.folder)
