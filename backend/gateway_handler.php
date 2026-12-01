<?php
// gateway_handler.php
header('Content-Type: application/json');

$action = $_REQUEST['action'] ?? null;
$target = $_REQUEST['target'] ?? null;

if (!$action) {
    echo json_encode(['status' => 'error', 'message' => 'No directive action supplied']);
    exit;
}

// Configured local Python Bridge listener (e.g., Flask/FastAPI running on 5000)
$bridgeUrl = "http://127.0.0.1:5000/api/command";

$payload = json_encode([
    'action' => $action,
    'target' => $target,
    'timestamp' => time()
]);

// Initialize cURL with tight timeout settings
$ch = curl_init($bridgeUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
    CURLOPT_CONNECTTIMEOUT => 2, // 2s connection timeout
    CURLOPT_TIMEOUT        => 3  // 3s total timeout
]);

$response = curl_exec($ch);
$curlError = curl_error($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($response === false || $httpCode !== 200) {
    http_response_code(502); // Bad Gateway
    echo json_encode([
        'status' => 'error',
        'message' => 'Python service communication failure (' . ($curlError ?: "HTTP $httpCode") . ')'
    ]);
    exit;
}

echo $response;