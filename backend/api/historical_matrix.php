<?php
// GET ?range=6h|24h|2d|4d|7d|2w|1m|6m|1y: downsampled history for every station.
require __DIR__ . '/bootstrap.php';

$hourly = ["DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')", "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at"];
$daily  = ["DATE_FORMAT(w.recorded_at, '%Y-%m-%d 00:00:00')", "DATE_FORMAT(w.recorded_at, '%Y-%m-%d') AS recorded_at"];
$raw    = ["w.id", "w.recorded_at"];

$config = [
    '6h'  => ['INTERVAL 6 HOUR', $raw],
    '24h' => ['INTERVAL 24 HOUR', $raw],
    '2d'  => ['INTERVAL 2 DAY', $hourly],
    '4d'  => ['INTERVAL 4 DAY', $hourly],
    '7d'  => ['INTERVAL 7 DAY', $hourly],
    '2w'  => ['INTERVAL 14 DAY', $hourly],
    '1m'  => ['INTERVAL 1 MONTH', $hourly],
    '6m'  => ['INTERVAL 6 MONTH', $daily],
    '1y'  => ['INTERVAL 1 YEAR', $daily],
];
[$interval, [$groupBy, $timeSelect]] = $config[$_GET['range'] ?? '24h'] ?? $config['24h'];

$stations = $pdo->query("SELECT id, name, minor_flood_m, major_flood_m, critical_flood_m FROM stations ORDER BY name ASC")->fetchAll();
$output = [];
foreach ($stations as $station) {
    $stmt = $pdo->prepare("
        SELECT $timeSelect,
               ROUND(AVG(w.scaled_depth_meters), 2) AS scaled_depth_meters,
               ROUND(SUM(w.rainfall), 2) AS rainfall,
               ROUND(AVG(w.humidity), 0) AS humidity,
               ROUND(AVG(w.temperature), 1) AS temperature
        FROM water_level_logs w
        WHERE w.station_id = :sid AND w.recorded_at >= NOW() - $interval
        GROUP BY $groupBy
        ORDER BY w.recorded_at ASC");
    $stmt->execute(['sid' => $station['id']]);
    $output[] = ['station_metadata' => $station, 'timeline_logs' => $stmt->fetchAll()];
}
json_out($output);
