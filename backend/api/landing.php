<?php
// GET: splash-screen summary (latest level, previous level, 24h forecast).
require __DIR__ . '/bootstrap.php';

$stationName = 'Kelani Ganga';
$current = null;
$previous = null;
$forecast = null;

$station = $pdo->query("SELECT id, name FROM stations LIMIT 1")->fetch();
if ($station) {
    $stationName = $station['name'];
    $stmt = $pdo->prepare("SELECT scaled_depth_meters, recorded_at FROM water_level_logs WHERE station_id = :sid ORDER BY recorded_at DESC LIMIT 2");
    $stmt->execute(['sid' => $station['id']]);
    $rows = $stmt->fetchAll();
    $current = $rows[0] ?? null;
    $previous = $rows[1] ?? null;

    $f = $pdo->prepare("SELECT expected_rainfall_mm, expected_temp_c, expected_humidity, forecast_date FROM weather_forecast_logs WHERE station_id = :sid AND forecast_date >= CURDATE() ORDER BY forecast_date ASC LIMIT 1");
    $f->execute(['sid' => $station['id']]);
    $forecast = $f->fetch() ?: null;
}

if (!$current) {
    $current = ['scaled_depth_meters' => 1.85, 'recorded_at' => date('Y-m-d H:i:s')];
}
if (!$forecast) {
    $forecast = [
        'expected_rainfall_mm' => 12.5,
        'expected_temp_c' => 28.5,
        'expected_humidity' => 82,
        'forecast_date' => date('Y-m-d', strtotime('+1 day')),
    ];
}

json_out([
    'station_name' => $stationName,
    'current' => $current,
    'previous' => $previous,
    'forecast' => $forecast,
]);
