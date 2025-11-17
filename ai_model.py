import os
import numpy as np
import joblib
from sklearn.tree import DecisionTreeClassifier

class HealthAIModel:
    def __init__(self):
        self.model_path = "health_model.pkl"
        self.model = None
        if os.path.exists(self.model_path):
            self.load_model()
        else:
            raise FileNotFoundError("health_model.pkl not found. Please train and save it first.")

    def load_model(self):
        self.model = joblib.load(self.model_path)

    def predict(self, heart_rate, temperature, age=25):
        if not self.model:
            self.load_model()

        features = np.array([[heart_rate, temperature, age]])
        prediction = self.model.predict(features)[0]
        proba = self.model.predict_proba(features)[0]
        alert_msg = self._alert_message(heart_rate, temperature)
        return {
            "is_abnormal": int(prediction),
            "confidence": float(max(proba)),
            "alert_message": alert_msg,
            "heart_rate": heart_rate,
            "temperature": temperature
        }

    def _alert_message(self, hr, temp):
        alerts = []
        if hr > 160:
            alerts.append(f"High heart rate ({hr} BPM)")
        elif hr < 50:
            alerts.append(f"Low heart rate ({hr} BPM)")
        if temp > 38.5:
            alerts.append(f"High temperature ({temp} °C)")
        elif temp < 36:
            alerts.append(f"Low temperature ({temp} °C)")
        return " | ".join(alerts) if alerts else "Normal readings"
