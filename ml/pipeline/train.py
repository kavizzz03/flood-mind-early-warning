import pandas as pd
import joblib

from xgboost import XGBRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

from preprocess import prepare_data

df = pd.read_csv(
    "data/river_data.csv"
)

df = prepare_data(df)

FORECAST_STEPS = 16

df["target"] = (
    df.groupby("station")
      ["current_level_m"]
      .shift(-FORECAST_STEPS)
)

features = [
    "current_level_m",
    "previous_level_m",
    "water_change",
    "rainfall_mm",
    "rain_24h",
    "rain_48h",
    "level_lag_1",
    "level_lag_2",
    "level_lag_4",
    "level_lag_8",
    "rain_lag_1",
    "rain_lag_2",
    "rain_lag_4"
]

df = df.dropna()

X = df[features]
y = df["target"]

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    shuffle=False
)

model = XGBRegressor(
    n_estimators=1000,
    learning_rate=0.02,
    max_depth=8,
    subsample=0.8,
    colsample_bytree=0.8,
    random_state=42
)

model.fit(X_train, y_train)

pred = model.predict(X_test)

mae = mean_absolute_error(
    y_test,
    pred
)

print("MAE:", mae)

joblib.dump(
    model,
    "models/xgb_model.pkl"
)

print("Model Saved")