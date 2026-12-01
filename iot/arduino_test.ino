#include <Arduino.h>
#include <LiquidCrystal.h>

// LCD Mapping: RS=A0, E=A1, D4=A2, D5=A3, D6=A4, D7=A5
LiquidCrystal lcd(A0, A1, A2, A3, A4, A5);

const int NUM_STATIONS = 7;

// Pin Map for 7 Ultrasonic Sensors & Status LEDs
const int trigPins[NUM_STATIONS]   = {2,  4,  6,  8, 10, 12, 14};
const int echoPins[NUM_STATIONS]   = {3,  5,  7,  9, 11, 13, 15};
const int statusPins[NUM_STATIONS] = {22, 23, 24, 25, 26, 27, 28};

// Total height from riverbed to sensor (in cm/m mapping scale) for each station
const float sensorHeights[NUM_STATIONS] = {22.52, 22.47, 21.99, 22.00, 22.00, 22.00, 22.00};

String inputBuffer = "";
unsigned long systemStartTime = 0;
bool isSystemIdle = true;

float readUltrasonic(int index) {
  digitalWrite(trigPins[index], LOW);
  delayMicroseconds(2);
  digitalWrite(trigPins[index], HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPins[index], LOW);

  // 30ms timeout
  long duration = pulseIn(echoPins[index], HIGH, 30000);
  if (duration == 0) return -1.0; // Sensor timeout / Disconnected

  // Raw distance from sensor to water surface
  float rawDistanceCm = (duration * 0.0343) / 2.0;
  
  // Calculate actual water level (Total depth - Empty space)
  float waterLevel = sensorHeights[index] - rawDistanceCm; 

  // Prevent negative water levels if the sensor reads slightly deeper than the calibrated bed
  if (waterLevel < 0.0) {
    waterLevel = 0.0;
  }

  return waterLevel;
}

void displayWelcomeScreen() {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("FloodMind Kelani");
  lcd.setCursor(0, 1);
  lcd.print("Automation System");
  delay(2500);

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Flood Detection");
  lcd.setCursor(0, 1);
  lcd.print("& Alert System");
  delay(2500);
}

void showOnLCD(int stationNum, float levelMeters) {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("STATION #");
  lcd.print(stationNum);

  lcd.setCursor(0, 1);
  if (levelMeters < 0) {
    lcd.print("STATUS: NO ECHO");
  } else {
    lcd.print("LEVEL: ");
    lcd.print(levelMeters, 2);
    lcd.print(" m");
  }
}

void showSummaryScreen(float totalSum, int validCount) {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("READING SUMMARY");

  lcd.setCursor(0, 1);
  if (validCount > 0) {
    float avg = totalSum / validCount;
    lcd.print("AVG: ");
    lcd.print(avg, 2);
    lcd.print("m (");
    lcd.print(validCount);
    lcd.print("/");
    lcd.print(NUM_STATIONS);
    lcd.print(")");
  } else {
    lcd.print("ALL SENSORS ERR");
  }
  delay(3500);
}

void updateIdleLiveTime() {
  static unsigned long lastUpdate = 0;
  if (millis() - lastUpdate >= 1000) {
    lastUpdate = millis();

    unsigned long elapsedSeconds = (millis() - systemStartTime) / 1000;
    unsigned long hours = elapsedSeconds / 3600;
    unsigned long minutes = (elapsedSeconds % 3600) / 60;
    unsigned long seconds = elapsedSeconds % 60;

    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("SYSTEM LIVE [*]");
    
    lcd.setCursor(0, 1);
    lcd.print("UPTIME: ");
    if (hours < 10) lcd.print("0");
    lcd.print(hours);
    lcd.print(":");
    if (minutes < 10) lcd.print("0");
    lcd.print(minutes);
    lcd.print(":");
    if (seconds < 10) lcd.print("0");
    lcd.print(seconds);
  }
}

float pollSingleStation(int stationId, bool isSequential = false) {
  isSystemIdle = false;
  int index = stationId - 1;
  if (index < 0 || index >= NUM_STATIONS) return -1.0;

  digitalWrite(statusPins[index], HIGH);
  float levelMeters = readUltrasonic(index);
  digitalWrite(statusPins[index], LOW);

  // Send packet to Python
  if (levelMeters < 0) {
    Serial.print("DATA:STATION=");
    Serial.print(stationId);
    Serial.println(",LEVEL=-1.0");
  } else {
    Serial.print("DATA:STATION=");
    Serial.print(stationId);
    Serial.print(",LEVEL=");
    Serial.println(levelMeters, 2);
  }

  showOnLCD(stationId, levelMeters);

  if (isSequential) {
    delay(2000);
  }

  return levelMeters;
}

void pollAllStations() {
  isSystemIdle = false;
  float totalDistance = 0.0;
  int validCount = 0;

  for (int i = 0; i < NUM_STATIONS; i++) {
    float dist = pollSingleStation(i + 1, true);
    if (dist >= 0) {
      totalDistance += dist;
      validCount++;
    }
  }

  showSummaryScreen(totalDistance, validCount);
  isSystemIdle = true;
}

void handleCommand(String cmd) {
  cmd.trim();

  if (cmd == "POLL_ALL") {
    pollAllStations();
  } 
  else if (cmd.startsWith("POLL_STATION:")) {
    int stationId = cmd.substring(13).toInt();
    pollSingleStation(stationId, false);
    delay(2000);
    isSystemIdle = true;
  }
}

void setup() {
  Serial.begin(9600);
  inputBuffer.reserve(64);

  for (int i = 0; i < NUM_STATIONS; i++) {
    pinMode(trigPins[i], OUTPUT);
    pinMode(echoPins[i], INPUT);
    pinMode(statusPins[i], OUTPUT);
    digitalWrite(statusPins[i], LOW);
    digitalWrite(trigPins[i], LOW);
  }

  lcd.begin(16, 2);
  displayWelcomeScreen();

  systemStartTime = millis();
  isSystemIdle = true;

  Serial.println("==========================================");
  Serial.println("[SYSTEM] FloodMind Hardware Ingestion Engine");
  Serial.println("==========================================");
}

void loop() {
  while (Serial.available() > 0) {
    char inChar = (char)Serial.read();
    if (inChar == '\n' || inChar == '\r') {
      if (inputBuffer.length() > 0) {
        handleCommand(inputBuffer);
        inputBuffer = "";
      }
    } else {
      if (inputBuffer.length() < 60) {
        inputBuffer += inChar;
      }
    }
  }

  if (isSystemIdle) {
    updateIdleLiveTime();
  }
}