import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.multioutput import MultiOutputRegressor
from sklearn.metrics import mean_absolute_error
import joblib

# Load dataset
df = pd.read_csv("water_levels.csv")

# Input features
X = df[
    [
        "current_level",
        "previous_level",
        "rain_today",
        "rain_day1",
        "rain_day2",
        "rain_day3",
        "rain_day4"
    ]
]

# Outputs
Y = df[
    [
        "target_day1",
        "target_day2",
        "target_day3",
        "target_day4"
    ]
]

# Split data
X_train, X_test, Y_train, Y_test = train_test_split(
    X, Y,
    test_size=0.2,
    random_state=42
)

# Model
model = MultiOutputRegressor(
    RandomForestRegressor(
        n_estimators=300,
        random_state=42
    )
)

# Train
model.fit(X_train, Y_train)

# Predict
predictions = model.predict(X_test)

# Accuracy
mae = mean_absolute_error(Y_test, predictions)

print("MAE:", mae)

# Save model
joblib.dump(model, "flood_model.pkl")

print("Model saved!")