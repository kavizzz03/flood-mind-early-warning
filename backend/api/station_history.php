<?php
// GET ?station_id=N: last 7 days of readings for one station.
require __DIR__ . '/bootstrap.php';
$stmt = $pdo->prepare("SELECT recorded_at, scaled_depth_meters FROM water_level_logs WHERE station_id = :sid AND recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) ORDER BY recorded_at ASC");
$stmt->execute(['sid' => (int)($_GET['station_id'] ?? 0)]);
json_out($stmt->fetchAll());
