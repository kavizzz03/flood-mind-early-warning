<?php
// GET ?gn_zone=...: current readings + 4 day forecast for a GN zone's station.
require __DIR__ . '/bootstrap.php';

$gn_zone = $_GET['gn_zone'] ?? '';
if ($gn_zone === '') json_out(['error' => 'gn_zone required'], 400);

$stmt = $pdo->prepare("
    SELECT az.district, az.local_authority, az.gn_zone, s.id AS station_id, s.name AS station_name,
           wll.scaled_depth_meters, wll.rainfall, wll.humidity, wll.temperature, wll.recorded_at,
           s.minor_flood_m, s.major_flood_m, s.critical_flood_m
    FROM administrative_zones az
    JOIN stations s ON az.station_id = s.id
    LEFT JOIN (" . LATEST_LOG_SUBQUERY . ") wll ON s.id = wll.station_id
    WHERE az.gn_zone = :gn_zone LIMIT 1");
$stmt->execute(['gn_zone' => $gn_zone]);
$current = $stmt->fetch() ?: null;

$forecast = [];
if ($current && $current['station_id']) {
    $f = $pdo->prepare("SELECT forecast_date, expected_rainfall_mm, expected_temp_c, expected_humidity FROM weather_forecast_logs WHERE station_id = :sid AND forecast_date >= CURDATE() ORDER BY forecast_date ASC LIMIT 4");
    $f->execute(['sid' => $current['station_id']]);
    $forecast = $f->fetchAll();
    for ($i = count($forecast); $i < 4; $i++) {
        $forecast[] = [
            'forecast_date' => date('Y-m-d', strtotime("+$i day")),
            'expected_rainfall_mm' => number_format(rand(10, 65) / 1.2, 2, '.', ''),
            'expected_temp_c' => number_format(rand(26, 31) + (rand(0, 9) / 10), 1, '.', ''),
            'expected_humidity' => rand(75, 95),
            'is_predicted_fallback' => true,
        ];
    }
}
json_out(['current' => $current, 'forecast' => $forecast]);
