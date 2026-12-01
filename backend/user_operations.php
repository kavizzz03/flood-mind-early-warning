<?php
// ==========================================
// USER OPERATIONS – AJAX Handler
// ==========================================
session_start();
header('Content-Type: application/json');

$host = "127.0.0.1";
$user = "root";
$pass = "";
$db   = "floodmind kelani";

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    exit;
}

$action = $_POST['action'] ?? $_GET['action'] ?? '';

// --- GET SINGLE USER ---
if ($action === 'get_user' && isset($_GET['phone'])) {
    $phone = $_GET['phone'];
    $stmt = $pdo->prepare("SELECT * FROM user_subscribers WHERE phone_number = ?");
    $stmt->execute([$phone]);
    $user = $stmt->fetch();
    if ($user) {
        echo json_encode(['success' => true, 'user' => $user]);
    } else {
        echo json_encode(['success' => false, 'message' => 'User not found.']);
    }
    exit;
}

// --- ADD USER ---
if ($action === 'add_user') {
    $phone = $_POST['phone'] ?? '';
    $name = $_POST['full_name'] ?? '';
    $email = $_POST['email'] ?? '';
    $address = $_POST['address'] ?? '';
    $district = $_POST['district'] ?? '';
    $local_auth = $_POST['local_authority'] ?? '';
    $gn = $_POST['gn_zone'] ?? '';
    $password = $_POST['password'] ?? '';

    if (empty($phone) || empty($name) || empty($email) || empty($password)) {
        echo json_encode(['success' => false, 'message' => 'Phone, name, email and password are required.']);
        exit;
    }

    // Check if phone already exists
    $check = $pdo->prepare("SELECT phone_number FROM user_subscribers WHERE phone_number = ?");
    $check->execute([$phone]);
    if ($check->fetch()) {
        echo json_encode(['success' => false, 'message' => 'Phone number already registered.']);
        exit;
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare("INSERT INTO user_subscribers (phone_number, password_hash, full_name, email, address, district, local_authority, gn_zone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    try {
        $stmt->execute([$phone, $hash, $name, $email, $address, $district, $local_auth, $gn]);
        echo json_encode(['success' => true, 'message' => 'User added successfully.']);
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

// --- UPDATE USER ---
if ($action === 'update_user') {
    $phone = $_POST['phone'] ?? '';
    $name = $_POST['full_name'] ?? '';
    $email = $_POST['email'] ?? '';
    $address = $_POST['address'] ?? '';
    $district = $_POST['district'] ?? '';
    $local_auth = $_POST['local_authority'] ?? '';
    $gn = $_POST['gn_zone'] ?? '';
    $password = $_POST['password'] ?? '';
    $editPhone = $_POST['editPhone'] ?? ''; // original phone for WHERE

    if (empty($editPhone)) {
        echo json_encode(['success' => false, 'message' => 'Missing target phone.']);
        exit;
    }

    // Build update query
    $fields = [];
    $params = [];
    if (!empty($name)) { $fields[] = "full_name = ?"; $params[] = $name; }
    if (!empty($email)) { $fields[] = "email = ?"; $params[] = $email; }
    if (!empty($address)) { $fields[] = "address = ?"; $params[] = $address; }
    if (!empty($district)) { $fields[] = "district = ?"; $params[] = $district; }
    if (!empty($local_auth)) { $fields[] = "local_authority = ?"; $params[] = $local_auth; }
    if (!empty($gn)) { $fields[] = "gn_zone = ?"; $params[] = $gn; }
    if (!empty($password)) {
        $hash = password_hash($password, PASSWORD_BCRYPT);
        $fields[] = "password_hash = ?";
        $params[] = $hash;
    }

    if (empty($fields)) {
        echo json_encode(['success' => false, 'message' => 'No fields to update.']);
        exit;
    }

    // If phone number changed, update it as well, but check uniqueness
    if ($phone !== $editPhone && !empty($phone)) {
        $check = $pdo->prepare("SELECT phone_number FROM user_subscribers WHERE phone_number = ? AND phone_number != ?");
        $check->execute([$phone, $editPhone]);
        if ($check->fetch()) {
            echo json_encode(['success' => false, 'message' => 'New phone number already taken.']);
            exit;
        }
        $fields[] = "phone_number = ?";
        $params[] = $phone;
    }

    $params[] = $editPhone;
    $sql = "UPDATE user_subscribers SET " . implode(", ", $fields) . " WHERE phone_number = ?";
    $stmt = $pdo->prepare($sql);
    try {
        $stmt->execute($params);
        echo json_encode(['success' => true, 'message' => 'User updated successfully.']);
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

// --- DELETE USER ---
if ($action === 'delete_user' && isset($_POST['phone'])) {
    $phone = $_POST['phone'];
    $stmt = $pdo->prepare("DELETE FROM user_subscribers WHERE phone_number = ?");
    try {
        $stmt->execute([$phone]);
        echo json_encode(['success' => true, 'message' => 'User deleted.']);
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Delete failed: ' . $e->getMessage()]);
    }
    exit;
}

// --- DEFAULT ---
echo json_encode(['success' => false, 'message' => 'Invalid action.']);