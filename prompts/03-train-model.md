# 03 Train and evaluate the highlight model

**MVC part:** Model (offline training). **Became:** `training/train_model_v2.py`, `models/highlight_model_final.pkl`.

## Context
`CLAUDE.md`, the two CSV files from prompt 02.

## Stage 1, plan (no code)
```text
You are a senior ML engineer. Plan a script that compares feature sets for predicting the
Most Replayed value of each section, fairly, on videos the model has never seen.
Output only signatures and one line docstrings.
```

Plan we used:
```text
hit_rate(data, column) -> float      "Share of the top 5 sections per video that are in the real top 10."
new_model() -> GradientBoostingRegressor   "300 trees, depth 3, learning rate 0.05."
evaluate(features, name) -> None     "5 fold GroupKFold by video, print the hit rate."
(script) compares random, loudest, sound only, sound + speech, position only, and
content only (no position), then saves {"model": ..., "features": [...]} for the final one.
```

## Stage 2, implement
```text
Implement it. Split folds by video (GroupKFold), never by row, so one video is never in both
train and test. Save the final model without the position feature, so it judges moments by
what happens in them, not by where they are in the video.
```

## Verify
| Method | Hit rate |
|---|---|
| Random | 10.3% |
| Loudest | 13.0% |
| Sound + speech | 27.2% |
| **Final: content only** | **26.8%** |

`joblib.load("models/highlight_model_final.pkl")` gives a dict with `model` and the 12 `features`.

## From the real session
Done before the session (see prompt 02). Its numbers are in `CLAUDE.md` and were the starting context for every later prompt.
