<?php
// ==========================================
// fetch_subscribers.php – Optimized for 100k+ users
// ==========================================
header('Content-Type: application/json');

// Timezone Configuration
date_default_timezone_set('Asia/Colombo');

// Database Connection
$host   = "127.0.0.1";
$user   = "root"; 
$pass   = ""; 
$dbname = "floodmind kelani";

$conn = new mysqli($host, $user, $pass, $dbname);
if ($conn->connect_error) {
    echo json_encode(['error' => 'Database Connection Severed: ' . $conn->connect_error]);
    exit;
}
$conn->set_charset("utf8mb4");

$action = $_GET['action'] ?? 'fetch_subscribers';

// --- ACTION 1: Dynamic Options for Dropdowns ---
if ($action === 'get_options') {
    // 1. Fetch Districts
    $districts = [];
    $res = $conn->query("SELECT DISTINCT district FROM administrative_zones WHERE district IS NOT NULL AND district != '' ORDER BY district ASC");
    while ($row = $res->fetch_assoc()) {
        $districts[] = $row['district'];
    }

    // 2. Fetch Stations
    $stations = [];
    $res = $conn->query("SELECT id, name FROM stations ORDER BY name ASC");
    while ($row = $res->fetch_assoc()) {
        $stations[] = $row;
    }

    // 3. Fetch Local Authorities (based on selected District)
    $authorities = [];
    $selectedDistrict = $_GET['district'] ?? '';
    if (!empty($selectedDistrict)) {
        $stmt = $conn->prepare("SELECT DISTINCT local_authority FROM administrative_zones WHERE district = ? ORDER BY local_authority ASC");
        $stmt->bind_param("s", $selectedDistrict);
        $stmt->execute();
        $result = $stmt->get_result();
        while ($row = $result->fetch_assoc()) {
            $authorities[] = $row['local_authority'];
        }
        $stmt->close();
    }

    // 4. Fetch GN Zones (based on selected Local Authority)
    $gnZones = [];
    $selectedAuthority = $_GET['local_authority'] ?? '';
    if (!empty($selectedAuthority)) {
        $stmt = $conn->prepare("SELECT DISTINCT gn_zone FROM administrative_zones WHERE local_authority = ? ORDER BY gn_zone ASC");
        $stmt->bind_param("s", $selectedAuthority);
        $stmt->execute();
        $result = $stmt->get_result();
        while ($row = $result->fetch_assoc()) {
            $gnZones[] = $row['gn_zone'];
        }
        $stmt->close();
    }

    echo json_encode([
        'districts'   => $districts,
        'authorities' => $authorities,
        'gn_zones'    => $gnZones,
        'stations'    => $stations
    ]);
    $conn->close();
    exit;
}

// --- ACTION 2: Fetch Subscribers with per_page support ---
$search          = trim($_GET['search'] ?? '');
$district        = trim($_GET['district'] ?? '');
$local_authority = trim($_GET['local_authority'] ?? '');
$gn_zone         = trim($_GET['gn_zone'] ?? '');
$station_id      = trim($_GET['station_id'] ?? '');
$page            = (int)($_GET['page'] ?? 1);
$per_page        = isset($_GET['per_page']) ? (int)$_GET['per_page'] : 25;

// Sanitize per_page – prevent negative, zero, or huge values
if ($per_page < 1) $per_page = 10;
if ($per_page > 200) $per_page = 200; // Cap at 200 to avoid memory issues

$limit  = $per_page;
$offset = ($page - 1) * $limit;

$whereClauses = ["1=1"];
$params = [];
$types  = "";

if (!empty($search)) {
    $whereClauses[] = "(u.full_name LIKE ? OR u.email LIKE ? OR u.address LIKE ? OR u.phone_number LIKE ?)";
    $searchTerm = "%{$search}%";
    $params = array_merge($params, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
    $types .= "ssss";
}

if (!empty($district)) {
    $whereClauses[] = "u.district = ?";
    $params[] = $district;
    $types .= "s";
}

if (!empty($local_authority)) {
    $whereClauses[] = "u.local_authority = ?";
    $params[] = $local_authority;
    $types .= "s";
}

if (!empty($gn_zone)) {
    $whereClauses[] = "u.gn_zone = ?";
    $params[] = $gn_zone;
    $types .= "s";
}

if (!empty($station_id)) {
    $whereClauses[] = "EXISTS (
        SELECT 1 FROM administrative_zones az 
        WHERE az.station_id = ? 
        AND az.gn_zone = u.gn_zone
    )";
    $params[] = (int)$station_id;
    $types .= "i";
}

$whereSql = implode(' AND ', $whereClauses);

// Count Total Matching Records
$countQuery = "SELECT COUNT(*) AS total FROM user_subscribers u WHERE {$whereSql}";
$stmtCount = $conn->prepare($countQuery);
if (!empty($params)) {
    $stmtCount->bind_param($types, ...$params);
}
$stmtCount->execute();
$totalRecords = $stmtCount->get_result()->fetch_assoc()['total'];
$stmtCount->close();

// Retrieve Paginated Subscribers
// NOTE: For huge datasets, ensure you have indexes on phone_number, full_name, email, district, local_authority, gn_zone.
// See index recommendations at the end of this file.
$dataQuery = "
    SELECT u.phone_number, u.full_name, u.email, u.address, u.district, u.local_authority, u.gn_zone 
    FROM user_subscribers u 
    WHERE {$whereSql} 
    ORDER BY u.created_at DESC 
    LIMIT ? OFFSET ?
";

$stmtData = $conn->prepare($dataQuery);
$paramsData = $params;
$typesData  = $types . "ii";
$paramsData[] = $limit;
$paramsData[] = $offset;

$stmtData->bind_param($typesData, ...$paramsData);
$stmtData->execute();
$resultData = $stmtData->get_result();

$subscribers = [];
while ($row = $resultData->fetch_assoc()) {
    $subscribers[] = $row;
}

$stmtData->close();
$conn->close();

echo json_encode([
    'subscribers'  => $subscribers,
    'total'        => $totalRecords,
    'pages'        => ceil($totalRecords / $limit),
    'current_page' => $page
]);

/*
==========================================
DATABASE INDEX RECOMMENDATIONS (for 100k+ users)
==========================================
Run these in your MySQL console or phpMyAdmin:

CREATE INDEX idx_phone ON user_subscribers(phone_number);
CREATE INDEX idx_email ON user_subscribers(email);
CREATE INDEX idx_full_name ON user_subscribers(full_name);
CREATE INDEX idx_district ON user_subscribers(district);
CREATE INDEX idx_local_authority ON user_subscribers(local_authority);
CREATE INDEX idx_gn_zone ON user_subscribers(gn_zone);
CREATE INDEX idx_created_at ON user_subscribers(created_at);

For full-text search (MUCH faster than LIKE '%...%' on name/email):
ALTER TABLE user_subscribers ADD FULLTEXT idx_fulltext (full_name, email);

Then modify the search clause to use:
WHERE MATCH(full_name, email) AGAINST(? IN NATURAL LANGUAGE MODE)
instead of multiple LIKEs.
==========================================
*/
?>