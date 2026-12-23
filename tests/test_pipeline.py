import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

import archive
import train


class DataTests(unittest.TestCase):
    def test_exact_duplicates_and_conflicts(self):
        retained, stats = train.clean([
            ("Sales rise!", "positive"), ("sales rise.", "positive"),
            ("Profit down", "negative"), ("PROFIT down", "neutral")])
        self.assertEqual(retained, [("sales rise", "positive")])
        self.assertEqual(stats, {"raw": 4, "distinct": 2, "ambiguous": 1})

    def test_templates_stay_together(self):
        x = np.array([f"profit {name} {number}" for name in "abcdefghijklmno"
                      for number in ["5", "8"]])
        y = np.repeat(train.LABELS, 10)
        tested = []
        for left, right in train.folds(x, y):
            groups = set(map(train.group, x[left]))
            self.assertFalse(groups.intersection(map(train.group, x[right])))
            tested.extend(right.tolist())
        self.assertEqual(sorted(tested), list(range(len(x))))

    def test_numeric_features_and_bigrams(self):
        tokens = train.words("Sáles rose by 12.3%")
        self.assertIn("sales rose", train.features(" ".join(tokens)))
        self.assertIn("num %", train.features(" ".join(tokens)))
        self.assertIn("upcue", train.features(" ".join(tokens)))

    def test_baseline_ties_are_neutral(self):
        self.assertEqual(train.baseline("profits fell"), "neutral")
        self.assertEqual(train.baseline("prices fell"), "negative")
        self.assertEqual(train.baseline("sales rose"), "positive")

    def test_no_unseen_test_words_in_training_vocabulary(self):
        x = ["sales fell", "sales rose", "board meeting"] * 3
        vec, model = train.fit(x, ["negative", "positive", "neutral"] * 3)
        self.assertEqual(vec.transform(["zzyyp"]).nnz, 0)
        self.assertEqual(model.classes_.tolist(), train.LABELS)

    def test_dataset_checksum(self):
        with TemporaryDirectory() as folder:
            sample = Path(folder) / "test.zip"
            sample.write_bytes(b"wrong archive")
            with self.assertRaisesRegex(ValueError, "checksum"):
                train.corpus(sample)

    def test_article_dates_come_from_publication_categories(self):
        pages = [{"pageid": i, "ns": 0, "title": title, "timestamp": "2025-01-01"}
                 for i, title in enumerate(["A market report", "A market report!", "Draft",
                                            "Two dates", "Outside range", "Briefs"])]
        tags = ["Published", "October 12, 2008"]
        categories = {"0": tags + ["2008 financial crisis"], "1": tags, "2": ["July 1, 2009"],
                      "3": tags + ["January 1, 2009"], "4": ["Published", "June 2, 2011"],
                      "5": tags + ["News briefs"]}
        self.assertEqual(archive.select(pages, categories),
                         [[0, "2008-10-12", "Markets", "A market report"]])
