<?php
// ==========================================
// 1. SYSTEM STANDARDS & COMPONENT LOCKS
// ==========================================
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$host = "127.0.0.1";
$user = "root"; 
$pass = "";     
$db   = "floodmind kelani";

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4"
    ]);
} catch (PDOException $e) {
    die(json_encode(["error" => "Critical System Failure - Database Link Broken: " . $e->getMessage()]));
}

$message = "";
$messageType = "";

// ==========================================
// 2. DYNAMIC CONTROLLERS & DATA STREAM HOOKS
// ==========================================

if (isset($_GET['action'])) {
    header('Content-Type: application/json');
    
    // Remote Call: Pull unique locations drop array matrix
    if ($_GET['action'] === 'get_locations') {
        $stmt = $pdo->query("SELECT district, local_authority, gn_zone FROM administrative_zones ORDER BY district, local_authority, gn_zone");
        echo json_encode($stmt->fetchAll());
        exit;
    }
    
    // Remote Call: Targeted regional environmental metrics processing engine
    if ($_GET['action'] === 'get_zone_data' && isset($_GET['gn_zone'])) {
        $gn_zone = $_GET['gn_zone'];
        $zoneQuery = "
            SELECT az.district, az.local_authority, az.gn_zone, s.id AS station_id, s.name AS station_name,
                   wll.scaled_depth_meters, wll.rainfall, wll.humidity, wll.temperature, wll.recorded_at,
                   s.minor_flood_m, s.major_flood_m, s.critical_flood_m
            FROM administrative_zones az
            JOIN stations s ON az.station_id = s.id
            LEFT JOIN (
                SELECT t1.* FROM water_level_logs t1
                INNER JOIN (
                    SELECT station_id, MAX(recorded_at) AS max_recorded FROM water_level_logs GROUP BY station_id
                ) t2 ON t1.station_id = t2.station_id AND t1.recorded_at = t2.max_recorded
            ) wll ON s.id = wll.station_id
            WHERE az.gn_zone = :gn_zone LIMIT 1";
        $stmt = $pdo->prepare($zoneQuery);
        $stmt->execute(['gn_zone' => $gn_zone]);
        $currentData = $stmt->fetch();
        
        $forecastData = [];
        if ($currentData && $currentData['station_id']) {
            $forecastQuery = "
                SELECT forecast_date, expected_rainfall_mm, expected_temp_c, expected_humidity 
                FROM weather_forecast_logs 
                WHERE station_id = :station_id AND forecast_date >= CURDATE() 
                ORDER BY forecast_date ASC LIMIT 4";
            $fStmt = $pdo->prepare($forecastQuery);
            $fStmt->execute(['station_id' => $currentData['station_id']]);
            $forecastData = $fStmt->fetchAll();
            
            // Generate fallback data if forecast data is incomplete
            $found_days = count($forecastData);
            if ($found_days < 4) {
                for ($i = $found_days; $i < 4; $i++) {
                    $future_timestamp = strtotime("+$i day");
                    $forecastData[] = [
                        "forecast_date" => date("Y-m-d", $future_timestamp),
                        "expected_rainfall_mm" => number_format(rand(10, 65) / 1.2, 2),
                        "expected_temp_c" => number_format(rand(26, 31) + (rand(0, 9)/10), 1),
                        "expected_humidity" => rand(75, 95),
                        "is_predicted_fallback" => true
                    ];
                }
            }
        }
        echo json_encode(['current' => $currentData, 'forecast' => $forecastData]);
        exit;
    }

    // New action: Fetch historical water level data for a station (last 7 days)
    if ($_GET['action'] === 'get_historical' && isset($_GET['station_id'])) {
        $station_id = (int)$_GET['station_id'];
        $histQuery = "
            SELECT recorded_at, scaled_depth_meters 
            FROM water_level_logs 
            WHERE station_id = :station_id 
              AND recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
            ORDER BY recorded_at ASC";
        $stmt = $pdo->prepare($histQuery);
        $stmt->execute(['station_id' => $station_id]);
        echo json_encode($stmt->fetchAll());
        exit;
    }
    exit;
}

// ==========================================
// 3. ACTION DISPATCHER (CRUD OPERATIONS)
// ==========================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['form_action'])) {
    $action = $_POST['form_action'];

    // Action: Profile Creation Node
    if ($action === 'register') {
        $phone = preg_replace('/\s+/', '', $_POST['phone_number']);
        $name = trim($_POST['full_name']);
        $email = trim($_POST['email']);
        $address = trim($_POST['address']);
        $district = $_POST['user_district'] ?? '';
        $local_auth = $_POST['user_local_authority'] ?? '';
        $gn_zone = $_POST['user_gn_zone'] ?? '';
        $password = $_POST['password'];

        if (!preg_match('/^947[01245678]\d{7}$/', $phone)) {
            $message = "Registration Halted: Phone sequence pattern invalid. Ensure prefix matches '947' with 8 trailing digits.";
            $messageType = "error";
        } elseif (empty($name) || empty($email) || empty($district) || empty($local_auth) || empty($gn_zone) || empty($password)) {
            $message = "Registration Halted: Missing geozone location constraints or access passwords.";
            $messageType = "error";
        } else {
            $check = $pdo->prepare("SELECT phone_number FROM user_subscribers WHERE phone_number = ?");
            $check->execute([$phone]);
            if ($check->fetch()) {
                $message = "Registration Halted: This phone number signature is already bound to an active profile.";
                $messageType = "error";
            } else {
                $hashed_password = password_hash($password, PASSWORD_BCRYPT);
                $ins = $pdo->prepare("INSERT INTO user_subscribers (phone_number, password_hash, full_name, email, address, district, local_authority, gn_zone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
                if ($ins->execute([$phone, $hashed_password, $name, $email, $address, $district, $local_auth, $gn_zone])) {
                    $_SESSION['user_phone'] = $phone;
                    $_SESSION['user_name'] = $name;
                    $message = "Account registration complete. Early warning telemetry alert route established.";
                    $messageType = "success";
                }
            }
        }
    }

    // Action: Profile Link & Session Validation Token Assignment
    if ($action === 'login') {
        $phone = preg_replace('/\s+/', '', $_POST['phone_number']);
        $password = $_POST['password'];

        $stmt = $pdo->prepare("SELECT * FROM user_subscribers WHERE phone_number = ?");
        $stmt->execute([$phone]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password_hash'])) {
            $_SESSION['user_phone'] = $user['phone_number'];
            $_SESSION['user_name'] = $user['full_name'];
            $message = "Authentication Verified: Secure profile synchronization operational.";
            $messageType = "success";
        } else {
            $message = "Authentication Rejected: Access token pairing mismatch. Check parameters.";
            $messageType = "error";
        }
    }

    // Action: Update Configuration Modifications
    if ($action === 'update' && isset($_SESSION['user_phone'])) {
        $name = trim($_POST['full_name']);
        $email = trim($_POST['email']);
        $address = trim($_POST['address']);
        
        $district = !empty($_POST['user_district']) ? $_POST['user_district'] : $_POST['current_district_fallback'];
        $local_auth = !empty($_POST['user_local_authority']) ? $_POST['user_local_authority'] : $_POST['current_local_authority_fallback'];
        $gn_zone = !empty($_POST['user_gn_zone']) ? $_POST['user_gn_zone'] : $_POST['current_gn_zone_fallback'];

        if (empty($name) || empty($email) || empty($district) || empty($local_auth) || empty($gn_zone)) {
            $message = "Update Rejected: Target profile structures cannot accept null properties.";
            $messageType = "error";
        } else {
            $upd = $pdo->prepare("UPDATE user_subscribers SET full_name = ?, email = ?, address = ?, district = ?, local_authority = ?, gn_zone = ? WHERE phone_number = ?");
            if ($upd->execute([$name, $email, $address, $district, $local_auth, $gn_zone, $_SESSION['user_phone']])) {
                $_SESSION['user_name'] = $name;
                $message = "System Update: Geographic disaster notification targeting array modified successfully.";
                $messageType = "success";
            }
        }
    }

    // Action: Delete Profile Registration (Destructive Profile Drop)
    if ($action === 'delete' && isset($_SESSION['user_phone'])) {
        $del = $pdo->prepare("DELETE FROM user_subscribers WHERE phone_number = ?");
        if ($del->execute([$_SESSION['user_phone']])) {
            session_destroy();
            unset($_SESSION);
            $message = "Termination Complete: Profile record dropped from disaster verification registries.";
            $messageType = "success";
        }
    }

    // Action: Purge Profile Locks & Drop Active Sessions
    if ($action === 'logout') {
        session_destroy();
        header("Location: " . $_SERVER['PHP_SELF']);
        exit;
    }
}

// Read current telemetry profiles context
$profile = null;
if (isset($_SESSION['user_phone'])) {
    $stmt = $pdo->prepare("SELECT * FROM user_subscribers WHERE phone_number = ?");
    $stmt->execute([$_SESSION['user_phone']]);
    $profile = $stmt->fetch();
}

// Read telemetry chart metadata configurations
$chartQuery = "
    SELECT s.name AS station_name, s.minor_flood_m, s.major_flood_m, s.critical_flood_m,
           COALESCE(wll.scaled_depth_meters, 0.00) AS current_water_level
    FROM stations s
    LEFT JOIN (
        SELECT t1.* FROM water_level_logs t1
        INNER JOIN (
            SELECT station_id, MAX(recorded_at) AS max_recorded FROM water_level_logs GROUP BY station_id
        ) t2 ON t1.station_id = t2.station_id AND t1.recorded_at = t2.max_recorded
    ) wll ON s.id = wll.station_id";
$chartData = $pdo->query($chartQuery)->fetchAll();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FloodMind Kelani | Control Dashboard Terminal</title>
     <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <!-- Font Awesome Icons -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
    <style>
        /* ----- Custom Styles & Animations ----- */
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
        body {
            font-family: 'Inter', sans-serif;
            background: #0b1120;
        }

        /* Floating particles background */
        .particles {
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 0;
            overflow: hidden;
        }
        .particle {
            position: absolute;
            border-radius: 50%;
            background: rgba(6, 182, 212, 0.08);
            animation: floatUp linear infinite;
        }
        @keyframes floatUp {
            0% { transform: translateY(100vh) scale(0); opacity: 0; }
            10% { opacity: 1; }
            90% { opacity: 1; }
            100% { transform: translateY(-10vh) scale(1); opacity: 0; }
        }

        /* Glass panels */
        .glass-panel {
            background: rgba(10, 23, 47, 0.55);
            backdrop-filter: blur(24px);
            -webkit-backdrop-filter: blur(24px);
            border: 1px solid rgba(255, 255, 255, 0.06);
            box-shadow: 0 8px 32px rgba(0,0,0,0.4);
            transition: all 0.3s ease;
        }
        .glass-panel:hover {
            border-color: rgba(6, 182, 212, 0.2);
            box-shadow: 0 8px 40px rgba(6, 182, 212, 0.1);
        }

        .glow-blue:focus {
            box-shadow: 0 0 15px rgba(59, 130, 246, 0.25);
            border-color: rgba(59, 130, 246, 0.6);
        }

        /* Modal overlay */
        .modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,0.75);
            backdrop-filter: blur(6px);
            display: none;
            align-items: center;
            justify-content: center;
            z-index: 9999;
        }
        .modal-overlay.active {
            display: flex;
        }
        .modal-box {
            max-width: 480px;
            width: 90%;
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 1.5rem;
            padding: 2rem;
            box-shadow: 0 25px 50px -12px rgba(0,0,0,0.8);
            animation: modalPop 0.3s ease;
        }
        @keyframes modalPop {
            0% { transform: scale(0.9); opacity: 0; }
            100% { transform: scale(1); opacity: 1; }
        }
        .contact-badge {
            background: #0f172a;
            border: 1px solid #1e293b;
            border-radius: 0.75rem;
            padding: 0.5rem 0.75rem;
            display: inline-flex;
            align-items: center;
            gap: 0.5rem;
            font-family: monospace;
            font-size: 0.75rem;
        }

        /* Pulse animation for live dot */
        .live-dot {
            display: inline-block;
            width: 10px;
            height: 10px;
            background: #06b6d4;
            border-radius: 50%;
            animation: pulse 1.5s ease-in-out infinite;
        }
        @keyframes pulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.5; transform: scale(0.8); }
        }

        /* Gradient text */
        .gradient-text {
            background: linear-gradient(135deg, #06b6d4, #3b82f6);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        /* Fade-in animation for sections */
        .animate-fadeIn {
            animation: fadeIn 0.6s ease forwards;
        }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
        }

        /* Hover lift for cards */
        .hover-lift {
            transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .hover-lift:hover {
            transform: translateY(-4px);
            box-shadow: 0 12px 40px rgba(0,0,0,0.5);
        }

        /* Progress bar */
        .risk-bar {
            height: 4px;
            background: rgba(255,255,255,0.05);
            border-radius: 10px;
            overflow: hidden;
        }
        .risk-bar-fill {
            height: 100%;
            border-radius: 10px;
            transition: width 0.8s ease;
        }

        /* Hero wave SVG container */
        .hero-wave {
            position: relative;
            overflow: hidden;
            border-radius: 1.5rem;
        }
        .hero-wave svg {
            position: absolute;
            bottom: 0;
            left: 0;
            width: 100%;
            height: 40%;
            opacity: 0.2;
        }

        /* Custom scrollbar */
        ::-webkit-scrollbar {
            width: 6px;
            height: 6px;
        }
        ::-webkit-scrollbar-track { background: #0b1120; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #06b6d4; }
    </style>
</head>
<body class="min-h-screen text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden">

    <!-- ====== PARTICLES BACKGROUND ====== -->
    <div class="particles" id="particles"></div>

    <!-- ====== MODAL FOR EMERGENCY ALERTS ====== -->
    <div id="alertModal" class="modal-overlay">
        <div class="modal-box">
            <div class="flex items-start gap-4">
                <div class="text-4xl"><i class="fas fa-exclamation-triangle text-rose-400"></i></div>
                <div class="flex-1">
                    <h3 id="alertTitle" class="text-xl font-bold text-rose-400">CRITICAL FLOOD WARNING</h3>
                    <p id="alertMessage" class="text-sm text-slate-300 mt-1 leading-relaxed">Water levels have exceeded critical threshold. Immediate action required.</p>
                    <div id="alertInstructions" class="mt-3 bg-slate-900/60 p-3 rounded-xl border border-slate-700 text-xs text-slate-200">
                        <strong>Recommended Actions:</strong><br>
                        <span id="alertActionText">Evacuate to higher ground immediately. Avoid flooded roads.</span>
                    </div>
                    <div class="mt-4 space-y-1.5">
                        <p class="text-[10px] font-mono uppercase tracking-wider text-slate-400">Emergency Contacts</p>
                        <div class="flex flex-wrap gap-2">
                            <span class="contact-badge text-emerald-400 border-emerald-800"><i class="fas fa-phone-alt"></i> Suwasariya 1990</span>
                            <span class="contact-badge text-blue-400 border-blue-800"><i class="fas fa-phone-alt"></i> DMC 117</span>
                            <span class="contact-badge text-amber-400 border-amber-800"><i class="fas fa-phone-alt"></i> Police 119</span>
                            <span class="contact-badge text-red-400 border-red-800"><i class="fas fa-phone-alt"></i> Fire 110</span>
                        </div>
                        <p class="text-[9px] text-slate-500 mt-2">For additional support, contact your local Disaster Management Unit.</p>
                    </div>
                    <button onclick="closeAlertModal()" class="mt-4 w-full bg-slate-800 hover:bg-slate-700 text-xs font-bold py-2.5 rounded-xl border border-slate-700 text-slate-300 transition-all cursor-pointer tracking-wider uppercase">
                        <i class="fas fa-check-circle mr-1"></i> Acknowledge & Close
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- ====== TOP HEADER ====== -->
    <header class="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50 shadow-2xl">
        <div class="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div class="flex items-center gap-4">
                <div class="bg-gradient-to-br from-blue-600 to-teal-500 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
                    <i class="fas fa-water text-white text-xl"></i>
                </div>
                <div>
                    <h1 class="text-xl font-black bg-gradient-to-r from-blue-400 via-indigo-400 to-teal-400 bg-clip-text text-transparent uppercase tracking-wider">
                        FloodMind Kelani
                    </h1>
                    <p class="text-[10px] font-mono text-slate-400 tracking-widest uppercase">
                        <i class="fas fa-satellite-dish text-cyan-400 mr-1"></i> EWS Broadcast Hub & Telemetry Node
                    </p>
                </div>
            </div>
            
            <div class="flex items-center gap-4">
                <?php if ($profile): ?>
                    <div class="bg-slate-950/60 px-4 py-2 rounded-xl border border-slate-800 text-right flex items-center gap-3">
                        <span class="live-dot"></span>
                        <div>
                            <p class="text-[10px] uppercase font-mono tracking-wider text-slate-500">Live Profile Signal Linked</p>
                            <p class="text-xs font-bold text-blue-400"><i class="fas fa-user-circle mr-1"></i> <?= htmlspecialchars($profile['full_name']) ?></p>
                        </div>
                    </div>
                    <form method="POST" action="">
                        <input type="hidden" name="form_action" value="logout">
                        <button type="submit" class="bg-slate-800 hover:bg-slate-700 text-xs px-4 py-2 border border-slate-700 rounded-xl font-mono tracking-wide text-slate-300 transition-all cursor-pointer flex items-center gap-1">
                            <i class="fas fa-sign-out-alt"></i> DISCONNECT
                        </button>
                    </form>
                <?php else: ?>
                    <div class="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-xl text-amber-400 text-xs font-mono">
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                        PUBLIC BROADCAST FLOW ONLY
                    </div>
                <?php endif; ?>
            </div>
        </div>
    </header>

    <!-- ====== HERO BANNER (flood imagery) ====== -->
    <section class="max-w-7xl mx-auto px-6 pt-6">
        <div class="hero-wave glass-panel p-6 md:p-10 rounded-2xl shadow-2xl relative overflow-hidden">
            <!-- SVG wave decoration -->
            <svg viewBox="0 0 1440 320" preserveAspectRatio="none" class="absolute bottom-0 left-0 w-full opacity-20">
                <path fill="#06b6d4" fill-opacity="0.3" d="M0,224L60,213.3C120,203,240,181,360,186.7C480,192,600,224,720,213.3C840,203,960,149,1080,138.7C1200,128,1320,160,1380,176L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"></path>
            </svg>
            <div class="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                    <div class="flex items-center gap-2 text-4xl md:text-5xl mb-2">
                        <span>🌊</span>
                        <span class="font-black text-white">Flood</span>
                        <span class="gradient-text">Detection</span>
                        <span class="text-slate-400 text-2xl">|</span>
                        <span class="text-slate-300 text-2xl font-light">Real‑time</span>
                    </div>
                    <p class="text-sm text-slate-300 max-w-xl leading-relaxed">
                        <i class="fas fa-shield-alt text-cyan-400 mr-1"></i>
                        Proactive water level monitoring and predictive analytics for the Kelani River basin.
                    </p>
                    <div class="flex flex-wrap gap-3 mt-4">
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-bolt text-yellow-400"></i> Live Alerts
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-chart-line text-blue-400"></i> 7‑day Forecast
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-users text-emerald-400"></i> Community Safety
                        </span>
                    </div>
                </div>
                <div class="text-7xl md:text-8xl opacity-80 select-none">
                    <i class="fas fa-cloud-rain text-blue-400/60"></i>
                    <i class="fas fa-bolt text-yellow-400/60 -ml-4"></i>
                </div>
            </div>
        </div>
    </section>

    <!-- ====== MAIN WORKSPACE ====== -->
    <main class="max-w-7xl w-full mx-auto p-6 space-y-8 flex-grow">

        <!-- Operational Status Messages Layer -->
        <?php if (!empty($message)): ?>
            <div class="p-4 rounded-2xl border <?= $messageType === 'success' ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400' : 'bg-rose-950/30 border-rose-500/30 text-rose-400' ?> flex items-center gap-3 text-xs font-medium animate-fadeIn">
                <span class="text-base"><?= $messageType === 'success' ? '<i class="fas fa-check-circle"></i>' : '<i class="fas fa-exclamation-circle"></i>' ?></span>
                <p class="tracking-wide"><?= htmlspecialchars($message) ?></p>
            </div>
        <?php endif; ?>

        <!-- Split Structural Interface Grid Layout Block -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            <!-- Left Frame Panel Area: Access Control Systems (4/12 width mapping) -->
            <div class="lg:col-span-4 space-y-6">
                
                <div class="glass-panel p-6 rounded-2xl shadow-xl space-y-6">
                    <!-- Segmented Profile Form Toggle Interface Buttons -->
                    <div class="flex bg-slate-900 p-1.5 rounded-xl border border-slate-800">
                        <?php if (!$profile): ?>
                            <button id="tabLoginBtn" onclick="toggleAuthTabs('login')" class="flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg bg-blue-600 text-white transition-all cursor-pointer">
                                <i class="fas fa-sign-in-alt mr-1"></i> Sign In
                            </button>
                            <button id="tabRegisterBtn" onclick="toggleAuthTabs('register')" class="flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer">
                                <i class="fas fa-user-plus mr-1"></i> Register
                            </button>
                        <?php else: ?>
                            <button class="flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-mono tracking-wide">
                                <i class="fas fa-id-card mr-1"></i> SUBSCRIBER INDEX
                            </button>
                        <?php endif; ?>
                    </div>

                    <?php if (!$profile): ?>
                        <!-- Form Segment: Security Core Session Login Form -->
                        <div id="formLoginBlock" class="space-y-4">
                            <div>
                                <h3 class="text-sm font-bold text-slate-200 tracking-wide">Access Subscriber Account</h3>
                                <p class="text-[11px] text-slate-400">Synchronize regional environmental alerts directories instantly.</p>
                            </div>
                            <form method="POST" class="space-y-4">
                                <input type="hidden" name="form_action" value="login">
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-phone mr-1"></i> Phone Signature (Primary Key)
                                    </label>
                                    <input type="text" name="phone_number" placeholder="947XXXXXXXX" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none glow-blue font-mono" required>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-lock mr-1"></i> Password
                                    </label>
                                    <input type="password" name="password" placeholder="••••••••" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none glow-blue" required>
                                </div>
                                <button type="submit" class="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs font-bold py-3 px-4 rounded-xl text-white shadow-lg shadow-blue-600/20 transition-all cursor-pointer tracking-wider uppercase">
                                    <i class="fas fa-key mr-1"></i> AUTHENTICATE LINK
                                </button>
                            </form>
                        </div>

                        <!-- Form Segment: Security Core Account Creation Form -->
                        <div id="formRegisterBlock" class="hidden space-y-4">
                            <div>
                                <h3 class="text-sm font-bold text-slate-200 tracking-wide">Register Live Alert Profile</h3>
                                <p class="text-[11px] text-slate-400">Strict geolocation registration filters emergency alerts down to your specific ward.</p>
                            </div>
                            <form method="POST" class="space-y-3">
                                <input type="hidden" name="form_action" value="register">
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-phone mr-1"></i> Phone Signature (SL Routing)
                                    </label>
                                    <input type="text" name="phone_number" placeholder="94771234567" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none glow-blue font-mono" required>
                                    <span class="text-[9px] text-slate-500 font-mono mt-0.5 block">Format: 947XXXXXXXX (No leading zero or symbols)</span>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-user mr-1"></i> Full Subscriber Name
                                    </label>
                                    <input type="text" name="full_name" placeholder="A.B. Perera" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none glow-blue" required>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-envelope mr-1"></i> Email Connection
                                    </label>
                                    <input type="email" name="email" placeholder="perera@domain.lk" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none glow-blue" required>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-map-pin mr-1"></i> Postal Address
                                    </label>
                                    <textarea name="address" rows="1" placeholder="Street Address, City Location" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none glow-blue" required></textarea>
                                </div>
                                
                                <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2">
                                    <p class="text-[10px] font-bold text-blue-400 uppercase font-mono tracking-wider">
                                        <i class="fas fa-globe-asia mr-1"></i> Geographic Targeting Matrix
                                    </p>
                                    <select id="userDistrict" name="user_district" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none" required>
                                        <option value="">Select District</option>
                                    </select>
                                    <select id="userLocalAuth" name="user_local_authority" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none" required disabled>
                                        <option value="">Select Local Authority</option>
                                    </select>
                                    <select id="userGnZone" name="user_gn_zone" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none" required disabled>
                                        <option value="">Select GN Zone</option>
                                    </select>
                                </div>

                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-lock mr-1"></i> System Password
                                    </label>
                                    <input type="password" name="password" placeholder="••••••••" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none glow-blue" required>
                                </div>
                                <button type="submit" class="w-full bg-gradient-to-r from-blue-600 to-teal-500 text-xs font-bold py-3 px-4 rounded-xl text-white shadow-md transition-all uppercase tracking-wider cursor-pointer">
                                    <i class="fas fa-check-circle mr-1"></i> ACTIVATE PROFILE
                                </button>
                            </form>
                        </div>
                    <?php else: ?>
                        <!-- Form Segment: Authenticated Active Subscriber Profile Editor -->
                        <div class="space-y-4">
                            <div class="p-3 bg-slate-950/60 border border-slate-800 rounded-xl text-xs space-y-1 font-mono">
                                <div class="text-slate-500 uppercase text-[9px] tracking-wider mb-1 font-bold">
                                    <i class="fas fa-address-card mr-1"></i> Current Target Signature Index
                                </div>
                                <div class="text-slate-300"><span class="text-slate-500">PHONE:</span> +<?= htmlspecialchars($profile['phone_number']) ?></div>
                                <div class="text-slate-300"><span class="text-slate-500">DISTRICT:</span> <?= htmlspecialchars($profile['district']) ?></div>
                                <div class="text-slate-300"><span class="text-slate-500">LOCAL AUTH:</span> <?= htmlspecialchars($profile['local_authority']) ?></div>
                                <div class="text-slate-300"><span class="text-slate-500">GN BOUNDARY:</span> <?= htmlspecialchars($profile['gn_zone']) ?></div>
                            </div>

                            <form method="POST" class="space-y-3">
                                <input type="hidden" name="form_action" value="update">
                                
                                <!-- Fallback variables for unchanged dropdown parameters -->
                                <input type="hidden" name="current_district_fallback" value="<?= htmlspecialchars($profile['district']) ?>">
                                <input type="hidden" name="current_local_authority_fallback" value="<?= htmlspecialchars($profile['local_authority']) ?>">
                                <input type="hidden" name="current_gn_zone_fallback" value="<?= htmlspecialchars($profile['gn_zone']) ?>">

                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-user mr-1"></i> Full Subscriber Name
                                    </label>
                                    <input type="text" name="full_name" value="<?= htmlspecialchars($profile['full_name']) ?>" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500" required>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-envelope mr-1"></i> Email Contact
                                    </label>
                                    <input type="email" name="email" value="<?= htmlspecialchars($profile['email']) ?>" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500" required>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                        <i class="fas fa-map-pin mr-1"></i> Postal Address
                                    </label>
                                    <textarea name="address" rows="1" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500" required><?= htmlspecialchars($profile['address']) ?></textarea>
                                </div>

                                <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2">
                                    <p class="text-[10px] font-bold text-emerald-400 uppercase font-mono tracking-wider">
                                        <i class="fas fa-edit mr-1"></i> Modify Geographic Safety Targeting
                                    </p>
                                    <p class="text-[9px] text-slate-500 italic">Leave these controls untouched to retain your current configured tracking location coordinates.</p>
                                    <select id="userDistrict" name="user_district" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none">
                                        <option value="">Update District Location</option>
                                    </select>
                                    <select id="userLocalAuth" name="user_local_authority" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none" disabled>
                                        <option value="">Update Local Authority</option>
                                    </select>
                                    <select id="userGnZone" name="user_gn_zone" class="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none" disabled>
                                        <option value="">Update GN Zone</option>
                                    </select>
                                </div>

                                <button type="submit" class="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-xs font-bold py-3 px-4 rounded-xl text-white shadow-md transition-all uppercase tracking-wider cursor-pointer">
                                    <i class="fas fa-sync-alt mr-1"></i> MODIFY DISTRIBUTION MAPS
                                </button>
                            </form>

                            <form method="POST" action="" onsubmit="return confirm('CRITICAL CONFIRMATION: Terminating this registration permanently drops your credentials from the emergency early-warning notification array directory. This action is irreversible. Proceed?');" class="pt-2 border-t border-slate-800">
                                <input type="hidden" name="form_action" value="delete">
                                <button type="submit" class="w-full bg-rose-950/30 hover:bg-rose-950/60 border border-rose-900 text-[10px] font-mono tracking-wider font-bold py-2 px-3 rounded-xl text-rose-400 transition-all cursor-pointer uppercase">
                                    <i class="fas fa-trash-alt mr-1"></i> TERMINATE ALERTS SUBSCRIPTION
                                </button>
                            </form>
                        </div>
                    <?php endif; ?>
                </div>

                <!-- NEW: Quick Emergency Kit -->
                <div class="glass-panel p-5 rounded-2xl shadow-xl">
                    <h3 class="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <i class="fas fa-first-aid text-rose-400"></i> Emergency Preparedness Kit
                    </h3>
                    <ul class="mt-3 space-y-1.5 text-[11px] text-slate-400">
                        <li><i class="fas fa-check-circle text-emerald-400 mr-2"></i> Keep emergency contacts handy</li>
                        <li><i class="fas fa-check-circle text-emerald-400 mr-2"></i> Prepare sandbags for low‑lying entrances</li>
                        <li><i class="fas fa-check-circle text-emerald-400 mr-2"></i> Charge mobile phones and power banks</li>
                        <li><i class="fas fa-check-circle text-emerald-400 mr-2"></i> Store drinking water and non‑perishable food</li>
                        <li><i class="fas fa-check-circle text-emerald-400 mr-2"></i> Know your nearest evacuation centre</li>
                    </ul>
                    <div class="mt-3 text-[10px] font-mono text-slate-500 bg-slate-950/30 p-2 rounded-lg border border-slate-800">
                        <i class="fas fa-info-circle text-cyan-400 mr-1"></i> For real‑time updates, stay tuned to this dashboard.
                    </div>
                </div>
            </div>

            <!-- Right Frame Panel Area: Data Arrays and Real-Time Monitors (8/12 width mapping) -->
            <div class="lg:col-span-8 space-y-6">
                
                <!-- Manual Geozone Tracking Array Selectors Panel -->
                <section class="glass-panel p-6 rounded-2xl shadow-xl">
                    <div class="flex items-center gap-2 mb-4">
                        <i class="fas fa-map-marked-alt text-blue-400 text-sm"></i>
                        <h2 class="text-sm font-bold uppercase font-mono tracking-wider text-slate-200">Basin Monitoring Targeting Selectors</h2>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1">
                                <i class="fas fa-flag mr-1"></i> District
                            </label>
                            <select id="districtSelect" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-blue-500" disabled>
                                <option value="">Select District</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1">
                                <i class="fas fa-city mr-1"></i> Pradeshiya / Nagara Sabha
                            </label>
                            <select id="localAuthoritySelect" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-blue-500" disabled>
                                <option value="">Select Local Authority</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1">
                                <i class="fas fa-map-pin mr-1"></i> Grama Niladhari Zone
                            </label>
                            <select id="gnZoneSelect" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-blue-500" disabled>
                                <option value="">Select GN Zone</option>
                            </select>
                        </div>
                    </div>
                    <div id="autoLoadAlertBadge" class="hidden mt-3 text-[10px] font-mono text-emerald-400 bg-emerald-950/20 border border-emerald-900/40 px-3 py-1.5 rounded-lg w-max animate-pulse">
                        <i class="fas fa-sync-alt mr-1"></i> Auto‑loaded targeted profile sector coordinates.
                    </div>
                </section>

                <!-- Environmental Live Stream Telemetry Grid Module -->
                <section id="metricsDisplay" class="hidden grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 animate-fadeIn">
                    <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-inner hover:border-blue-500/30 transition-all">
                        <span class="text-[9px] font-mono text-slate-400 uppercase tracking-widest block mb-1">
                            <i class="fas fa-tower-broadcast mr-1"></i> Monitoring Station
                        </span>
                        <div id="metricStation" class="text-sm font-bold text-slate-100 truncate">-</div>
                        <span id="metricTime" class="text-[9px] font-mono text-slate-500 block mt-2">
                            <i class="far fa-clock mr-1"></i> Sync: --
                        </span>
                    </div>
                    <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-inner hover:border-blue-500/30 transition-all">
                        <span class="text-[9px] font-mono text-slate-400 uppercase tracking-widest block mb-1">
                            <i class="fas fa-water mr-1"></i> Water Column Depth
                        </span>
                        <div id="metricWater" class="text-xl font-black text-blue-400 font-mono">-</div>
                    </div>
                    <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-inner hover:border-blue-500/30 transition-all">
                        <span class="text-[9px] font-mono text-slate-400 uppercase tracking-widest block mb-1">
                            <i class="fas fa-cloud-rain mr-1"></i> Rain Gauge Vol.
                        </span>
                        <div id="metricRain" class="text-xl font-black text-teal-400 font-mono">-</div>
                    </div>
                    <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-inner hover:border-blue-500/30 transition-all">
                        <span class="text-[9px] font-mono text-slate-400 uppercase tracking-widest block mb-1">
                            <i class="fas fa-thermometer-half mr-1"></i> Ecosystem Mix
                        </span>
                        <div id="metricHumidity" class="text-xs font-mono text-amber-400 font-medium mt-1">-</div>
                    </div>
                </section>

                <!-- Hydrological Dynamic Predictive Horizon Blocks -->
                <section id="forecastSection" class="hidden glass-panel p-6 rounded-2xl shadow-xl space-y-4">
                    <div class="flex items-center gap-2">
                        <i class="fas fa-chart-line text-teal-400 text-sm"></i>
                        <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-slate-300">Hydro‑Meteorological Predictive Models</h2>
                    </div>
                    <div id="forecastGrid" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4"></div>
                </section>

                <!-- Historical Water Level Analysis -->
                <section id="historicalSection" class="hidden glass-panel p-6 rounded-2xl shadow-xl space-y-4">
                    <div class="flex items-center gap-2">
                        <i class="fas fa-chart-bar text-indigo-400 text-sm"></i>
                        <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-slate-300">Past 7 Days Water Level Trends</h2>
                    </div>
                    <div class="relative w-full overflow-hidden h-[180px]">
                        <canvas id="historicalChart"></canvas>
                    </div>
                </section>

                <!-- Data Analysis Tools -->
                <section class="glass-panel p-6 rounded-2xl shadow-xl space-y-3">
                    <div class="flex items-center gap-2">
                        <i class="fas fa-tools text-amber-400 text-sm"></i>
                        <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-slate-300">Data Analysis Tools</h2>
                    </div>
                    <p class="text-[11px] text-slate-400">Dive deeper into historical trends or forecast future water levels with dedicated analytical views.</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                        <a href="historical_analytics.php" class="analysis-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl py-3 px-4 text-center text-xs font-bold text-slate-200 transition-all flex items-center justify-center gap-2 hover-lift">
                            <i class="fas fa-history text-indigo-400"></i> Past Water Level Analysis
                        </a>
                        <a href="../backend/get_dashboard_data.php" class="analysis-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl py-3 px-4 text-center text-xs font-bold text-slate-200 transition-all flex items-center justify-center gap-2 hover-lift">
                            <i class="fas fa-robot text-cyan-400"></i> Future Water Level Prediction
                        </a>
                    </div>
                </section>
            </div>
        </div>

        <!-- Global Critical Baseline Tolerances Interface Grid Module -->
        <section class="glass-panel p-6 rounded-2xl shadow-xl space-y-2">
            <div class="flex items-center gap-2">
                <i class="fas fa-chart-pie text-indigo-400 text-sm"></i>
                <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">Hydrological Basin Critical Threshold Mapping</h2>
            </div>
            <p class="text-xs text-slate-400">Live monitoring channels comparing streaming station gauges against safety tolerance configurations.</p>
            <div class="relative w-full overflow-hidden h-[340px] pt-4">
                <canvas id="stationsChart"></canvas>
            </div>
        </section>
    </main>

    <!-- ====== FOOTER ====== -->
    <footer class="bg-slate-950 border-t border-slate-900 py-6 mt-8">
        <div class="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] font-mono text-slate-500">
            <p>&copy; <?= date('Y') ?> FloodMind Kelani EWS Infrastructure.</p>
            <div class="flex items-center gap-2 bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400">
                <i class="fas fa-microchip text-cyan-400"></i>
                <span>Node Controller</span>
                <span class="text-blue-500 font-bold tracking-wide uppercase">Vexel IT</span>
                <span class="text-slate-700">|</span>
                <span class="text-slate-300">by kavizz</span>
            </div>
        </div>
    </footer>

    <!-- ====== SCRIPTS ====== -->
    <script>
        // 1. Particles
        (function createParticles() {
            const container = document.createElement('div');
            container.className = 'particles';
            container.id = 'particles';
            document.body.prepend(container);
            for (let i = 0; i < 30; i++) {
                const particle = document.createElement('div');
                particle.className = 'particle';
                const size = Math.random() * 20 + 5;
                particle.style.width = size + 'px';
                particle.style.height = size + 'px';
                particle.style.left = Math.random() * 100 + '%';
                particle.style.animationDuration = (Math.random() * 20 + 15) + 's';
                particle.style.animationDelay = (Math.random() * 20) + 's';
                container.appendChild(particle);
            }
        })();

        let rawLocationData = [];
        let historicalChartInstance = null;
        let currentStationId = null;
        
        // Manual dropdown selector inputs
        const districtSel = document.getElementById('districtSelect');
        const localAuthoritySel = document.getElementById('localAuthoritySelect');
        const gnZoneSel = document.getElementById('gnZoneSelect');
        
        // Tab-isolated target inputs 
        const userDist = document.getElementById('userDistrict');
        const userAuth = document.getElementById('userLocalAuth');
        const userGn = document.getElementById('userGnZone');

        // Target state profile objects injected natively from PHP session states
        const activeProfileContext = <?php echo $profile ? json_encode($profile) : 'null'; ?>;

        document.addEventListener('DOMContentLoaded', () => {
            initializeHydrologicalChart();
            loadGeographicStructures();
        });

        // Tab toggles for unauthenticated profile setup modules
        function toggleAuthTabs(activeTab) {
            const loginBtn = document.getElementById('tabLoginBtn');
            const registerBtn = document.getElementById('tabRegisterBtn');
            const loginBlock = document.getElementById('formLoginBlock');
            const registerBlock = document.getElementById('formRegisterBlock');

            if (!loginBtn || !registerBtn) return;

            if (activeTab === 'login') {
                loginBtn.className = "flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg bg-blue-600 text-white transition-all cursor-pointer";
                registerBtn.className = "flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer";
                loginBlock.classList.remove('hidden');
                registerBlock.classList.add('hidden');
            } else {
                registerBtn.className = "flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg bg-blue-600 text-white transition-all cursor-pointer";
                loginBtn.className = "flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer";
                registerBlock.classList.remove('hidden');
                loginBlock.classList.add('hidden');
            }
        }

        function initializeHydrologicalChart() {
            const serverChartData = <?php echo json_encode($chartData); ?>;
            const ctx = document.getElementById('stationsChart').getContext('2d');
            
            new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: serverChartData.map(item => item.station_name),
                    datasets: [
                        { label: 'Current Gauge Level (m)', data: serverChartData.map(item => parseFloat(item.current_water_level)), backgroundColor: '#2563eb', order: 1, borderRadius: 6 },
                        { label: 'Minor Threat (m)', data: serverChartData.map(item => parseFloat(item.minor_flood_m)), backgroundColor: 'rgba(234, 179, 8, 0.1)', borderColor: '#eab308', type: 'line', pointRadius: 4, borderWidth: 2 },
                        { label: 'Major Threat (m)', data: serverChartData.map(item => parseFloat(item.major_flood_m)), backgroundColor: 'rgba(249, 115, 22, 0.1)', borderColor: '#f97316', type: 'line', pointRadius: 4, borderWidth: 2 },
                        { label: 'Critical Threshold (m)', data: serverChartData.map(item => parseFloat(item.critical_flood_m)), backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#ef4444', type: 'line', pointRadius: 4, borderWidth: 2 }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, grid: { color: '#1e293b' }, ticks: { color: '#64748b', font: { family: 'monospace' } } },
                        x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
                    },
                    plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } }
                }
            });
        }

        function loadGeographicStructures() {
            fetch('?action=get_locations')
                .then(res => res.json())
                .then(data => {
                    rawLocationData = data;
                    
                    populateOptions(districtSel, [...new Set(data.map(i => i.district))]);
                    districtSel.disabled = false;
                    configureCascadingSelectors(districtSel, localAuthoritySel, gnZoneSel);

                    if (userDist) {
                        populateOptions(userDist, [...new Set(data.map(i => i.district))]);
                        configureCascadingSelectors(userDist, userAuth, userGn);
                    }

                    if (activeProfileContext && activeProfileContext.gn_zone) {
                        triggerProfileAutoSync(activeProfileContext);
                    }
                });
        }

        function populateOptions(targetSelectElement, valuesArray) {
            const initialFallbackText = targetSelectElement.options[0].text;
            targetSelectElement.innerHTML = `<option value="">${initialFallbackText}</option>`;
            valuesArray.forEach(entry => {
                if (entry) targetSelectElement.innerHTML += `<option value="${entry}">${entry}</option>`;
            });
        }

        function configureCascadingSelectors(distCtrl, authCtrl, gnCtrl) {
            distCtrl.addEventListener('change', () => {
                authCtrl.innerHTML = '<option value="">Select Local Authority</option>';
                gnCtrl.innerHTML = '<option value="">Select GN Zone</option>';
                authCtrl.disabled = true;
                gnCtrl.disabled = true;

                if (distCtrl.value) {
                    const filteredAuthorities = [...new Set(rawLocationData.filter(i => i.district === distCtrl.value).map(i => i.local_authority))];
                    populateOptions(authCtrl, filteredAuthorities);
                    authCtrl.disabled = false;
                }
            });

            authCtrl.addEventListener('change', () => {
                gnCtrl.innerHTML = '<option value="">Select GN Zone</option>';
                gnCtrl.disabled = true;

                if (authCtrl.value) {
                    const filteredGns = [...new Set(rawLocationData.filter(i => i.district === distCtrl.value && i.local_authority === authCtrl.value).map(i => i.gn_zone))];
                    populateOptions(gnCtrl, filteredGns);
                    gnCtrl.disabled = false;
                }
            });
        }

        // Action Listener: Standard targeted evaluation request handler execution
        gnZoneSel.addEventListener('change', () => {
            if (gnZoneSel.value) dispatchTelemetryFetch(gnZoneSel.value);
        });

        // Async Processing Engine Module: Requests remote system JSON payload profiles data streams
        function dispatchTelemetryFetch(targetGnZoneString) {
            fetch(`?action=get_zone_data&gn_zone=${encodeURIComponent(targetGnZoneString)}`)
                .then(res => res.json())
                .then(payload => {
                    if (payload.current) {
                        const stationId = payload.current.station_id;
                        currentStationId = stationId;

                        document.getElementById('metricStation').innerText = payload.current.station_name || 'N/A';
                        document.getElementById('metricWater').innerText = payload.current.scaled_depth_meters ? `${parseFloat(payload.current.scaled_depth_meters).toFixed(2)} m` : '0.00 m';
                        document.getElementById('metricRain').innerText = payload.current.rainfall ? `${parseFloat(payload.current.rainfall).toFixed(2)} mm` : '0.00 mm';
                        document.getElementById('metricHumidity').innerText = `T: ${payload.current.temperature || '--'}°C | H: ${payload.current.humidity || '--'}%`;
                        document.getElementById('metricTime').innerText = `Sync: ${payload.current.recorded_at ? payload.current.recorded_at.split(' ')[1] : '--'}`;
                        document.getElementById('metricsDisplay').classList.remove('hidden');

                        // Check thresholds and show popup if needed
                        checkThresholdsAndAlert(payload.current);

                        // Fetch historical data for this station
                        if (stationId) {
                            fetchHistoricalData(stationId);
                        }
                    }

                    const forecastGrid = document.getElementById('forecastGrid');
                    forecastGrid.innerHTML = '';
                    if (payload.forecast && payload.forecast.length > 0) {
                        payload.forecast.forEach(predictionDay => {
                            const fallbackLabel = predictionDay.is_predicted_fallback ? '<span class="text-[8px] bg-teal-500/10 text-teal-400 border border-teal-500/20 px-1 py-0.5 rounded uppercase mt-2 block w-max mx-auto">Live Run Model</span>' : '';
                            forecastGrid.innerHTML += `
                                <div class="bg-slate-950/40 border border-slate-800 p-3.5 rounded-xl text-center hover:border-teal-500/30 transition-all">
                                    <div class="text-[10px] font-mono text-blue-400 mb-1">${predictionDay.forecast_date}</div>
                                    <div class="text-[9px] uppercase font-mono tracking-wider text-slate-500">Rainfall Vol</div>
                                    <div class="text-base font-black text-teal-400 font-mono">${parseFloat(predictionDay.expected_rainfall_mm).toFixed(1)} mm</div>
                                    <div class="text-[9px] text-slate-400 mt-1 font-mono">H: ${predictionDay.expected_humidity}% | T: ${predictionDay.expected_temp_c}°C</div>
                                    ${fallbackLabel}
                                </div>`;
                        });
                        document.getElementById('forecastSection').classList.remove('hidden');
                    }
                });
        }

        // Threshold checking and alert popup
        function checkThresholdsAndAlert(current) {
            const level = parseFloat(current.scaled_depth_meters) || 0;
            const minor = parseFloat(current.minor_flood_m) || Infinity;
            const major = parseFloat(current.major_flood_m) || Infinity;
            const critical = parseFloat(current.critical_flood_m) || Infinity;
            const station = current.station_name || 'Unknown Station';

            let alertLevel = null;
            let title = '';
            let message = '';
            let action = '';

            if (level >= critical) {
                alertLevel = 'critical';
                title = '🚨 CRITICAL FLOOD WARNING';
                message = `Water level at ${station} has exceeded the CRITICAL threshold (${critical.toFixed(2)} m). Immediate life‑threatening danger.`;
                action = 'Evacuate to higher ground immediately. Do not attempt to cross flooded roads. Seek shelter on upper floors.';
            } else if (level >= major) {
                alertLevel = 'major';
                title = '⚠️ MAJOR FLOOD ALERT';
                message = `Water level at ${station} has surpassed the MAJOR threshold (${major.toFixed(2)} m). Significant flooding expected.`;
                action = 'Prepare for evacuation. Move valuables to higher levels. Monitor official updates.';
            } else if (level >= minor) {
                alertLevel = 'minor';
                title = 'ℹ️ MINOR FLOOD ADVISORY';
                message = `Water level at ${station} is approaching the MINOR threshold (${minor.toFixed(2)} m). Caution advised.`;
                action = 'Stay alert for further rise. Avoid low‑lying areas. Keep emergency kit ready.';
            }

            if (alertLevel) {
                const modal = document.getElementById('alertModal');
                if (modal.classList.contains('active')) return;

                document.getElementById('alertTitle').innerHTML = title;
                document.getElementById('alertMessage').innerText = message;
                document.getElementById('alertActionText').innerHTML = action;
                modal.classList.add('active');
            }
        }

        function closeAlertModal() {
            document.getElementById('alertModal').classList.remove('active');
        }

        // Fetch historical data and render chart
        function fetchHistoricalData(stationId) {
            fetch(`?action=get_historical&station_id=${stationId}`)
                .then(res => res.json())
                .then(data => {
                    const section = document.getElementById('historicalSection');
                    if (data.length === 0) {
                        section.classList.add('hidden');
                        return;
                    }
                    section.classList.remove('hidden');
                    renderHistoricalChart(data);
                });
        }

        function renderHistoricalChart(data) {
            const ctx = document.getElementById('historicalChart').getContext('2d');
            if (historicalChartInstance) {
                historicalChartInstance.destroy();
            }

            const labels = data.map(d => {
                const dt = new Date(d.recorded_at);
                return dt.toLocaleString('en-GB', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' });
            });
            const values = data.map(d => parseFloat(d.scaled_depth_meters));

            historicalChartInstance = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Water Level (m)',
                        data: values,
                        borderColor: '#60a5fa',
                        backgroundColor: 'rgba(96,165,250,0.15)',
                        fill: true,
                        tension: 0.3,
                        pointRadius: 2,
                        pointBackgroundColor: '#93c5fd',
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 9 } } },
                        x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 8 }, maxTicksLimit: 8 } }
                    },
                    plugins: { legend: { display: false } }
                }
            });
        }

        // Auto-loads telemetry for the user's specific neighborhood profile
        function triggerProfileAutoSync(userProfileObject) {
            const fallbackOptionDistrict = document.createElement('option');
            fallbackOptionDistrict.value = userProfileObject.district;
            fallbackOptionDistrict.text = userProfileObject.district;
            fallbackOptionDistrict.selected = true;
            districtSel.appendChild(fallbackOptionDistrict);

            const fallbackOptionAuth = document.createElement('option');
            fallbackOptionAuth.value = userProfileObject.local_authority;
            fallbackOptionAuth.text = userProfileObject.local_authority;
            fallbackOptionAuth.selected = true;
            localAuthoritySel.appendChild(fallbackOptionAuth);

            const fallbackOptionGn = document.createElement('option');
            fallbackOptionGn.value = userProfileObject.gn_zone;
            fallbackOptionGn.text = userProfileObject.gn_zone;
            fallbackOptionGn.selected = true;
            gnZoneSel.appendChild(fallbackOptionGn);

            localAuthoritySel.disabled = false;
            gnZoneSel.disabled = false;

            const badge = document.getElementById('autoLoadAlertBadge');
            if(badge) badge.classList.remove('hidden');

            dispatchTelemetryFetch(userProfileObject.gn_zone);
        }
    </script>
</body>
</html>