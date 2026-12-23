# Sources and reuse

The idea came from a [shared news sentiment portal](https://github.com/damon1104/News-Sentiment-Analysis-Portal). Tonewire has an independent implementation, training pipeline, evaluation and dashboard. No source code, trained weights or review data from that portal are included.

## Financial PhraseBank

[Financial PhraseBank v1.0](https://huggingface.co/datasets/takala/financial_phrasebank) by Pekka Malo, Ankur Sinha, Pyry Takala, Pekka Korhonen and Jyrki Wallenius. The reference paper is [Good debt or bad debt: Detecting semantic orientations in economic texts](https://doi.org/10.1002/asi.23062).

Training uses `Sentences_50Agree.txt` from the [original ZIP](https://huggingface.co/datasets/takala/financial_phrasebank/tree/main/data). Its `License.txt` specifies [Creative Commons Attribution–NonCommercial–ShareAlike 3.0 Unported](https://creativecommons.org/licenses/by-nc-sa/3.0/). The source sentences and ZIP are excluded from this repository. The derived model and evaluation in [docs/model.js](docs/model.js) are shared under the same noncommercial terms. Changes include normalization, duplicate and conflict removal, feature extraction and linear classification.

## English Wikinews

[Wikinews contributors](https://en.wikinews.org/wiki/Category:Economy_and_business) wrote the archived headlines. The sample dates fall under [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/) according to the [Wikinews copyright policy](https://en.wikinews.org/wiki/Wikinews:Copyright). Every row of [headlines.js](docs/headlines.js) contains the page ID, publication date, derived topic and original title. The dashboard and exported CSV link to each source via `https://en.wikinews.org/?curid=PAGE_ID`. The article history lists its contributors.

[archive.py](archive.py) samples the first three batches of 500 pages in descending order of membership timestamp in the Economy and business category. The membership timestamp is used for collection only. The publication date comes from a single unambiguous date category attached to the article. Selection keeps published main-namespace articles dated 2008–2010, skips news briefs and removes duplicate normalized titles. It does not claim exhaustive coverage.

The single topic assigned to each story follows the first matching tag group in this order — Markets, Energy, Jobs, Transport, Technology and Policy. Remaining stories are assigned Business. These groupings, predictions, charts and review flags were added for this project.

## Typeface

[Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) is distributed with its [SIL Open Font License](docs/fonts/OFL.txt).
