import serial
import requests
import time
import socket
import threading
import mysql.connector
from mysql.connector import pooling
from datetime import datetime
import sys
import subprocess
import os

SERIAL_PORT = 'COM5'
BAUD_RATE = 9600

# Database Configuration
DB_CONFIG = {
    'host': '127.0.0.1',
    'user': 'root',
    'password': '',
    'database': 'floodmind kelani'
}

# Connection pool to safely share DB connections across threads
db_pool = pooling.MySQLConnectionPool(
    pool_name="floodmind_pool",
    pool_size=10,
    pool_reset_session=True,
    **DB_CONFIG
)

automation_enabled = True
evaluation_interval = 600
last_global_evaluation = 0
serial_lock = threading.Lock()

# ML execution debouncing locks
ml_execution_lock = threading.Lock()
ml_debounce_timer = None

print("[*] Initializing FloodMind Advanced Matrix Engine...")

ser = None
for attempt in range(1, 6):
    try:
        ser = serial.Serial(SERIAL_PORT, BAUD_RATE, timeout=1)
        time.sleep(2)
        print(f"[+] Serial Matrix Lock Confirmed on {SERIAL_PORT}")
        break
    except serial.SerialException as e:
        print(f"[-] Serial Lock Attempt {attempt}/5 Failed: {e}")
        time.sleep(2)

if not ser or not ser.is_open:
    print("[-] Critical Serial Failure: Port unavailable. Exiting startup process.")
    exit(1)

def send_arduino_command(cmd):
    """Thread-safe write to Arduino serial buffer."""
    with serial_lock:
        try:
            if ser and ser.is_open:
                ser.write((cmd + "\n").encode('utf-8'))
                print(f"[HARDWARE LINK OUT] -> {cmd}")
            else:
                print(f"[-] Write Error: Port not open to send command: {cmd}")
        except Exception as e:
            print(f"[-] Write Error: {e}")

def get_station_coords(station_id):
    """Fetch station coordinates and threshold levels safely using connection pooling."""
    db = None
    try:
        db = db_pool.get_connection()
        with db.cursor(dictionary=True) as cursor:
            query = "SELECT latitude, longitude, minor_flood_m, major_flood_m, critical_flood_m FROM stations WHERE id = %s"
            cursor.execute(query, (station_id,))
            result = cursor.fetchone()
        return result
    except Exception as e:
        print(f"[-] DB Station Fetch Error: {e}")
        return None
    finally:
        if db and db.is_connected():
            db.close()

def fetch_weather_data(lat, lon):
    """Fetch live weather metrics from Open-Meteo API with strict timeout."""
    try:
        url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,rain"
        response = requests.get(url, timeout=4)
        if response.status_code == 200:
            data = response.json().get('current', {})
            return {
                'temp': data.get('temperature_2m'),
                'humidity': data.get('relative_humidity_2m'),
                'rain': data.get('rain')
            }
    except requests.RequestException as e:
        print(f"[-] Weather API Timeout/Error: {e}")
    return {'temp': None, 'humidity': None, 'rain': None}

def determine_alert_status(depth_m, minor, major, critical):
    if depth_m >= critical:
        return "CRITICAL"
    elif depth_m >= major:
        return "MAJOR FLOOD"
    elif depth_m >= minor:
        return "MINOR FLOOD"
    return "NORMAL"

def trigger_ml_forecaster():
    """Executes the 4-day ML forecast model script once in a non-blocking subprocess."""
    try:
        script_path = os.path.join("src", "forecast_4days.py")
        print(f"[+] Triggering ML Forecasting Pipeline ({script_path})...")
        result = subprocess.run(
            [sys.executable, script_path], 
            capture_output=True, 
            text=True, 
            timeout=60
        )
        if result.returncode == 0:
            print("[+] ML Forecast Pipeline Completed Successfully.")
            if result.stdout:
                print(f"[ML OUTPUT]\n{result.stdout}")
        else:
            print(f"[-] ML Forecast Pipeline Failed with Code {result.returncode}:")
            if result.stderr:
                print(f"[ML ERROR]\n{result.stderr}")
    except subprocess.TimeoutExpired:
        print("[-] ML Forecast Pipeline Execution Timed Out (>60s).")
    except Exception as err:
        print(f"[-] Execution Error triggering forecast_4days.py: {err}")

def schedule_single_ml_run(delay=3.0):
    """Debounce helper: Ensures ML forecaster is run only once per polling batch."""
    global ml_debounce_timer
    with ml_execution_lock:
        if ml_debounce_timer is not None:
            ml_debounce_timer.cancel()
        ml_debounce_timer = threading.Timer(delay, trigger_ml_forecaster)
        ml_debounce_timer.daemon = True
        ml_debounce_timer.start()

def process_and_store_data(station_id, level_m):
    """Worker task run in background thread for API fetch and DB logging."""
    st_info = get_station_coords(station_id)
    if not st_info:
        print(f"[-] Station {station_id} not found in database.")
        return

    scaled_depth_m = max(0.0, round(level_m, 2))

    alert_status = determine_alert_status(
        scaled_depth_m,
        st_info['minor_flood_m'],
        st_info['major_flood_m'],
        st_info['critical_flood_m']
    )

    weather = fetch_weather_data(st_info['latitude'], st_info['longitude'])

    db = None
    try:
        db = db_pool.get_connection()
        with db.cursor() as cursor:
            sql = """
                INSERT INTO water_level_logs 
                (station_id, raw_sensor_cm, scaled_depth_meters, alert_status, temperature, humidity, rainfall, recorded_at) 
                VALUES (%s, %s, %s, %s, %s, %s, %s, NOW())
            """
            vals = (station_id, level_m, scaled_depth_m, alert_status, weather['temp'], weather['humidity'], weather['rain'])
            cursor.execute(sql, vals)
            db.commit()

        print(f"[+] LOG SAVED | Stn: {station_id} | Depth: {scaled_depth_m}m | Alert: {alert_status} | Temp: {weather['temp']}°C | Rain: {weather['rain']}mm")

        # Schedule single ML run instead of spawning multiple threads instantly
        schedule_single_ml_run(delay=3.0)

    except Exception as e:
        print(f"[-] Database Insert Error: {e}")
    finally:
        if db and db.is_connected():
            db.close()

# Client thread handler for incoming PHP gateway sockets
def handle_socket_client(conn, addr):
    global automation_enabled, evaluation_interval
    try:
        conn.settimeout(3.0)
        raw_data = conn.recv(1024).decode('utf-8').strip()
        if not raw_data:
            conn.close()
            return

        response_msg = "ACK"
        if raw_data == "POLL_ALL":
            send_arduino_command("POLL_ALL")
            response_msg = "Instruction routed: Polling all nodes."
        elif raw_data == "TOGGLE_AUTO":
            automation_enabled = not automation_enabled
            status_str = "ENABLED" if automation_enabled else "DISABLED"
            response_msg = f"Automation tracking set to {status_str}"
        elif raw_data.startswith("SET_INTERVAL:"):
            seconds = int(raw_data.split(":")[1])
            evaluation_interval = seconds
            response_msg = f"System base interval shifted to {evaluation_interval}s"
        elif raw_data.startswith("POLL_STATION:"):
            s_id = raw_data.split(":")[1]
            send_arduino_command(f"POLL_STATION:{s_id}")
            response_msg = f"Instruction routed: Polling Node ID {s_id}"

        conn.sendall((response_msg + "\n").encode('utf-8'))
    except Exception as e:
        print(f"[-] Socket Handling Exception: {e}")
    finally:
        conn.close()

# TCP Socket Listener Thread
def socket_server_loop():
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        server.bind(('127.0.0.1', 65432))
        server.listen(10)
        print("[+] TCP Socket Server Listening on Port 65432...")
    except Exception as e:
        print(f"[-] Socket Bind Error: {e}")
        return

    while True:
        try:
            conn, addr = server.accept()
            client_thread = threading.Thread(target=handle_socket_client, args=(conn, addr), daemon=True)
            client_thread.start()
        except Exception as e:
            print(f"[-] Socket Server Error: {e}")

# Cron & System Automation Loop
def matrix_scheduler_loop():
    global last_global_evaluation, automation_enabled, evaluation_interval
    while True:
        current_time = time.time()
        db = None
        try:
            db = db_pool.get_connection()
            now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            
            with db.cursor(dictionary=True) as cursor:
                cursor.execute("SELECT * FROM scheduled_jobs WHERE target_execution <= %s AND is_executed = 0", (now_str,))
                pending_jobs = cursor.fetchall()

            for job in pending_jobs:
                with db.cursor() as update_cursor:
                    update_cursor.execute("UPDATE scheduled_jobs SET is_executed = 1 WHERE id = %s", (job['id'],))
                    db.commit()

                for s_id in job['station_ids'].split(','):
                    clean_id = s_id.strip()
                    if clean_id:
                        send_arduino_command(f"POLL_STATION:{clean_id}")
                        time.sleep(2.5)

        except Exception as e:
            print(f"[-] Cron Loop Error: {e}")
        finally:
            if db and db.is_connected():
                db.close()

        if automation_enabled and (current_time - last_global_evaluation >= evaluation_interval):
            send_arduino_command("POLL_ALL")
            last_global_evaluation = current_time

        time.sleep(2)

# Start Background Service Threads
threading.Thread(target=socket_server_loop, daemon=True).start()
threading.Thread(target=matrix_scheduler_loop, daemon=True).start()

print("[+] Core Services Engine Active. Streaming Serial Ingestion...")

# Main Loop: Serial Data Ingestion
while True:
    try:
        if ser and ser.is_open and ser.in_waiting > 0:
            raw_line = ser.readline().decode('utf-8', errors='ignore').strip()
            if "DATA:STATION=" in raw_line:
                try:
                    parts = raw_line.split(",")
                    station_id = int(parts[0].split("=")[1])
                    water_level = float(parts[1].split("=")[1])

                    print(f"[INCOMING PACKET] Station {station_id} -> {water_level} m")
                    
                    processing_thread = threading.Thread(
                        target=process_and_store_data, 
                        args=(station_id, water_level), 
                        daemon=True
                    )
                    processing_thread.start()
                    
                except Exception as inner:
                    print(f"[-] Ingestion Parse Crash: {inner}")
        time.sleep(0.02)
    except KeyboardInterrupt:
        print("\n[-] Shutting down Core Ingestion Engine safely...")
        if ser and ser.is_open:
            ser.close()
        break
    except Exception as sys_err:
        print(f"[-] Critical Serial Loop Failure: {sys_err}")
        time.sleep(1)