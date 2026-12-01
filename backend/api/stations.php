<?php
// GET: every station with thresholds and its latest reading (dashboard chart, water monitor, analytics selector).
require __DIR__ . '/bootstrap.php';
$rows = $pdo->query("
    SELECT s.id, s.name, s.latitude, s.longitude, s.minor_flood_m, s.major_flood_m, s.critical_flood_m,
           COALESCE(wll.scaled_depth_meters, 0.00) AS current_water_level,
           wll.alert_status, wll.recorded_at
    FROM stations s
    LEFT JOIN (" . LATEST_LOG_SUBQUERY . ") wll ON s.id = wll.station_id
    ORDER BY s.id ASC")->fetchAll();
json_out($rows);
