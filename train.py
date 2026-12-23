"""Train the browser classifier and evaluate it on grouped, unseen sentences."""
import argparse
import hashlib
import json
import re
import unicodedata
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedGroupKFold
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parent
URL = "https://huggingface.co/datasets/takala/financial_phrasebank/resolve/main/data/FinancialPhraseBank-v1.0.zip"
SHA = "0e1a06c4900fdae46091d031068601e3773ba067c7cecb5b0da1dcba5ce989a6"
LABELS = ["negative", "neutral", "positive"]
# These cues are also the entire rule baseline. The classifier learns their
# weights together with words and pairs, including phrases such as "costs fell".
UP = """rise rises rose risen rising gain gains gained gaining boost boosts boosted
surge surges surged surging increase increases increased increasing improve improves
improved improvement growth grow grows grew growing expansion expands successful
outperforms beat beats record high highs win wins won rebound rebounds recovery
recovers rally rallies jumps jumped soars soared stronger strong climbed climbs
profit profits profitable profitability upward upgrade upgrades doubles doubled""".split()
DOWN = """fall falls fell fallen falling cut cuts cutting drop drops dropped dropping
decline declines declined declining loss losses lose loses losing lost plummet
plummets plunge plunges plunged crisis recession debt default defaults collapse
collapses bankruptcy bankrupt bailout bailouts layoff layoffs slash slashes
downturn slowdown crash crashes crashed decrease decreases decreased decreasing
lower reduced reduction weak weaken weaker warning warns deficit slump slumps
sinks sank low lows downgrade downgrades fined fines closures shrinking fraud""".split()
CUES = {**dict.fromkeys(UP, 'upcue'), **dict.fromkeys(DOWN, 'downcue')}


def corpus(path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected archive checksum. Use FinancialPhraseBank v1.0.")
    with zipfile.ZipFile(path) as archive:
        raw = archive.read("FinancialPhraseBank-v1.0/Sentences_50Agree.txt")
    return [line.rsplit("@", 1) for line in raw.decode("latin-1").splitlines() if line.strip()]


def words(text):
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.findall(r"[a-z]+|[0-9]+(?:[.,][0-9]+)*|%", text)


def clean(rows):
    unique = defaultdict(set)
    for text, label in rows:
        if label not in LABELS:
            raise ValueError(f"Unknown label {label}")
        key = " ".join(words(text))
        if key:
            unique[key].add(label)
    kept = [(key, next(iter(labels))) for key, labels in unique.items() if len(labels) == 1]
    stats = {"raw": len(rows), "distinct": len(unique), "ambiguous": len(unique) - len(kept)}
    return kept, stats


def features(sentence):
    tokens = ["num" if w[0].isdigit() else w for w in sentence.split()]
    pairs = [a + " " + b for a, b in zip(tokens, tokens[1:])]
    return tokens + pairs + [CUES[w] for w in tokens if w in CUES]


def group(sentence):
    # Keep numeric rewrites of one template in the same fold.
    return " ".join(w for w in sentence.split() if w[0].isalpha())


def baseline(sentence):
    votes = sum(1 if CUES[w] == "upcue" else -1 for w in sentence.split() if w in CUES)
    return "positive" if votes > 0 else "negative" if votes < 0 else "neutral"


def fit(sentences, labels):
    vectorizer = TfidfVectorizer(analyzer=features, min_df=2, sublinear_tf=True)
    x = vectorizer.fit_transform(sentences)
    model = LogisticRegression(C=4, max_iter=500, class_weight="balanced", random_state=42)
    model.fit(x, labels)
    if model.classes_.tolist() != LABELS:
        raise ValueError("All sentiment classes are required")
    return vectorizer, model


def scores(y, predicted):
    return {"accuracy": round(float(accuracy_score(y, predicted)), 6),
            "macroF1": round(float(f1_score(y, predicted, average="macro", labels=LABELS)), 6),
            "matrix": confusion_matrix(y, predicted, labels=LABELS).tolist()}


def folds(x, y):
    groups = [group(sentence) for sentence in x]
    splitter = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    yield from splitter.split(x, y, groups)


def evaluate(x, y):
    predicted = np.empty_like(y)
    majority = np.empty_like(y)
    sizes = []
    for train, test in folds(x, y):
        vec, clf = fit(x[train], y[train])
        predicted[test] = clf.predict(vec.transform(x[test]))
        majority[test] = max(LABELS, key=lambda name: np.count_nonzero(y[train] == name))
        sizes.append(len(test))
    return {"folds": sizes, "model": scores(y, predicted), "majority": scores(y, majority),
            "rules": scores(y, [baseline(s) for s in x])}


def build(path):
    rows, stats = clean(corpus(path))
    x, y = (np.array(values) for values in zip(*rows))
    stats.update({"groups": len(set(map(group, x))), "rows": len(x)})
    with threadpool_limits(limits=1):
        stats.update(evaluate(x, y))
        vec, clf = fit(x, y)
    vocab = vec.get_feature_names_out()
    params = np.column_stack((vec.idf_, clf.coef_.T)).round(9)
    return {"labels": LABELS, "stats": stats, "cues": CUES, "bias": clf.intercept_.round(9).tolist(),
            "features": dict(zip(vocab, params.tolist()))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ROOT / ".cache/phrasebank.zip")
    result = build(parser.parse_args().archive)
    content = json.dumps(result, separators=(",", ":"), allow_nan=False)
    (ROOT / "docs/model.js").write_text(
        "const MODEL = " + content + ";\nif (typeof module !== 'undefined') module.exports = MODEL;\n",
        encoding="utf-8")
    print(json.dumps(result["stats"]))
    print(len(result["features"]), "features")
