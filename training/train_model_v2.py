import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import GroupKFold

# Combine sound and speech features
sound = pd.read_csv("data/features.csv")
speech = pd.read_csv("data/speech_features.csv")
df = sound.merge(speech, on=["video_id", "section"])
df = df.sort_values(["video_id", "section"]).reset_index(drop=True)
print(f"Dataset: {len(df)} rows from {df.video_id.nunique()} videos\n")

SOUND = ["position", "loud_mean", "loud_max", "loud_std",
         "loud_z", "spikes", "change_prev"]
SPEECH = ["words_per_sec", "talk_z", "hype", "laugh", "exclaim", "speech_ratio"]

# Context: what happens just before and just after each moment
CONTEXT = []
for col in ["loud_z", "talk_z", "hype"]:
    group = df.groupby("video_id")[col]
    df[col + "_before"] = group.shift(1).fillna(0)
    df[col + "_after"] = group.shift(-1).fillna(0)
    CONTEXT += [col + "_before", col + "_after"]


def hit_rate(data, column):
    # For each video: of the 5 moments picked, how many are in the real top 10?
    scores = []
    for _, video in data.groupby("video_id"):
        real_top = set(video.nlargest(10, "label")["section"])
        picked = video.nlargest(5, column)["section"]
        scores.append(np.mean([s in real_top for s in picked]))
    return np.mean(scores) * 100


def new_model():
    return GradientBoostingRegressor(n_estimators=300, max_depth=3,
                                     learning_rate=0.05, random_state=42)


def evaluate(features, name):
    # Test 5 times, each time on a different group of unseen videos
    scores = []
    for train_idx, test_idx in GroupKFold(n_splits=5).split(df, groups=df.video_id):
        train, test = df.iloc[train_idx], df.iloc[test_idx].copy()
        model = new_model()
        model.fit(train[features], train["label"])
        test["pred"] = model.predict(test[features])
        scores.append(hit_rate(test, "pred"))
    print(f"  {name:30} {np.mean(scores):.1f}%")


df["random"] = np.random.default_rng(0).random(len(df))
print("TEST RESULTS (how often picks were real top moments)")
print(f"  {'Random guessing':30} {hit_rate(df, 'random'):.1f}%")
print(f"  {'Just pick loudest':30} {hit_rate(df, 'loud_z'):.1f}%")
evaluate(SOUND, "Model v1: sound only")
evaluate(SOUND + SPEECH, "Model v2: sound + speech")
evaluate(SOUND + SPEECH + CONTEXT, "Model v3: + before/after")
evaluate(["position"], "Position only")
evaluate([f for f in SOUND + SPEECH if f != "position"], "Content only (no position)")

# Train the final model on ALL videos with ALL features
ALL = [f for f in SOUND + SPEECH if f != "position"]
final = new_model()
final.fit(df[ALL], df["label"])
joblib.dump({"model": final, "features": ALL}, "data/highlight_model_final.pkl")

print("\nTop 10 things the model cares about:")
for name, score in sorted(zip(ALL, final.feature_importances_), key=lambda x: -x[1])[:10]:
    print(f"  {name:16} {score:.2f}")
print("\nModel saved to data/highlight_model_v3.pkl")