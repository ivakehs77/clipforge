import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import GroupShuffleSplit

df = pd.read_csv("data/features.csv")
FEATURES = ["position", "loud_mean", "loud_max", "loud_std",
            "loud_z", "spikes", "change_prev"]
print(f"Dataset: {len(df)} rows from {df.video_id.nunique()} videos\n")

# Split by video: model never sees the test videos during training
split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
train_idx, test_idx = next(split.split(df, groups=df.video_id))
train, test = df.iloc[train_idx], df.iloc[test_idx].copy()
print(f"Training on {train.video_id.nunique()} videos, testing on {test.video_id.nunique()}\n")

# Train the model
model = GradientBoostingRegressor(n_estimators=300, max_depth=3,
                                  learning_rate=0.05, random_state=42)
model.fit(train[FEATURES], train["label"])

# Make predictions on the unseen videos
test["model"] = model.predict(test[FEATURES])
test["loudest"] = test["loud_z"]
test["random"] = np.random.default_rng(0).random(len(test))


def hit_rate(column):
    # For each video: of the 5 moments picked, how many are in the real top 10?
    scores = []
    for _, video in test.groupby("video_id"):
        real_top = set(video.nlargest(10, "label")["section"])
        picked = video.nlargest(5, column)["section"]
        scores.append(np.mean([s in real_top for s in picked]))
    return np.mean(scores) * 100


print("TEST RESULTS (how often picks were real top moments)")
print(f"  Random guessing:   {hit_rate('random'):.1f}%")
print(f"  Just pick loudest: {hit_rate('loudest'):.1f}%")
print(f"  YOUR MODEL:        {hit_rate('model'):.1f}%\n")

print("What the model thinks matters most:")
for name, score in sorted(zip(FEATURES, model.feature_importances_),
                          key=lambda x: -x[1]):
    print(f"  {name:12} {score:.2f}")

joblib.dump(model, "data/highlight_model.pkl")
print("\nModel saved to data/highlight_model.pkl")