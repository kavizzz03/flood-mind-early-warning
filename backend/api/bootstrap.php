<?php
// Shared bootstrap for all JSON API endpoints consumed by the Next.js frontend.
date_default_timezone_set('Asia/Colombo');
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$DB_HOST = getenv('DB_HOST') ?: '127.0.0.1';
$DB_USER = getenv('DB_USER') ?: 'root';
$DB_PASS = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';
$DB_NAME = getenv('DB_NAME') ?: 'floodmind kelani';

try {
    $pdo = new PDO("mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4", $DB_USER, $DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4",
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed']);
    exit;
}

function json_out($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

/** Latest reading per station joined onto stations. */
const LATEST_LOG_SUBQUERY = "
    SELECT t1.* FROM water_level_logs t1
    INNER JOIN (
        SELECT station_id, MAX(recorded_at) AS max_recorded
        FROM water_level_logs GROUP BY station_id
    ) t2 ON t1.station_id = t2.station_id AND t1.recorded_at = t2.max_recorded";
