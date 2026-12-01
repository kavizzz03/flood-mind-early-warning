from database import get_connection

def save_prediction(
        station_id,
        prediction_date,
        prediction_day,
        water_level,
        rainfall,
        flood_status):

    conn = get_connection()
    cursor = conn.cursor()

    # Using an upsert command to safely update values if the log record combination already exists
    sql = """
    INSERT INTO future_predictions
    (
        station_id,
        prediction_date,
        prediction_day,
        predicted_water_level,
        predicted_rainfall,
        flood_status
    )
    VALUES
    (
        %s, %s, %s, %s, %s, %s
    )
    ON DUPLICATE KEY UPDATE
        predicted_water_level = VALUES(predicted_water_level),
        predicted_rainfall = VALUES(predicted_rainfall),
        flood_status = VALUES(flood_status);
    """

    cursor.execute(
        sql,
        (
            station_id,
            prediction_date,
            prediction_day,
            water_level,
            rainfall,
            flood_status
        )
    )

    conn.commit()

    cursor.close()
    conn.close()