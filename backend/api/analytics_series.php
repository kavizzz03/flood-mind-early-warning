<?php
// GET ?range=24h|4d|7d|30d&station_id=N: simple time series for the analytics page.
require __DIR__ . '/bootstrap.php';

$range = $_GET['range'] ?? '24h';
$station_id = (int)($_GET['station_id'] ?? 1);
$intervals = ['24h' => '1 DAY', '4d' => '4 DAY', '7d' => '7 DAY', '30d' => '30 DAY'];
$interval = $intervals[$range] ?? '1 DAY';

$stmt = $pdo->prepare("SELECT scaled_depth_meters, recorded_at FROM water_level_logs WHERE station_id = :sid AND recorded_at >= DATE_SUB(NOW(), INTERVAL $interval) ORDER BY recorded_at ASC");
$stmt->execute(['sid' => $station_id]);

$labels = [];
$values = [];
foreach ($stmt->fetchAll() as $log) {
    $labels[] = $range === '24h' ? date('H:i', strtotime($log['recorded_at'])) : date('M d H:i', strtotime($log['recorded_at']));
    $values[] = (float)$log['scaled_depth_meters'];
}
json_out(['labels' => $labels, 'values' => $values]);
