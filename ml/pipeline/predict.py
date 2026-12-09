import joblib
import pandas as pd

model = joblib.load(
    "models/xgb_model.pkl"
)

current_data = pd.read_csv(
    "current_input.csv"
)

prediction = model.predict(
    current_data
)

print(
    "Predicted Water Level:",
    prediction[0]
)