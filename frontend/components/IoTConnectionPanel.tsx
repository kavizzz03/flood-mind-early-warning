'use client';

import { useMemo, useState } from 'react';
import type { RiverInfo, StationInfo } from '@/lib/types';

type BoardId = 'esp32' | 'arduino_uno';
type SensorId = 'jsn_sr04t' | 'a02yyuw_uart' | 'radar_24ghz' | 'pressure_4_20ma';
type CodeTab = 'esp32' | 'arduino' | 'csharp';

interface IoTConnectionPanelProps {
  stations: StationInfo[];
  rivers: RiverInfo[];
  onNotice?: (notice: { text: string; ok: boolean }) => void;
  onReadingSaved?: () => Promise<void> | void;
}

interface PinConnection {
  boardPin: string;
  sensorPin: string;
  signal: string;
  color: string;
  hex: string;
  note: string;
}

interface SensorMeta {
  id: SensorId;
  name: string;
  shortName: string;
  tier: string;
  tierCls: string;
  rangeLabel: string;
  accuracy: string;
  voltage: string;
  protocol: string;
  mode: 'distance_down' | 'pressure_depth';
  summary: string;
  pros: string[];
}

const SENSORS: SensorMeta[] = [
  {
    id: 'jsn_sr04t',
    name: 'JSN-SR04T / HC-SR04 Waterproof Ultrasonic',
    shortName: 'JSN-SR04T Ultrasonic',
    tier: 'Standard Prototype',
    tierCls: 'bg-sky-50 text-sky-700 border-sky-200',
    rangeLabel: '0.25 m – 4.5 m',
    accuracy: '±1.0 cm',
    voltage: '5V DC',
    protocol: 'TRIG / ECHO Pulse',
    mode: 'distance_down',
    summary: 'Low-cost waterproof ultrasonic transducer mounted under bridges facing down toward the river surface.',
    pros: ['IP67 waterproof probe', 'Easy Arduino & ESP32 wiring', 'Ideal for bench & shallow gauges'],
  },
  {
    id: 'a02yyuw_uart',
    name: 'A02YYUW IP67 UART Ultrasonic Sensor',
    shortName: 'A02YYUW UART',
    tier: 'Upgraded Ultrasonic',
    tierCls: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    rangeLabel: '0.03 m – 4.5 m',
    accuracy: '±0.5 cm',
    voltage: '3.3V – 5V DC',
    protocol: 'UART Serial (9600 bps)',
    mode: 'distance_down',
    summary: 'Factory-calibrated sealed ultrasonic gauge with 3 cm minimal blind zone and onboard temperature compensation.',
    pros: ['Built-in checksum & filtering', 'No voltage divider needed on ESP32', 'Tiny 3 cm blind zone'],
  },
  {
    id: 'radar_24ghz',
    name: '24GHz / 60GHz Non-Contact Hydro Radar (RS485)',
    shortName: '24GHz Radar (RS485)',
    tier: 'High-Power Flood Grade',
    tierCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    rangeLabel: '0.10 m – 30.0 m',
    accuracy: '±2.0 mm',
    voltage: '12V DC (+ MAX485)',
    protocol: 'RS485 Modbus RTU',
    mode: 'distance_down',
    summary: 'Millimeter-wave non-contact radar immune to monsoon rain, mist, wind, debris, and floating vegetation.',
    pros: ['30 m bridge clearance range', '±2 mm accuracy in heavy storms', 'Zero contact with flood debris'],
  },
  {
    id: 'pressure_4_20ma',
    name: '4–20 mA Submersible Hydrostatic Pressure (ADS1115)',
    shortName: '4–20 mA Pressure',
    tier: 'Industrial Irrigation Grade',
    tierCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rangeLabel: '0.0 m – 20.0 m depth',
    accuracy: '±0.25% FS',
    voltage: '12V–24V Loop (+ ADS1115)',
    protocol: 'I2C 16-bit ADC (0x48)',
    mode: 'pressure_depth',
    summary: 'Submerged stainless-steel pressure probe measuring water column height directly from the riverbed zero datum.',
    pros: ['Direct submerged depth reading', 'Unaffected by bridge vibration', '16-bit ADS1115 precision'],
  },
];

function getPinConnections(board: BoardId, sensor: SensorId): PinConnection[] {
  const isEsp = board === 'esp32';
  if (sensor === 'jsn_sr04t') {
    return [
      {
        boardPin: isEsp ? 'VIN (5V)' : '5V',
        sensorPin: 'VCC (5V)',
        signal: 'Power +5V',
        color: 'Red',
        hex: '#EF4444',
        note: 'Clean 5V supply to ultrasonic driver board',
      },
      {
        boardPin: 'GND',
        sensorPin: 'GND',
        signal: 'Common Ground',
        color: 'Black',
        hex: '#334155',
        note: 'Shared ground reference',
      },
      {
        boardPin: isEsp ? 'GPIO 5' : 'D9',
        sensorPin: 'TRIG',
        signal: 'Trigger Pulse (10µs)',
        color: 'Cyan',
        hex: '#06B6D4',
        note: 'Digital output initiating ultrasonic burst',
      },
      {
        boardPin: isEsp ? 'GPIO 18' : 'D10',
        sensorPin: 'ECHO',
        signal: 'Echo Return',
        color: 'Amber',
        hex: '#F59E0B',
        note: isEsp ? 'Use 1kΩ / 2kΩ voltage divider (5V -> 3.3V safe!)' : 'Direct 5V digital input on Uno',
      },
      {
        boardPin: isEsp ? 'GPIO 4' : 'D2',
        sensorPin: 'DHT22 DATA',
        signal: 'Temp / Humidity (Opt)',
        color: 'Emerald',
        hex: '#10B981',
        note: 'Optional 10kΩ pull-up for local weather telemetry',
      },
    ];
  }
  if (sensor === 'a02yyuw_uart') {
    return [
      {
        boardPin: isEsp ? '3V3' : '5V',
        sensorPin: 'VCC (Red)',
        signal: 'Power Supply',
        color: 'Red',
        hex: '#EF4444',
        note: 'A02YYUW supports 3.3V–5V natively',
      },
      {
        boardPin: 'GND',
        sensorPin: 'GND (Black)',
        signal: 'Common Ground',
        color: 'Black',
        hex: '#334155',
        note: 'Shared ground reference',
      },
      {
        boardPin: isEsp ? 'GPIO 16 (RX2)' : 'D10 (SoftRX)',
        sensorPin: 'TX (Green)',
        signal: 'UART Sensor TX -> RX',
        color: 'Cyan',
        hex: '#06B6D4',
        note: '9600 bps 4-byte binary distance frame (0xFF)',
      },
      {
        boardPin: isEsp ? 'GPIO 17 (TX2)' : 'D11 (SoftTX)',
        sensorPin: 'RX (Yellow)',
        signal: 'Mode Select (High=Processed)',
        color: 'Amber',
        hex: '#F59E0B',
        note: 'Leave HIGH/floating for internal noise-filtered reading',
      },
    ];
  }
  if (sensor === 'radar_24ghz') {
    return [
      {
        boardPin: '12V Solar / PSU',
        sensorPin: 'Radar V+ / V-',
        signal: '12V DC Industrial Rail',
        color: 'Red',
        hex: '#EF4444',
        note: 'Buck converter steps 12V -> 5V for MCU; share GND',
      },
      {
        boardPin: 'GND',
        sensorPin: 'MAX485 GND',
        signal: 'Common Ground',
        color: 'Black',
        hex: '#334155',
        note: 'Tie 12V GND, MAX485 GND, and MCU GND together',
      },
      {
        boardPin: isEsp ? 'GPIO 16 (RX2)' : 'D10 (SoftRX)',
        sensorPin: 'MAX485 RO',
        signal: 'Modbus RX',
        color: 'Cyan',
        hex: '#06B6D4',
        note: 'Receives millimeter distance register from RS485 A/B',
      },
      {
        boardPin: isEsp ? 'GPIO 17 (TX2)' : 'D11 (SoftTX)',
        sensorPin: 'MAX485 DI',
        signal: 'Modbus TX',
        color: 'Amber',
        hex: '#F59E0B',
        note: 'Sends Modbus RTU read-holding-registers query',
      },
      {
        boardPin: isEsp ? 'GPIO 4' : 'D8',
        sensorPin: 'MAX485 DE + RE',
        signal: 'RS485 Direction Control',
        color: 'Violet',
        hex: '#8B5CF6',
        note: 'HIGH = Transmit query, LOW = Receive radar frame',
      },
    ];
  }
  return [
    {
      boardPin: isEsp ? '3V3' : '5V',
      sensorPin: 'ADS1115 VDD',
      signal: 'ADC Logic Power',
      color: 'Red',
      hex: '#EF4444',
      note: '12V–24V loop powers probe across 150Ω precision shunt',
    },
    {
      boardPin: 'GND',
      sensorPin: 'ADS1115 GND',
      signal: 'Common Ground',
      color: 'Black',
      hex: '#334155',
      note: 'Reference ground for 0.6V–3.0V shunt voltage drop',
    },
    {
      boardPin: isEsp ? 'GPIO 21 (SDA)' : 'A4 (SDA)',
      sensorPin: 'ADS1115 SDA',
      signal: 'I2C Data',
      color: 'Cyan',
      hex: '#06B6D4',
      note: '16-bit precision I2C bus (Address 0x48)',
    },
    {
      boardPin: isEsp ? 'GPIO 22 (SCL)' : 'A5 (SCL)',
      sensorPin: 'ADS1115 SCL',
      signal: 'I2C Clock',
      color: 'Amber',
      hex: '#F59E0B',
      note: '100 kHz / 400 kHz I2C clock line',
    },
    {
      boardPin: '150Ω Shunt + Probe',
      sensorPin: 'ADS1115 A0',
      signal: '4–20 mA -> 0.6V–3.0V',
      color: 'Emerald',
      hex: '#10B981',
      note: '4 mA = 0.00 m dry datum · 20 mA = Full scale depth',
    },
  ];
}

export default function IoTConnectionPanel({
  stations,
  rivers,
  onNotice,
  onReadingSaved,
}: IoTConnectionPanelProps) {
  const [riverFilter, setRiverFilter] = useState<string>('all');
  const [selectedStationId, setSelectedStationId] = useState<number>(() => stations[0]?.id ?? 1);
  const [board, setBoard] = useState<BoardId>('esp32');
  const [sensor, setSensor] = useState<SensorId>('jsn_sr04t');
  const [codeTab, setCodeTab] = useState<CodeTab>('esp32');

  // Sensor Calibration & Scaling State
  const [mountHeightCm, setMountHeightCm] = useState<number>(800);
  const [scaleFactor, setScaleFactor] = useState<number>(1.0);
  const [rawSensorCm, setRawSensorCm] = useState<number>(520);
  const [simTempC, setSimTempC] = useState<number>(27.5);
  const [simHumidity, setSimHumidity] = useState<number>(82);
  const [simRainfallMm, setSimRainfallMm] = useState<number>(4.5);
  const [apiEndpoint, setApiEndpoint] = useState<string>('http://127.0.0.1:8000/api/readings');

  // Interactive UI feedback state
  const [copiedCode, setCopiedCode] = useState(false);
  const [savingReading, setSavingReading] = useState(false);
  const [lastSavedResult, setLastSavedResult] = useState<{
    ok: boolean;
    message: string;
    payload: Record<string, unknown>;
  } | null>(null);

  const filteredStations = useMemo(() => {
    if (riverFilter === 'all') return stations;
    return stations.filter((s) => (s.river_key || 'kelani').toLowerCase() === riverFilter);
  }, [stations, riverFilter]);

  const activeStation = useMemo(() => {
    return (
      filteredStations.find((s) => s.id === selectedStationId) ||
      filteredStations[0] ||
      stations[0] || {
        id: 1,
        name: 'Station 1 - Nagalagam Street',
        river_key: 'kelani',
        latitude: '6.95',
        longitude: '79.88',
        alert_flood_m: '1.22',
        minor_flood_m: '1.52',
        major_flood_m: '2.13',
        critical_flood_m: '2.44',
        current_water_level: '0.85',
        alert_status: 'NORMAL',
        recorded_at: null,
      }
    );
  }, [filteredStations, selectedStationId, stations]);

  const sensorMeta = useMemo(() => SENSORS.find((s) => s.id === sensor) || SENSORS[0], [sensor]);
  const pins = useMemo(() => getPinConnections(board, sensor), [board, sensor]);

  // Live Water-Level Scaling Computation (Strictly Non-Negative >= 0.00 m)
  const scaledDepthMeters = useMemo(() => {
    const rawMeters =
      sensorMeta.mode === 'pressure_depth'
        ? (rawSensorCm / 100.0) * scaleFactor
        : ((mountHeightCm - rawSensorCm) / 100.0) * scaleFactor;
    return Math.max(0.0, Math.round(rawMeters * 100) / 100);
  }, [sensorMeta.mode, rawSensorCm, mountHeightCm, scaleFactor]);

  const thresholds = useMemo(() => {
    const alert = parseFloat(activeStation.alert_flood_m || '0') || null;
    const minor = parseFloat(activeStation.minor_flood_m || '4') || 4;
    const major = parseFloat(activeStation.major_flood_m || '6') || 6;
    const critical = parseFloat(activeStation.critical_flood_m || '8') || 8;
    return { alert, minor, major, critical };
  }, [activeStation]);

  const liveSeverity = useMemo(() => {
    if (scaledDepthMeters >= thresholds.critical) {
      return { label: 'CRITICAL FLOOD', cls: 'bg-red-600 text-white border-red-700' };
    }
    if (scaledDepthMeters >= thresholds.major) {
      return { label: 'MAJOR FLOOD', cls: 'bg-rose-600 text-white border-rose-700' };
    }
    if (scaledDepthMeters >= thresholds.minor) {
      return { label: 'MINOR FLOOD', cls: 'bg-amber-500 text-white border-amber-600' };
    }
    if (thresholds.alert !== null && scaledDepthMeters >= thresholds.alert) {
      return { label: 'ALERT LEVEL', cls: 'bg-yellow-500 text-slate-950 border-yellow-600' };
    }
    return { label: 'NORMAL', cls: 'bg-emerald-600 text-white border-emerald-700' };
  }, [scaledDepthMeters, thresholds]);

  // Dynamic Copy-Paste Code Generator (ESP32, Arduino Uno, C# Edge Gateway)
  const generatedCode = useMemo(() => {
    const stId = activeStation.id;
    const stName = activeStation.name;
    const stRiver = (activeStation.river_key || 'kelani').toUpperCase();
    const hMount = mountHeightCm.toFixed(1);
    const kScale = scaleFactor.toFixed(3);
    const isPressure = sensorMeta.mode === 'pressure_depth';

    if (codeTab === 'esp32') {
      const sensorSnippet =
        sensor === 'jsn_sr04t'
          ? `const int TRIG_PIN = 5;
const int ECHO_PIN = 18; // Use 1k/2k voltage divider (5V -> 3.3V safe!)

float readRawSensorCm() {
  float samples[5];
  for (int i = 0; i < 5; i++) {
    digitalWrite(TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH);
    delayMicroseconds(15);
    digitalWrite(TRIG_PIN, LOW);
    long duration = pulseIn(ECHO_PIN, HIGH, 35000);
    samples[i] = (duration > 0) ? (duration * 0.0343f / 2.0f) : MOUNT_HEIGHT_CM;
    delay(60);
  }
  // Median filter removes ripple/raindrop noise
  for (int i = 0; i < 4; i++)
    for (int j = i + 1; j < 5; j++)
      if (samples[j] < samples[i]) { float t = samples[i]; samples[i] = samples[j]; samples[j] = t; }
  return samples[2];
}`
          : sensor === 'a02yyuw_uart'
            ? `// A02YYUW IP67 UART Ultrasonic on ESP32 HardwareSerial2 (RX=16, TX=17)
float readRawSensorCm() {
  while (Serial2.available() > 4) Serial2.read();
  unsigned char data[4] = {0};
  unsigned long start = millis();
  while (millis() - start < 500) {
    if (Serial2.available() >= 4 && Serial2.read() == 0xFF) {
      data[0] = 0xFF;
      for (int i = 1; i < 4; i++) data[i] = Serial2.read();
      int sum = (data[0] + data[1] + data[2]) & 0x00FF;
      if (sum == data[3]) {
        float distMm = (data[1] << 8) + data[2];
        return distMm / 10.0f; // Convert mm -> cm
      }
    }
  }
  return MOUNT_HEIGHT_CM;
}`
            : sensor === 'radar_24ghz'
              ? `// 24GHz Non-Contact Hydro Radar via MAX485 RS485 Modbus RTU (RX=16, TX=17, DE/RE=4)
const int RS485_DIR_PIN = 4;
const uint8_t MODBUS_QUERY[8] = {0x01, 0x03, 0x00, 0x01, 0x00, 0x01, 0xD5, 0xCA};

float readRawSensorCm() {
  digitalWrite(RS485_DIR_PIN, HIGH);
  delay(2);
  Serial2.write(MODBUS_QUERY, sizeof(MODBUS_QUERY));
  Serial2.flush();
  digitalWrite(RS485_DIR_PIN, LOW);

  uint8_t buf[7] = {0};
  unsigned long t0 = millis();
  int idx = 0;
  while (millis() - t0 < 400 && idx < 7) {
    if (Serial2.available()) buf[idx++] = Serial2.read();
  }
  if (idx == 7 && buf[0] == 0x01 && buf[1] == 0x03) {
    uint16_t distMm = ((uint16_t)buf[3] << 8) | buf[4];
    return distMm / 10.0f; // mm -> cm air gap from radar to river surface
  }
  return MOUNT_HEIGHT_CM;
}`
              : `// 4-20 mA Submersible Hydrostatic Pressure Probe via ADS1115 I2C (SDA=21, SCL=22)
#include <Wire.h>
#include <Adafruit_ADS1X15.h>
Adafruit_ADS1115 ads;
const float FULL_SCALE_DEPTH_CM = 2000.0f; // 20.0 m sensor rating
const float SHUNT_OHMS = 150.0f;           // 4mA=0.60V, 20mA=3.00V

float readRawSensorCm() {
  int16_t adc0 = ads.readADC_SingleEnded(0);
  float volts = ads.computeVolts(adc0);
  float mA = (volts / SHUNT_OHMS) * 1000.0f;
  float ratio = constrain((mA - 4.0f) / 16.0f, 0.0f, 1.0f);
  return ratio * FULL_SCALE_DEPTH_CM; // Submerged depth directly in cm
}`;

      const setupSnippet =
        sensor === 'jsn_sr04t'
          ? `  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);`
          : sensor === 'a02yyuw_uart'
            ? `  Serial2.begin(9600, SERIAL_8N1, 16, 17);`
            : sensor === 'radar_24ghz'
              ? `  pinMode(RS485_DIR_PIN, OUTPUT);
  digitalWrite(RS485_DIR_PIN, LOW);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);`
              : `  Wire.begin(21, 22);
  ads.begin(0x48);
  ads.setGain(GAIN_ONE); // +/- 4.096V range`;

      return `/*
 * FloodMind Sri Lanka — ESP32 Live Telemetry Node (Beta / Under Development)
 * Station : #${stId} — ${stName} (${stRiver} Basin)
 * Sensor  : ${sensorMeta.name}
 * Backend : POST ${apiEndpoint}
 */
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* API_URL       = "${apiEndpoint}";

const int   STATION_ID      = ${stId};
const float MOUNT_HEIGHT_CM = ${hMount}f;
const float SCALE_FACTOR    = ${kScale}f;
const unsigned long POST_INTERVAL_MS = 60000; // Upload every 60s

${sensorSnippet}

float computeScaledDepthMeters(float rawCm) {
  float depthM = ${isPressure ? '(rawCm / 100.0f) * SCALE_FACTOR' : '((MOUNT_HEIGHT_CM - rawCm) / 100.0f) * SCALE_FACTOR'};
  // Enforce standard FloodMind non-negative water level floor (>= 0.00 m)
  return (depthM < 0.0f) ? 0.0f : depthM;
}

void setup() {
  Serial.begin(115200);
${setupSnippet}
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\n[FloodMind IoT] WiFi Connected: " + WiFi.localIP().toString());
}

void loop() {
  float rawCm  = readRawSensorCm();
  float depthM = computeScaledDepthMeters(rawCm);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(API_URL);
    http.addHeader("Content-Type", "application/json");

    String json = "{";
    json += "\\"station_id\\":" + String(STATION_ID) + ",";
    json += "\\"raw_sensor_cm\\":" + String(rawCm, 2) + ",";
    json += "\\"scaled_depth_meters\\":" + String(depthM, 2) + ",";
    json += "\\"temperature\\":27.5,";
    json += "\\"humidity\\":82,";
    json += "\\"rainfall\\":0.0";
    json += "}";

    int code = http.POST(json);
    Serial.printf("[Station %d] raw=%.1fcm -> depth=%.2fm | HTTP %d\\n", STATION_ID, rawCm, depthM, code);
    http.end();
  }
  delay(POST_INTERVAL_MS);
}`;
    }

    if (codeTab === 'arduino') {
      const readBody =
        sensor === 'jsn_sr04t'
          ? `const int TRIG_PIN = 9;
const int ECHO_PIN = 10;

float readRawSensorCm() {
  float s[5];
  for (int i = 0; i < 5; i++) {
    digitalWrite(TRIG_PIN, LOW);  delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(15);
    digitalWrite(TRIG_PIN, LOW);
    long dur = pulseIn(ECHO_PIN, HIGH, 35000);
    s[i] = (dur > 0) ? (dur * 0.0343f / 2.0f) : MOUNT_HEIGHT_CM;
    delay(60);
  }
  for (int i = 0; i < 4; i++)
    for (int j = i + 1; j < 5; j++)
      if (s[j] < s[i]) { float t = s[i]; s[i] = s[j]; s[j] = t; }
  return s[2];
}`
          : sensor === 'a02yyuw_uart'
            ? `#include <SoftwareSerial.h>
SoftwareSerial sensorSerial(10, 11); // RX=D10, TX=D11

float readRawSensorCm() {
  unsigned char d[4] = {0};
  unsigned long t0 = millis();
  while (millis() - t0 < 500) {
    if (sensorSerial.available() >= 4 && sensorSerial.read() == 0xFF) {
      d[0] = 0xFF;
      for (int i = 1; i < 4; i++) d[i] = sensorSerial.read();
      if (((d[0] + d[1] + d[2]) & 0xFF) == d[3]) {
        return ((d[1] << 8) + d[2]) / 10.0f;
      }
    }
  }
  return MOUNT_HEIGHT_CM;
}`
            : sensor === 'radar_24ghz'
              ? `#include <SoftwareSerial.h>
SoftwareSerial rs485(10, 11); // RO=D10, DI=D11
const int RS485_DIR = 8;
const byte MODBUS_Q[8] = {0x01, 0x03, 0x00, 0x01, 0x00, 0x01, 0xD5, 0xCA};

float readRawSensorCm() {
  digitalWrite(RS485_DIR, HIGH);
  rs485.write(MODBUS_Q, 8);
  rs485.flush();
  digitalWrite(RS485_DIR, LOW);
  byte b[7] = {0};
  int i = 0; unsigned long t0 = millis();
  while (millis() - t0 < 400 && i < 7) if (rs485.available()) b[i++] = rs485.read();
  if (i == 7 && b[0] == 0x01 && b[1] == 0x03) return (((uint16_t)b[3] << 8) | b[4]) / 10.0f;
  return MOUNT_HEIGHT_CM;
}`
              : `#include <Wire.h>
#include <Adafruit_ADS1X15.h>
Adafruit_ADS1115 ads;

float readRawSensorCm() {
  int16_t adc0 = ads.readADC_SingleEnded(0);
  float volts = ads.computeVolts(adc0);
  float mA = (volts / 150.0f) * 1000.0f;
  float ratio = constrain((mA - 4.0f) / 16.0f, 0.0f, 1.0f);
  return ratio * 2000.0f; // 0..20.0 m submerged depth in cm
}`;

      const initLines =
        sensor === 'jsn_sr04t'
          ? `  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);`
          : sensor === 'a02yyuw_uart'
            ? `  sensorSerial.begin(9600);`
            : sensor === 'radar_24ghz'
              ? `  pinMode(RS485_DIR, OUTPUT);
  digitalWrite(RS485_DIR, LOW);
  rs485.begin(9600);`
              : `  Wire.begin();
  ads.begin(0x48);`;

      return `/*
 * FloodMind Sri Lanka — Arduino Uno R3 Telemetry Sketch (Serial -> C# Gateway)
 * Station : #${stId} — ${stName} (${stRiver} Basin)
 * Sensor  : ${sensorMeta.name}
 * Stream  : JSON frames at 115200 baud (consumed by FloodMind C# Gateway below)
 */
const int   STATION_ID      = ${stId};
const float MOUNT_HEIGHT_CM = ${hMount}f;
const float SCALE_FACTOR    = ${kScale}f;

${readBody}

void setup() {
  Serial.begin(115200);
${initLines}
}

void loop() {
  float rawCm  = readRawSensorCm();
  float depthM = ${isPressure ? '(rawCm / 100.0f) * SCALE_FACTOR' : '((MOUNT_HEIGHT_CM - rawCm) / 100.0f) * SCALE_FACTOR'};
  if (depthM < 0.0f) depthM = 0.0f; // Non-negative river datum floor

  // Emit single-line JSON frame for C# / USB Serial Gateway
  Serial.print("{\\"station_id\\":");        Serial.print(STATION_ID);
  Serial.print(",\\"raw_sensor_cm\\":");      Serial.print(rawCm, 2);
  Serial.print(",\\"scaled_depth_meters\\":");Serial.print(depthM, 2);
  Serial.print(",\\"temperature\\":27.5");
  Serial.print(",\\"humidity\\":82");
  Serial.println(",\\"rainfall\\":0.0}");

  delay(10000); // Emit reading every 10 seconds
}`;
    }

    // C# (.NET 8) USB Serial -> FloodMind FastAPI / Firestore Gateway
    return `// FloodMind Sri Lanka — C# (.NET 8) Arduino Uno / ESP32 Serial-to-Cloud Gateway
// Station : #${stId} — ${stName} (${stRiver} Basin)
// Sensor  : ${sensorMeta.name}
// NuGet   : dotnet add package System.IO.Ports
using System;
using System.IO.Ports;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace FloodMind.IoTGateway
{
    public record SensorPayload(
        int station_id,
        double raw_sensor_cm,
        double scaled_depth_meters,
        double temperature,
        int humidity,
        double rainfall
    );

    public class Program
    {
        private const string ComPort       = "COM3"; // Match Arduino Uno / ESP32 USB port
        private const int    BaudRate      = 115200;
        private const int    StationId     = ${stId};
        private const double MountHeightCm = ${hMount};
        private const double ScaleFactor   = ${kScale};
        private const string ApiUrl        = "${apiEndpoint}";

        public static async Task Main()
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
            using var serial = new SerialPort(ComPort, BaudRate) { NewLine = "\\n", ReadTimeout = 5000 };
            serial.Open();

            Console.WriteLine($"[FloodMind C# Gateway] Connected to {ComPort} -> Station #{StationId} (${stName})");

            while (true)
            {
                try
                {
                    string line = serial.ReadLine().Trim();
                    if (!line.StartsWith("{")) continue;

                    using var doc = JsonDocument.Parse(line);
                    double rawCm = doc.RootElement.GetProperty("raw_sensor_cm").GetDouble();
                    double computedDepth = ${
                      isPressure
                        ? 'Math.Max(0.0, Math.Round((rawCm / 100.0) * ScaleFactor, 2))'
                        : 'Math.Max(0.0, Math.Round(((MountHeightCm - rawCm) / 100.0) * ScaleFactor, 2))'
                    };

                    var payload = new SensorPayload(
                        station_id: StationId,
                        raw_sensor_cm: Math.Max(0.0, Math.Round(rawCm, 2)),
                        scaled_depth_meters: computedDepth,
                        temperature: doc.RootElement.TryGetProperty("temperature", out var t) ? t.GetDouble() : 27.5,
                        humidity: doc.RootElement.TryGetProperty("humidity", out var h) ? h.GetInt32() : 82,
                        rainfall: doc.RootElement.TryGetProperty("rainfall", out var r) ? Math.Max(0.0, r.GetDouble()) : 0.0
                    );

                    var json = JsonSerializer.Serialize(payload);
                    using var content = new StringContent(json, Encoding.UTF8, "application/json");
                    var resp = await http.PostAsync(ApiUrl, content);
                    Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] Saved raw={rawCm:F1}cm -> depth={computedDepth:F2}m | HTTP {(int)resp.StatusCode}");
                }
                catch (TimeoutException) { /* waiting for next sensor packet */ }
                catch (Exception ex)
                {
                    Console.WriteLine($"[Gateway Warning] {ex.Message}");
                    await Task.Delay(2000);
                }
            }
        }
    }
}`;
  }, [activeStation, mountHeightCm, scaleFactor, sensorMeta, sensor, codeTab, apiEndpoint]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
      onNotice?.({
        text: `Copied ${codeTab.toUpperCase()} IoT code for ${activeStation.name} to clipboard.`,
        ok: true,
      });
    } catch {
      onNotice?.({ text: 'Clipboard permission denied. Select the code block and press Ctrl+C.', ok: false });
    }
  };

  const handleDownloadCode = () => {
    const ext = codeTab === 'csharp' ? 'cs' : 'ino';
    const slug = activeStation.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const blob = new Blob([generatedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `floodmind_${slug}_${codeTab}_${sensor}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSimulatedReading = async () => {
    setSavingReading(true);
    setLastSavedResult(null);
    const payload = {
      station_id: activeStation.id,
      raw_sensor_cm: Math.max(0, Number(rawSensorCm.toFixed(2))),
      scaled_depth_meters: scaledDepthMeters,
      temperature: Number(simTempC.toFixed(1)),
      humidity: Math.round(simHumidity),
      rainfall: Math.max(0, Number(simRainfallMm.toFixed(2))),
    };
    try {
      const res = await fetch('/api/readings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        const msg = String(data?.detail || data?.message || `HTTP ${res.status}`);
        setLastSavedResult({ ok: false, message: msg, payload });
        onNotice?.({ text: `Failed to save IoT reading: ${msg}`, ok: false });
      } else {
        const msg = `Saved ${scaledDepthMeters.toFixed(2)} m (${liveSeverity.label}) for ${activeStation.name} to Firestore water_level_logs.`;
        setLastSavedResult({ ok: true, message: msg, payload: data?.reading || payload });
        onNotice?.({ text: msg, ok: true });
        await onReadingSaved?.();
      }
    } catch {
      const msg = 'Unable to reach /api/readings on Python FastAPI backend.';
      setLastSavedResult({ ok: false, message: msg, payload });
      onNotice?.({ text: msg, ok: false });
    } finally {
      setSavingReading(false);
    }
  };

  const gaugeMax = Math.max(thresholds.critical * 1.15, scaledDepthMeters * 1.15, 3.0);
  const gaugeFillPct = Math.min(100, Math.max(2, (scaledDepthMeters / gaugeMax) * 100));

  return (
    <div className="space-y-5">
      {/* Page Header + Prominent Under-Development Highlight Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center shrink-0 mt-0.5">
            <i className="fas fa-microchip text-lg" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-[#0F294A]">IoT Sensor Connection Hub</h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[11px] font-bold uppercase tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Under Development · Beta
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect Arduino Uno or ESP32 river-level hardware nodes, view per-station wiring diagrams, calibrate scaling, and save live measurements to Firestore.
            </p>
          </div>
        </div>
      </div>

      {/* Highlighted Hardware Scaling & Under-Development Status Callout */}
      <div className="rounded-2xl border-2 border-amber-300/90 bg-gradient-to-r from-amber-50 via-yellow-50/70 to-sky-50/60 p-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <i className="fas fa-screwdriver-wrench text-sm" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                  Field Hardware Scaling &amp; Sensor Telemetry — Still Under Development
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/90 border border-amber-200 text-[10px] font-mono font-bold text-amber-700">
                  v0.9 HARDWARE LAB
                </span>
              </div>
              <p className="text-xs text-amber-900/85 leading-relaxed">
                <strong>Ready for Prototyping:</strong> Per-station wiring schematics, ultrasonic/radar/hydrostatic sensor calibration, copy-paste ESP32 / Arduino / C# code, and live <code className="px-1 py-0.5 bg-white/80 rounded border border-amber-200 font-mono text-[11px]">POST /api/readings</code> DB saving.{' '}
                <strong>In Active Development (Scaling):</strong> Multi-station LoRaWAN / NB-IoT fleet provisioning, automatic zero-datum bridge calibration, hardware API key rotation, and solar battery health telemetry.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Step 1: River Station, Microcontroller Board & Upgraded Sensor Selector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Hardware Configuration */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
              <i className="fas fa-sliders text-blue-600" />
              <span>1. Station &amp; Hardware Setup</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-500">Station #{activeStation.id}</span>
          </div>

          {/* River & Station Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">River Basin Filter</label>
              <select
                value={riverFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setRiverFilter(next);
                  const matching =
                    next === 'all'
                      ? stations
                      : stations.filter((s) => (s.river_key || 'kelani').toLowerCase() === next);
                  if (matching.length > 0) setSelectedStationId(matching[0].id);
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Rivers ({stations.length} stations)</option>
                {rivers.map((r) => (
                  <option key={r.key} value={r.key.toLowerCase()}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Target Gauging Station</label>
              <select
                value={activeStation.id}
                onChange={(e) => setSelectedStationId(Number(e.target.value))}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              >
                {filteredStations.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Selected Station Threshold Strip */}
          <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
            <div>
              <div className="text-[10px] text-slate-500">Current DB</div>
              <div className="text-xs font-extrabold text-[#0F294A] font-mono">
                {activeStation.current_water_level || '0.00'} m
              </div>
            </div>
            <div>
              <div className="text-[10px] text-amber-600 font-semibold">Alert</div>
              <div className="text-xs font-bold text-amber-700 font-mono">
                {thresholds.alert !== null ? `${thresholds.alert.toFixed(2)} m` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-orange-600 font-semibold">Minor</div>
              <div className="text-xs font-bold text-orange-700 font-mono">{thresholds.minor.toFixed(2)} m</div>
            </div>
            <div>
              <div className="text-[10px] text-rose-600 font-semibold">Major</div>
              <div className="text-xs font-bold text-rose-700 font-mono">{thresholds.major.toFixed(2)} m</div>
            </div>
          </div>

          {/* Microcontroller Board Picker */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Microcontroller Board</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'esp32' as const,
                    title: 'ESP32 DevKit V1',
                    sub: 'Built-in Wi-Fi · Direct HTTPS POST',
                    badge: 'Recommended',
                  },
                  {
                    id: 'arduino_uno' as const,
                    title: 'Arduino Uno R3',
                    sub: '5V Logic · USB / C# Serial Gateway',
                    badge: 'Bench / Gateway',
                  },
                ]
              ).map((b) => {
                const active = board === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBoard(b.id);
                      setCodeTab(b.id === 'esp32' ? 'esp32' : 'arduino');
                    }}
                    className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                      active
                        ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-100'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[#0F294A]">{b.title}</span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                          active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {b.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{b.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sensor Technology Picker (Ultrasonic + Upgraded High-Power Sensors) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
              Water-Level Sensor Module (Ultrasonic &amp; Upgraded Industrial Options)
            </label>
            <div className="space-y-2">
              {SENSORS.map((s) => {
                const active = sensor === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSensor(s.id)}
                    className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                      active
                        ? 'bg-cyan-50/70 border-cyan-500 ring-2 ring-cyan-100'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-[#0F294A]">{s.name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${s.tierCls}`}>
                        {s.tier}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{s.summary}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[10px] font-mono text-slate-600">
                      <span>Range: {s.rangeLabel}</span>
                      <span>Acc: {s.accuracy}</span>
                      <span>Power: {s.voltage}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Interactive Live Wiring Diagram + Pinout Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
                  <i className="fas fa-diagram-project text-cyan-600" />
                  <span>2. Live Wiring Diagram — {activeStation.name}</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {board === 'esp32' ? 'ESP32 DevKit V1' : 'Arduino Uno R3'} &harr; {sensorMeta.shortName} ({sensorMeta.protocol})
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#061326] text-cyan-300 font-mono text-[10px] font-bold uppercase">
                {(activeStation.river_key || 'kelani').toUpperCase()} · ST #{activeStation.id}
              </span>
            </div>

            {/* Interactive Technical SVG Wiring Schematic */}
            <div className="rounded-2xl bg-[#071529] border border-slate-800 p-3 overflow-x-auto">
              <svg
                viewBox="0 0 820 355"
                className="w-full min-w-[580px] h-auto"
                role="img"
                aria-label={`Wiring diagram for ${board === 'esp32' ? 'ESP32' : 'Arduino Uno'} and ${sensorMeta.shortName}`}
              >
                <defs>
                  <pattern id="iotGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(56,189,248,0.08)" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="820" height="355" rx="14" fill="#071529" />
                <rect width="820" height="355" rx="14" fill="url(#iotGrid)" />

                {/* Schematic Title Strip */}
                <text x="20" y="26" fill="#38BDF8" fontSize="11" fontWeight="700" fontFamily="monospace">
                  FLOODMIND HARDWARE SCHEMATIC · STATION #{activeStation.id} ({activeStation.name.toUpperCase()})
                </text>
                <text x="800" y="26" textAnchor="end" fill="#FBBF24" fontSize="10" fontWeight="700" fontFamily="monospace">
                  STATUS: BETA / SCALING UNDER DEV
                </text>

                {/* Left Box: Microcontroller Board */}
                <rect
                  x="26"
                  y="48"
                  width="220"
                  height="258"
                  rx="14"
                  fill={board === 'esp32' ? '#0F294A' : '#0B3B59'}
                  stroke="#38BDF8"
                  strokeWidth="2"
                />
                <rect x="44" y="62" width="184" height="36" rx="8" fill="#061326" stroke="#1E4976" />
                <text x="136" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">
                  {board === 'esp32' ? 'ESP32 DevKit V1' : 'Arduino Uno R3'}
                </text>
                <text x="136" y="92" textAnchor="middle" fill="#7DD3FC" fontSize="9.5" fontFamily="monospace">
                  {board === 'esp32' ? 'Wi-Fi 2.4GHz · 3.3V Logic' : 'ATmega328P · 5V Logic'}
                </text>

                {/* Right Box: Sensor Module */}
                <rect
                  x="510"
                  y="48"
                  width="284"
                  height="205"
                  rx="14"
                  fill="#0D253F"
                  stroke="#22D3EE"
                  strokeWidth="2"
                />
                <rect x="526" y="62" width="252" height="36" rx="8" fill="#061326" stroke="#1E4976" />
                <text x="652" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="800">
                  {sensorMeta.shortName}
                </text>
                <text x="652" y="92" textAnchor="middle" fill="#67E8F9" fontSize="9.5" fontFamily="monospace">
                  {sensorMeta.protocol} · {sensorMeta.rangeLabel}
                </text>

                {/* Dynamic Color-Coded Wire Traces */}
                {pins.map((p, idx) => {
                  const y = 122 + idx * 34;
                  const midX = 355 + (idx % 3) * 20;
                  return (
                    <g key={p.boardPin + p.sensorPin}>
                      {/* Board Pin Pill */}
                      <rect x="132" y={y - 11} width="106" height="22" rx="6" fill="#061326" stroke={p.hex} strokeWidth="1.2" />
                      <text x="185" y={y + 3.5} textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                        {p.boardPin}
                      </text>

                      {/* Wire Path */}
                      <path
                        d={`M 238 ${y} L ${midX} ${y} L ${midX + 18} ${y} L 526 ${y}`}
                        fill="none"
                        stroke={p.hex}
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                      <circle cx="240" cy={y} r="3.5" fill={p.hex} />
                      <circle cx="524" cy={y} r="3.5" fill={p.hex} />

                      {/* Signal Label on Wire */}
                      <rect x="285" y={y - 9} width="188" height="17" rx="4" fill="#071529" fillOpacity="0.92" />
                      <text x="379" y={y + 3} textAnchor="middle" fill={p.hex} fontSize="9" fontFamily="monospace" fontWeight="700">
                        {p.signal}
                      </text>

                      {/* Sensor Pin Pill */}
                      <rect x="526" y={y - 11} width="128" height="22" rx="6" fill="#061326" stroke={p.hex} strokeWidth="1.2" />
                      <text x="590" y={y + 3.5} textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                        {p.sensorPin}
                      </text>
                    </g>
                  );
                })}

                {/* River Water Cross-Section Visual (Bottom Right) */}
                <rect x="510" y="266" width="284" height="68" rx="12" fill="#082F49" stroke="#0EA5E9" strokeWidth="1.5" />
                <path
                  d="M 512 302 Q 545 294 580 302 T 650 302 T 720 302 T 792 302 L 792 332 L 512 332 Z"
                  fill="rgba(14,165,233,0.42)"
                />
                <text x="652" y="286" textAnchor="middle" fill="#BAE6FD" fontSize="10" fontFamily="monospace" fontWeight="700">
                  {sensorMeta.mode === 'pressure_depth'
                    ? `SUBMERGED PROBE · DEPTH = ${scaledDepthMeters.toFixed(2)} m`
                    : `BRIDGE MOUNT (${(mountHeightCm / 100).toFixed(1)}m) → WATER = ${scaledDepthMeters.toFixed(2)} m`}
                </text>
                <text x="652" y="322" textAnchor="middle" fill="#E0F2FE" fontSize="9.5" fontFamily="monospace">
                  {activeStation.name} · Non-Negative Floor (&gt;= 0.00 m)
                </text>

                {/* Cloud Link Strip (Bottom Left) */}
                <rect x="26" y="316" width="464" height="24" rx="8" fill="#06281E" stroke="#10B981" strokeWidth="1.2" />
                <text x="258" y="331.5" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontFamily="monospace" fontWeight="700">
                  {board === 'esp32'
                    ? 'ESP32 Wi-Fi → HTTPS POST /api/readings → Firebase Firestore + 4-Day ML'
                    : 'Arduino USB Serial (115200) → C# Gateway → POST /api/readings → Firestore'}
                </text>
              </svg>
            </div>

            {/* Pin-to-Pin Mapping Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-bold">{board === 'esp32' ? 'ESP32 Pin' : 'Arduino Pin'}</th>
                    <th className="px-3 py-2 font-bold">Sensor Pin</th>
                    <th className="px-3 py-2 font-bold">Wire</th>
                    <th className="px-3 py-2 font-bold">Engineering Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pins.map((p) => (
                    <tr key={p.boardPin + p.sensorPin} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono font-bold text-[#0F294A]">{p.boardPin}</td>
                      <td className="px-3 py-2 font-mono text-cyan-800">{p.sensorPin}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.hex }} />
                          {p.color}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600">{p.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Step 3: Live Scaling Calibration & Save-to-Firestore Bench Tester */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
              <i className="fas fa-ruler-vertical text-emerald-600" />
              <span>3. Water-Level Scaling Calibration &amp; Direct Firestore DB Save</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold">
                Scaling Engine · Under Development
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Convert raw ultrasonic/radar/pressure readings into non-negative river depth (m) and test saving directly to Firestore <code className="font-mono">water_level_logs</code>.
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-extrabold border ${liveSeverity.cls}`}>
            {scaledDepthMeters.toFixed(2)} m · {liveSeverity.label}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Calibration Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {sensorMeta.mode === 'pressure_depth' ? 'Probe Full Scale (cm)' : 'Sensor Mount Height H (cm)'}
                </label>
                <input
                  type="number"
                  min={100}
                  max={3000}
                  step={10}
                  value={mountHeightCm}
                  onChange={(e) => setMountHeightCm(Math.max(100, Number(e.target.value) || 600))}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Calibration Scale Factor (k)
                </label>
                <input
                  type="number"
                  min={0.1}
                  max={5}
                  step={0.05}
                  value={scaleFactor}
                  onChange={(e) => setScaleFactor(Math.max(0.1, Number(e.target.value) || 1.0))}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Backend Ingestion Endpoint
                </label>
                <input
                  type="text"
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            {/* Interactive Raw Sensor Slider */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {sensorMeta.mode === 'pressure_depth'
                    ? 'Raw Submerged Pressure Depth (cm)'
                    : 'Raw Ultrasonic / Radar Air-Gap Distance (cm)'}
                </span>
                <span className="font-mono font-bold text-blue-700">{rawSensorCm.toFixed(0)} cm</span>
              </div>
              <input
                type="range"
                min={0}
                max={mountHeightCm}
                step={5}
                value={Math.min(rawSensorCm, mountHeightCm)}
                onChange={(e) => setRawSensorCm(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                <span>
                  Formula:{' '}
                  <strong className="text-[#0F294A]">
                    {sensorMeta.mode === 'pressure_depth'
                      ? `max(0, (${rawSensorCm}/100) × ${scaleFactor})`
                      : `max(0, ((${mountHeightCm} - ${rawSensorCm})/100) × ${scaleFactor})`}
                  </strong>{' '}
                  = <strong className="text-blue-700">{scaledDepthMeters.toFixed(2)} m</strong>
                </span>
                <span className="text-emerald-700 font-semibold">Non-negative enforced (&gt;= 0.00 m)</span>
              </div>
            </div>

            {/* Optional Environmental Telemetry */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Temp (°C)</label>
                <input
                  type="number"
                  step={0.5}
                  value={simTempC}
                  onChange={(e) => setSimTempC(Number(e.target.value) || 27.5)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Humidity (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={simHumidity}
                  onChange={(e) => setSimHumidity(Number(e.target.value) || 80)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rainfall (mm)</label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={simRainfallMm}
                  onChange={(e) => setSimRainfallMm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Right: Live Depth Gauge Preview & Save-to-DB Action */}
          <div className="lg:col-span-5 rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F294A]">Live Scaled Depth Preview</span>
              <span className="text-[11px] font-mono text-slate-500">
                Max scale: {gaugeMax.toFixed(1)} m
              </span>
            </div>

            <div className="h-4 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 transition-all duration-300"
                style={{ width: `${gaugeFillPct}%` }}
              />
            </div>

            <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl p-2.5 font-mono overflow-x-auto">
              {`{"station_id": ${activeStation.id}, "raw_sensor_cm": ${rawSensorCm.toFixed(1)}, "scaled_depth_meters": ${scaledDepthMeters.toFixed(2)}, "rainfall": ${simRainfallMm.toFixed(1)}}`}
            </div>

            <button
              type="button"
              disabled={savingReading}
              onClick={() => void handleSaveSimulatedReading()}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
            >
              <i className={`fas ${savingReading ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} />
              <span>
                {savingReading
                  ? 'Saving Measurement to Firestore...'
                  : `Save Scaled Reading (${scaledDepthMeters.toFixed(2)} m) to DB`}
              </span>
            </button>

            {lastSavedResult && (
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                  lastSavedResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <i className={`fas ${lastSavedResult.ok ? 'fa-circle-check' : 'fa-circle-exclamation'} mr-1.5`} />
                {lastSavedResult.message}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 4: Copy-Paste Ready Firmware & C# Gateway Code */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
              <i className="fas fa-code text-blue-600" />
              <span>4. Ready-to-Flash IoT Code (ESP32 · Arduino Uno · C# Gateway)</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Auto-configured for <strong>{activeStation.name}</strong> (ID #{activeStation.id}) + <strong>{sensorMeta.shortName}</strong> with non-negative scaling &amp; median filtering.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs ${
                copiedCode
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              <i className={`fas ${copiedCode ? 'fa-check' : 'fa-copy'}`} />
              <span>{copiedCode ? 'Copied to Clipboard!' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <i className="fas fa-download" />
              <span>Download .{codeTab === 'csharp' ? 'cs' : 'ino'}</span>
            </button>
          </div>
        </div>

        {/* Code Language Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'esp32' as const, label: 'ESP32 Firmware (Arduino C++ / Wi-Fi)', icon: 'fa-wifi' },
              { id: 'arduino' as const, label: 'Arduino Uno Sketch (C++ Serial)', icon: 'fa-microchip' },
              { id: 'csharp' as const, label: 'C# (.NET 8) USB-to-Cloud Gateway', icon: 'fa-desktop' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCodeTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-2 cursor-pointer transition ${
                codeTab === t.id
                  ? 'bg-[#061326] border-[#061326] text-cyan-300 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <i className={`fas ${t.icon} text-[11px]`} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Code Block */}
        <pre className="rounded-2xl bg-[#071529] text-slate-100 border border-slate-800 p-4 text-[11.5px] leading-relaxed font-mono overflow-x-auto max-h-[460px] overflow-y-auto select-all">
          <code>{generatedCode}</code>
        </pre>
      </div>
    </div>
  );
}
