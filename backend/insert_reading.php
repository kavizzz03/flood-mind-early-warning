<?php
header('Content-Type: application/json');

$host = '127.0.0.1';
$db   = 'floodmind kelani';
$user = 'root';
$pass = '';

$conn = new mysqli($host, $user, $pass, $db);
if ($conn->connect_error) {
    die(json_encode(["status" => "error", "message" => "Database Connection Failed"]));
}

if (isset($_POST['station_id']) && isset($_POST['water_level'])) {
    $station_id = intval($_POST['station_id']);
    $raw_cm = floatval($_POST['water_level']);

    // 1. Fetch Station Coordinates & Thresholds
    $stmt = $conn->prepare("SELECT latitude, longitude, minor_flood_m, major_flood_m, critical_flood_m FROM stations WHERE id = ?");
    $stmt->bind_param("i", $station_id);
    $stmt->execute();
    $result = $stmt->get_result();
    $station = $result->fetch_assoc();
    $stmt->close();

    if (!$station) {
        echo json_encode(["status" => "error", "message" => "Station not found"]);
        exit;
    }

    // 2. Compute Depth & Alert Level
    $sensor_bed_height_m = 20.0;
    $scaled_depth_m = round($sensor_bed_height_m - ($raw_cm / 100.0), 2);
    if ($scaled_depth_m < 0) $scaled_depth_m = 0.0;

    $alert_status = "NORMAL";
    if ($scaled_depth_m >= $station['critical_flood_m']) {
        $alert_status = "CRITICAL";
    } elseif ($scaled_depth_m >= $station['major_flood_m']) {
        $alert_status = "MAJOR FLOOD";
    } elseif ($scaled_depth_m >= $station['minor_flood_m']) {
        $alert_status = "MINOR FLOOD";
    }

    // 3. Fetch Live Weather via Open-Meteo API
    $lat = $station['latitude'];
    $lon = $station['longitude'];
    $apiUrl = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}&current=temperature_2m,relative_humidity_2m,rain";
    
    $temp = null;
    $humidity = null;
    $rainfall = null;

    $apiResponse = @file_get_contents($apiUrl);
    if ($apiResponse !== FALSE) {
        $weatherData = json_decode($apiResponse, true);
        if (isset($weatherData['current'])) {
            $temp = $weatherData['current']['temperature_2m'] ?? null;
            $humidity = $weatherData['current']['relative_humidity_2m'] ?? null;
            $rainfall = $weatherData['current']['rain'] ?? null;
        }
    }

    // 4. Insert into water_level_logs
    $insertStmt = $conn->prepare("INSERT INTO water_level_logs (station_id, raw_sensor_cm, scaled_depth_meters, alert_status, temperature, humidity, rainfall, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())");
    $insertStmt->bind_param("iddsdis", $station_id, $raw_cm, $scaled_depth_m, $alert_status, $temp, $humidity, $rainfall);

    if ($insertStmt->execute()) {
        echo json_encode(["status" => "success", "message" => "Record saved successfully"]);
    } else {
        echo json_encode(["status" => "error", "message" => "Insertion Error: " . $conn->error]);
    }

    $insertStmt->close();
} else {
    echo json_encode(["status" => "error", "message" => "Missing station_id or water_level parameter"]);
}

$conn->close();
?>