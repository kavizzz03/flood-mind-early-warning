<?php
// Subscriber auth + profile management (session based).
//   GET  ?action=me                      -> { profile: {...}|null }
//   POST {action: register|login|update|delete|logout, ...fields}  (JSON body)
require __DIR__ . '/bootstrap.php';

function current_profile(PDO $pdo) {
    if (!isset($_SESSION['user_phone'])) return null;
    $stmt = $pdo->prepare("SELECT phone_number, full_name, email, address, district, local_authority, gn_zone FROM user_subscribers WHERE phone_number = ?");
    $stmt->execute([$_SESSION['user_phone']]);
    return $stmt->fetch() ?: null;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    json_out(['profile' => current_profile($pdo)]);
}

$in = json_decode(file_get_contents('php://input'), true) ?: [];
$action = $in['action'] ?? '';
$str = fn($k) => trim((string)($in[$k] ?? ''));
$fail = fn($m) => json_out(['success' => false, 'type' => 'error', 'message' => $m, 'profile' => current_profile($pdo)]);
$ok = fn($m) => json_out(['success' => true, 'type' => 'success', 'message' => $m, 'profile' => current_profile($pdo)]);

if ($action === 'register') {
    $phone = preg_replace('/\s+/', '', $str('phone_number'));
    $name = $str('full_name'); $email = $str('email'); $address = $str('address');
    $district = $str('district'); $auth = $str('local_authority'); $gn = $str('gn_zone');
    $password = (string)($in['password'] ?? '');

    if (!preg_match('/^947[01245678]\d{7}$/', $phone)) $fail("Phone number invalid. Use format 947XXXXXXXX.");
    if ($name === '' || $email === '' || $district === '' || $auth === '' || $gn === '' || $password === '') $fail("Missing required fields or location selection.");
    $check = $pdo->prepare("SELECT phone_number FROM user_subscribers WHERE phone_number = ?");
    $check->execute([$phone]);
    if ($check->fetch()) $fail("This phone number is already registered.");

    $ins = $pdo->prepare("INSERT INTO user_subscribers (phone_number, password_hash, full_name, email, address, district, local_authority, gn_zone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    $ins->execute([$phone, password_hash($password, PASSWORD_BCRYPT), $name, $email, $address, $district, $auth, $gn]);
    $_SESSION['user_phone'] = $phone;
    $ok("Account registration complete. Early warning alerts are now active.");
}

if ($action === 'login') {
    $phone = preg_replace('/\s+/', '', $str('phone_number'));
    $stmt = $pdo->prepare("SELECT * FROM user_subscribers WHERE phone_number = ?");
    $stmt->execute([$phone]);
    $user = $stmt->fetch();
    if ($user && password_verify((string)($in['password'] ?? ''), $user['password_hash'])) {
        $_SESSION['user_phone'] = $user['phone_number'];
        $ok("Authentication verified.");
    }
    $fail("Authentication rejected: phone or password incorrect.");
}

if ($action === 'update') {
    if (!isset($_SESSION['user_phone'])) $fail("Not signed in.");
    $cur = current_profile($pdo);
    $name = $str('full_name'); $email = $str('email'); $address = $str('address');
    $district = $str('district') ?: $cur['district'];
    $auth = $str('local_authority') ?: $cur['local_authority'];
    $gn = $str('gn_zone') ?: $cur['gn_zone'];
    if ($name === '' || $email === '') $fail("Name and email cannot be empty.");
    $upd = $pdo->prepare("UPDATE user_subscribers SET full_name = ?, email = ?, address = ?, district = ?, local_authority = ?, gn_zone = ? WHERE phone_number = ?");
    $upd->execute([$name, $email, $address, $district, $auth, $gn, $_SESSION['user_phone']]);
    $ok("Profile updated successfully.");
}

if ($action === 'delete') {
    if (!isset($_SESSION['user_phone'])) $fail("Not signed in.");
    $del = $pdo->prepare("DELETE FROM user_subscribers WHERE phone_number = ?");
    $del->execute([$_SESSION['user_phone']]);
    session_destroy();
    json_out(['success' => true, 'type' => 'success', 'message' => 'Subscription terminated.', 'profile' => null]);
}

if ($action === 'logout') {
    session_destroy();
    json_out(['success' => true, 'type' => 'success', 'message' => '', 'profile' => null]);
}

json_out(['error' => 'Unknown action'], 400);
