# Tonewire · News sentiment analysis

[Open the dashboard](https://pawarsnehil.github.io/news-sentiment-analysis/) · [Try your own headlines](https://pawarsnehil.github.io/news-sentiment-analysis/#lab) · [Inspect the model](https://pawarsnehil.github.io/news-sentiment-analysis/#report)

**Which headlines deserve a second look?** Tonewire scores historical business headlines, shows which words influenced each prediction and flags uncertain results for review. The model runs in the browser, so pasted text stays on your device.

## Try it in a minute

1. On the **Overview**, select October 2008. The list narrows to 33 stories. Open one to see the class scores, the strongest word contributions and a link to the original article.
2. Switch from **Volume** to **Net tone**. This shows the positive share minus the negative share among scored headlines. A missing observation leaves a gap.
3. In **Headline lab**, compare `Sales fell by 30%` with `Sales rose by 30%`. Change “sales” to “costs” and see where the classifier struggles. Paste up to 100 headlines, one per line.
4. In **Model report**, select a cell in the confusion matrix to inspect a particular kind of error.

The topic and year controls change the dashboard scope. The topic bars always show all topics for the chosen year. Month, sentiment, search and review filters narrow the headline list. CSV export follows that list across all pages.

## Run locally

Open [docs/index.html](docs/index.html) directly, or run this command from the repository root.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Visit [localhost](http://127.0.0.1:8000/). The viewer includes its own model, dataset, charts and font. No account, environment variables or API keys are required.

## Evaluation

The two datasets serve different purposes.

- **Training and evaluation** use Financial PhraseBank v1.0, a set of human-labeled financial news sentences. After normalizing case and punctuation, 4,846 rows yielded 4,835 distinct texts. Two conflicting label groups were removed, leaving 4,833 examples.
- **The dashboard** displays predictions on 752 English Wikinews business headlines from 2008–2010. They have no human reference labels in this project. Their accuracy is unknown.

I used five stratified group folds with a fixed seed of 42. Templates differing only in numeric values stay in one fold. Each training fold fits its own vocabulary and inverse document frequencies. These scores pool one out-of-fold prediction per sentence.

| Method | Accuracy | Macro F1 |
| --- | ---: | ---: |
| Most frequent training label | 59.3% | 0.248 |
| Positive and negative keyword counts | 69.3% | 0.580 |
| TF-IDF and logistic regression | **78.8%** | **0.753** |

The model confused 352 of 1,361 positive sentences with neutral ones. Macro F1 makes these errors easier to see because it weights all three classes equally. The final browser model was refit on all retained sentences.

## How it works

[train.py](train.py) builds word and two-word features, normalizes numbers, and adds two directional features from the keyword baseline. It fits class-balanced logistic regression and exports the vocabulary, IDF, coefficients and intercepts. A linear model keeps inference small and makes a score traceable to specific features.

[engine.js](docs/engine.js) applies the same transform in JavaScript. Each explanation ranks contributions to the score difference between the winner and runner-up. I checked the raw scores against Python for all 752 archive titles. The same class won on every row before the display rules.

**Review policy.** A title without known informative vocabulary is unscored. The review queue includes those titles and predictions whose largest score is below 60%. This is a display heuristic. The scores are uncalibrated, and a high score can still be wrong. Five archive headlines were unscored and 183 were flagged in total.

## Reproduce and test

Run the browser engine tests with Node.js 22 or 24. The Python tests use Python 3.11 and the pinned requirements.

```sh
node --test
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```

To rebuild the model, run `python train.py`. It downloads and checks the PhraseBank ZIP. For an offline run, supply `--archive path/to/phrasebank.zip`. To refresh the Wikinews snapshot, run `python archive.py --fetch`. The upstream category can change. The tests deliberately check the committed snapshot and reported scores.

## Limitations and next step

The archive is a sample of one publication. Changes in coverage and topic mix affect the charts. Investor-oriented sentence labels can also transfer poorly to general headlines. For example, the model calls a 2008 report about sliding Asian stock markets neutral. I would independently label a time-stratified sample of the archive and measure errors and review coverage by topic before choosing a threshold for deployment.

Educational analysis only. See [sources, attribution and noncommercial model terms](SOURCES.md).
