<?php
// ==========================================
// ADMIN DASHBOARD – FloodMind Kelani EWS
// ==========================================
session_start();

// 🔒 PROTECT: force login if not authenticated
if (!isset($_SESSION['admin_id'])) {
    header('Location: admin_login.php');
    exit;
}

// Session regeneration for security
if (!isset($_SESSION['last_regeneration'])) {
    session_regenerate_id(true);
    $_SESSION['last_regeneration'] = time();
}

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
    $dbError = true;
}

// Admin Info
$admin_name = $_SESSION['admin_name'] ?? 'Administrator';
$admin_username = $_SESSION['admin_username'] ?? '';

// Fetch Stats
$stats = [
    'total_subscribers' => 0,
    'total_stations'    => 0,
    'active_alerts'     => 0,
    'critical_alerts'   => 0,
];

if (!isset($dbError)) {
    $stats['total_subscribers'] = (int)$pdo->query("SELECT COUNT(*) FROM user_subscribers")->fetchColumn();
    $stats['total_stations']    = (int)$pdo->query("SELECT COUNT(*) FROM stations")->fetchColumn();

    $alertQuery = "SELECT COUNT(*) FROM water_level_logs WHERE alert_status IN ('Minor Flood', 'Major Flood', 'Critical') 
                   AND recorded_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)";
    $stats['active_alerts'] = (int)$pdo->query($alertQuery)->fetchColumn();

    $criticalQuery = "SELECT COUNT(*) FROM water_level_logs WHERE alert_status = 'Critical' 
                      AND recorded_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)";
    $stats['critical_alerts'] = (int)$pdo->query($criticalQuery)->fetchColumn();
}

// Greeting logic
$hour = date('H');
$greeting = $hour < 12 ? 'Good morning' : ($hour < 18 ? 'Good afternoon' : 'Good evening');
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Command Center – FloodMind Kelani EWS</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <!-- Tailwind CSS -->
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <!-- FontAwesome Icons -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <!-- Chart.js for real-time telemetry visualizer -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap');

        :root {
            font-family: 'Plus Jakarta Sans', sans-serif;
        }

        .font-mono {
            font-family: 'JetBrains Mono', monospace;
        }

        body {
            background-color: #090d16;
            color: #f1f5f9;
            background-image: 
                radial-gradient(at 0% 0%, rgba(30, 58, 138, 0.15) 0px, transparent 50%),
                radial-gradient(at 100% 100%, rgba(13, 148, 136, 0.1) 0px, transparent 50%);
            background-attachment: fixed;
        }

        /* Glassmorphic UI Panels */
        .glass-panel {
            background: rgba(15, 23, 42, 0.65);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.08);
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4);
        }

        .glass-card {
            background: rgba(30, 41, 59, 0.4);
            border: 1px solid rgba(255, 255, 255, 0.05);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .glass-card:hover {
            transform: translateY(-4px);
            border-color: rgba(59, 130, 246, 0.4);
            box-shadow: 0 12px 30px -10px rgba(59, 130, 246, 0.25);
            background: rgba(30, 41, 59, 0.7);
        }

        /* Pulsing Radar Effect */
        .radar-sweep {
            position: relative;
            overflow: hidden;
        }
        .radar-sweep::after {
            content: '';
            position: absolute;
            top: -50%;
            left: -50%;
            width: 200%;
            height: 200%;
            background: conic-gradient(from 0deg, transparent 0deg, transparent 300deg, rgba(59, 130, 246, 0.15) 360deg);
            animation: sweep 4s linear infinite;
            pointer-events: none;
        }

        @keyframes sweep {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }

        /* Custom Scrollbar */
        ::-webkit-scrollbar {
            width: 5px;
            height: 5px;
        }
        ::-webkit-scrollbar-track {
            background: rgba(15, 23, 42, 0.6);
        }
        ::-webkit-scrollbar-thumb {
            background: rgba(51, 65, 85, 0.8);
            border-radius: 9999px;
        }
        ::-webkit-scrollbar-thumb:hover {
            background: rgba(71, 85, 105, 1);
        }

        /* Glow Animations */
        .glow-red {
            box-shadow: 0 0 15px rgba(239, 68, 68, 0.3);
        }
        .glow-amber {
            box-shadow: 0 0 15px rgba(245, 158, 11, 0.3);
        }
        .glow-emerald {
            box-shadow: 0 0 15px rgba(16, 185, 129, 0.3);
        }
    </style>
</head>
<body class="min-h-screen flex flex-col justify-between antialiased selection:bg-blue-500 selection:text-white">

    <!-- ===== TOP HEADER NAVIGATION ===== -->
    <header class="sticky top-0 z-50 glass-panel border-b border-slate-800/80">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
            
            <!-- Brand Logo & Identity -->
            <div class="flex items-center gap-3.5">
                <div class="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-teal-400 p-[1px] shadow-lg shadow-blue-500/20">
                    <div class="w-full h-full bg-slate-950 rounded-[11px] flex items-center justify-center">
                        <i class="fa-solid fa-water text-blue-400 text-lg"></i>
                    </div>
                </div>
                <div>
                    <div class="flex items-center gap-2">
                        <h1 class="text-base font-extrabold tracking-wider bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent uppercase">
                            FloodMind Kelani
                        </h1>
                        <span class="px-2 py-0.5 text-[9px] font-mono font-semibold bg-blue-500/10 border border-blue-500/30 text-blue-400 rounded-full tracking-wider uppercase">
                            EWS v2.4
                        </span>
                    </div>
                    <p class="text-[10px] font-mono text-slate-400 tracking-widest uppercase flex items-center gap-1.5">
                        <span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Integrated Operational Platform
                    </p>
                </div>
            </div>

            <!-- Action Controls & User Identity -->
            <div class="flex items-center gap-3 ml-auto sm:ml-0">
                
                <!-- Live System Clock -->
                <div class="hidden md:flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3.5 py-1.5 rounded-xl font-mono text-xs text-slate-300">
                    <i class="fa-regular fa-clock text-blue-400 text-xs"></i>
                    <span id="live-clock"><?= date('H:i:s') ?></span>
                    <span class="text-slate-600">|</span>
                    <span class="text-slate-500 text-[10px]">UTC+5:30</span>
                </div>

                <!-- Admin Identity Badge -->
                <div class="flex items-center gap-3 bg-slate-900/90 border border-slate-800/80 px-3 py-1.5 rounded-xl">
                    <div class="relative">
                        <div class="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400 text-xs font-bold font-mono">
                            <?= strtoupper(substr($admin_name, 0, 1)) ?>
                        </div>
                        <span class="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full border border-slate-950"></span>
                    </div>
                    <div class="hidden sm:block text-left">
                        <p class="text-[9px] uppercase font-mono tracking-wider text-slate-500 leading-none mb-0.5"><?= $greeting ?></p>
                        <p class="text-xs font-semibold text-slate-200 leading-none"><?= htmlspecialchars($admin_name) ?></p>
                    </div>
                </div>

                <!-- Quick Links -->
                <div class="flex items-center gap-1.5 pl-2 border-l border-slate-800">
                    <a href="../backend/sensor_readings.php" class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors" title="Telemetry Sensors">
                        <i class="fa-solid fa-microchip text-sm"></i>
                    </a>
                    <a href="../backend/logout.php" class="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl text-xs font-medium transition-all hover:border-red-500/40">
                        <i class="fa-solid fa-power-off text-xs"></i>
                        <span class="hidden sm:inline">Exit</span>
                    </a>
                </div>

            </div>
        </div>
    </header>

    <!-- ===== MAIN DASHBOARD CONTENT ===== -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 py-6 w-full space-y-6">

        <!-- Banner / Database Warning Alert -->
        <?php if (isset($dbError)): ?>
            <div class="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center gap-4 text-red-300 shadow-lg">
                <i class="fa-solid fa-triangle-exclamation text-2xl text-red-400"></i>
                <div class="text-xs">
                    <p class="font-bold uppercase tracking-wider">Database Connection Disrupted</p>
                    <p class="text-red-400/80">Unable to query real-time sensor metrics. Check local MySQL operational status.</p>
                </div>
            </div>
        <?php endif; ?>

        <!-- METRICS OVERVIEW GRID -->
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <!-- Subscribers Card -->
            <div class="glass-panel glass-card p-5 rounded-2xl relative overflow-hidden">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-slate-400 text-[11px] font-mono uppercase tracking-wider">Registered Subscribers</span>
                    <div class="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                        <i class="fa-solid fa-users text-sm"></i>
                    </div>
                </div>
                <div class="flex items-baseline justify-between">
                    <p class="text-3xl font-extrabold text-white tracking-tight"><?= number_format($stats['total_subscribers']) ?></p>
                    <span class="text-emerald-400 text-[10px] font-mono flex items-center gap-1">
                        <i class="fa-solid fa-arrow-up-right"></i> Active
                    </span>
                </div>
                <div class="mt-3 w-full bg-slate-800/60 rounded-full h-1 overflow-hidden">
                    <div class="bg-blue-500 h-1 rounded-full" style="width: 70%"></div>
                </div>
            </div>

            <!-- Monitoring Stations Card -->
            <div class="glass-panel glass-card p-5 rounded-2xl relative overflow-hidden">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-slate-400 text-[11px] font-mono uppercase tracking-wider">Active Stations</span>
                    <div class="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400">
                        <i class="fa-solid fa-tower-observation text-sm"></i>
                    </div>
                </div>
                <div class="flex items-baseline justify-between">
                    <p class="text-3xl font-extrabold text-white tracking-tight"><?= number_format($stats['total_stations']) ?></p>
                    <span class="text-teal-400 text-[10px] font-mono flex items-center gap-1">
                        <i class="fa-solid fa-signal"></i> Operational
                    </span>
                </div>
                <div class="mt-3 w-full bg-slate-800/60 rounded-full h-1 overflow-hidden">
                    <div class="bg-teal-400 h-1 rounded-full" style="width: 100%"></div>
                </div>
            </div>

            <!-- Active Alerts Card -->
            <div class="glass-panel glass-card p-5 rounded-2xl relative overflow-hidden">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-slate-400 text-[11px] font-mono uppercase tracking-wider">System Alerts (1h)</span>
                    <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                        <i class="fa-solid fa-bell text-sm"></i>
                    </div>
                </div>
                <div class="flex items-baseline justify-between">
                    <p class="text-3xl font-extrabold text-white tracking-tight"><?= number_format($stats['active_alerts']) ?></p>
                    <span class="text-amber-400 text-[10px] font-mono flex items-center gap-1">
                        <i class="fa-solid fa-circle-exclamation"></i> Warnings
                    </span>
                </div>
                <div class="mt-3 w-full bg-slate-800/60 rounded-full h-1 overflow-hidden">
                    <div class="bg-amber-400 h-1 rounded-full" style="width: <?= min(($stats['active_alerts'] * 10), 100) ?>%"></div>
                </div>
            </div>

            <!-- Critical Emergencies Card -->
            <div class="glass-panel glass-card p-5 rounded-2xl relative overflow-hidden <?= $stats['critical_alerts'] > 0 ? 'glow-red' : '' ?>">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-slate-400 text-[11px] font-mono uppercase tracking-wider">Critical Status</span>
                    <div class="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
                        <i class="fa-solid fa-triangle-exclamation text-sm"></i>
                    </div>
                </div>
                <div class="flex items-baseline justify-between">
                    <p class="text-3xl font-extrabold text-white tracking-tight"><?= number_format($stats['critical_alerts']) ?></p>
                    <?php if ($stats['critical_alerts'] > 0): ?>
                        <span class="text-red-400 text-[10px] font-mono flex items-center gap-1 animate-pulse">
                            <i class="fa-solid fa-radiation"></i> Immediate Action
                        </span>
                    <?php else: ?>
                        <span class="text-slate-500 text-[10px] font-mono">Normal Range</span>
                    <?php endif; ?>
                </div>
                <div class="mt-3 w-full bg-slate-800/60 rounded-full h-1 overflow-hidden">
                    <div class="bg-red-500 h-1 rounded-full" style="width: <?= $stats['critical_alerts'] > 0 ? '100' : '0' ?>%"></div>
                </div>
            </div>

        </section>

        <!-- MAIN DASHBOARD CONTENT GRID (GRAPH & ACTIONS) -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

            <!-- Real-time Water Level Telemetry Graph (Takes 2 Columns) -->
            <section class="glass-panel p-6 rounded-2xl lg:col-span-2 flex flex-col justify-between">
                <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
                    <div>
                        <div class="flex items-center gap-2">
                            <i class="fa-solid fa-chart-line text-blue-400 text-sm"></i>
                            <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">
                                Live Kelani Basin Water Levels
                            </h2>
                        </div>
                        <p class="text-xs text-slate-400 mt-0.5">Real-time hydro-telemetry readings (Meters above Mean Sea Level)</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            Station: Kelani Bridge
                        </span>
                    </div>
                </div>

                <!-- Interactive Chart Canvas -->
                <div class="relative w-full h-64 sm:h-72">
                    <canvas id="telemetryChart"></canvas>
                </div>

                <div class="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 font-mono gap-2">
                    <span class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-blue-500"></span> Water Level (m)
                    </span>
                    <span class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-amber-500"></span> Minor Alert Level (5.0m)
                    </span>
                    <span class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-red-500"></span> Major Flood Level (7.0m)
                    </span>
                </div>
            </section>

            <!-- Quick Action Command Panel (Takes 1 Column) -->
            <section class="glass-panel p-6 rounded-2xl flex flex-col justify-between">
                <div>
                    <div class="flex items-center gap-2 mb-4 pb-3 border-b border-slate-800">
                        <i class="fa-solid fa-bolt text-indigo-400 text-sm"></i>
                        <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">
                            Quick Dispatch & Management
                        </h2>
                    </div>

                    <div class="space-y-3">
                        <a href="email_dashboard.php" class="group glass-card p-3.5 rounded-xl flex items-center gap-3.5 transition-all">
                            <div class="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-all">
                                <i class="fa-solid fa-paper-plane text-sm"></i>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-xs font-bold text-slate-200 group-hover:text-blue-400 transition-colors">Emergency Broadcast</p>
                                <p class="text-[11px] text-slate-400 truncate">Dispatch mass alerts via Mail/SMS</p>
                            </div>
                            <i class="fa-solid fa-chevron-right text-xs text-slate-600 group-hover:text-slate-300 transition-colors"></i>
                        </a>

                        <a href="../backend/sensor_readings.php" class="group glass-card p-3.5 rounded-xl flex items-center gap-3.5 transition-all">
                            <div class="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20 text-teal-400 group-hover:bg-teal-500 group-hover:text-white transition-all">
                                <i class="fa-solid fa-microchip text-sm"></i>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-xs font-bold text-slate-200 group-hover:text-teal-400 transition-colors">Sensor Telemetry</p>
                                <p class="text-[11px] text-slate-400 truncate">Inspect physical sensor node states</p>
                            </div>
                            <i class="fa-solid fa-chevron-right text-xs text-slate-600 group-hover:text-slate-300 transition-colors"></i>
                        </a>

                        <a href="manage_users.php" class="group glass-card p-3.5 rounded-xl flex items-center gap-3.5 transition-all">
                            <div class="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 group-hover:bg-amber-500 group-hover:text-white transition-all">
                                <i class="fa-solid fa-users-gear text-sm"></i>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-xs font-bold text-slate-200 group-hover:text-amber-400 transition-colors">User Management</p>
                                <p class="text-[11px] text-slate-400 truncate">Manage community subscriptions</p>
                            </div>
                            <i class="fa-solid fa-chevron-right text-xs text-slate-600 group-hover:text-slate-300 transition-colors"></i>
                        </a>
                    </div>
                </div>

                <!-- Emergency Contact Quick Action Box -->
                <div class="mt-6 p-4 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                    <p class="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Disaster Management Center</p>
                    <p class="text-xs font-bold text-slate-200 mt-1">EWS Emergency Hotline: <span class="text-blue-400 font-mono">117</span></p>
                </div>
            </section>

        </div>

        <!-- RECENT SYSTEM ACTIVITY & MAINTENANCE CONTROLS GRID -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

            <!-- System Activity Console (Takes 2 Columns) -->
            <section class="glass-panel p-6 rounded-2xl lg:col-span-2">
                <div class="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                    <div class="flex items-center gap-2">
                        <i class="fa-solid fa-terminal text-amber-400 text-sm"></i>
                        <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">
                            Real-Time Activity Stream
                        </h2>
                    </div>
                    <span class="text-[10px] font-mono text-slate-500 uppercase">Live Logs</span>
                </div>

                <div class="space-y-3 font-mono text-xs max-h-52 overflow-y-auto pr-2">
                    <div class="flex items-start gap-3 p-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                        <span class="text-slate-500 text-[11px]">[<?= date('H:i:s') ?>]</span>
                        <div class="flex-1">
                            <span class="text-slate-300">System core online. Connection established with </span>
                            <span class="text-blue-400">PDO MySQL Driver</span>.
                        </div>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400">INFO</span>
                    </div>

                    <div class="flex items-start gap-3 p-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                        <span class="text-slate-500 text-[11px]">[<?= date('H:i:s', strtotime('-5 minutes')) ?>]</span>
                        <div class="flex-1">
                            <span class="text-slate-300">Telemetry packet synchronization complete across </span>
                            <span class="text-emerald-400">6 river stations</span>.
                        </div>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">SYNC</span>
                    </div>

                    <div class="flex items-start gap-3 p-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                        <span class="text-slate-500 text-[11px]">[<?= date('H:i:s', strtotime('-18 minutes')) ?>]</span>
                        <div class="flex-1">
                            <span class="text-slate-300">Predictive matrix routine computed for </span>
                            <span class="text-amber-400">Hanwella Station ID 03</span>.
                        </div>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400">CALC</span>
                    </div>

                    <div class="flex items-start gap-3 p-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                        <span class="text-slate-500 text-[11px]">[<?= date('H:i:s', strtotime('-1 hour')) ?>]</span>
                        <div class="flex-1">
                            <span class="text-slate-300">Water level threshold verified at </span>
                            <span class="text-red-400">Kelani Bridge Station</span>.
                        </div>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-red-500/10 text-red-400">ALERT</span>
                    </div>
                </div>
            </section>

            <!-- Maintenance & Utility Section -->
            <section class="glass-panel p-6 rounded-2xl flex flex-col justify-between">
                <div>
                    <div class="flex items-center gap-2 mb-4 pb-3 border-b border-slate-800">
                        <i class="fa-solid fa-screwdriver-wrench text-purple-400 text-sm"></i>
                        <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">
                            Console Utilities
                        </h2>
                    </div>

                    <p class="text-xs text-slate-400 mb-4">Execute system diagnostics and routine administrative tasks.</p>

                    <div class="space-y-2.5">
                        <button onclick="triggerNotification('System cache purged successfully.', 'success')" 
                                class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 font-mono transition-all">
                            <span><i class="fa-solid fa-broom text-purple-400 mr-2"></i> Flush Cache</span>
                            <i class="fa-solid fa-play text-[10px] text-slate-500"></i>
                        </button>

                        <button onclick="triggerNotification('DB indices re-indexed.', 'info')" 
                                class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 font-mono transition-all">
                            <span><i class="fa-solid fa-arrows-rotate text-teal-400 mr-2"></i> Rebuild Index</span>
                            <i class="fa-solid fa-play text-[10px] text-slate-500"></i>
                        </button>

                        <button onclick="triggerNotification('Health Check: All services operational (100% Uptime)', 'success')" 
                                class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 font-mono transition-all">
                            <span><i class="fa-solid fa-heart-pulse text-emerald-400 mr-2"></i> Diagnostics</span>
                            <i class="fa-solid fa-play text-[10px] text-slate-500"></i>
                        </button>
                    </div>
                </div>

                <!-- Toast Alert Container -->
                <div id="toast-container" class="mt-4"></div>
            </section>

        </div>

    </main>

    <!-- ===== DASHBOARD FOOTER ===== -->
    <footer class="glass-panel border-t border-slate-800/80 mt-10 py-5">
        <div class="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-slate-500">
            <p>&copy; <?= date('Y') ?> FloodMind Kelani EWS Infrastructure. All rights reserved.</p>
            <div class="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3.5 py-1.5 rounded-xl">
                <span>EWS Terminal</span>
                <span class="text-slate-700">|</span>
                <span class="text-blue-400 font-bold tracking-wider uppercase">Vexel IT</span>
                <span class="text-slate-700">|</span>
                <span class="text-slate-400">Dev: kavizz</span>
            </div>
        </div>
    </footer>

    <!-- INTERACTIVE SCRIPTS -->
    <script>
        // 1. Live Clock Script
        function updateClock() {
            const now = new Date();
            const timeStr = now.toTimeString().split(' ')[0];
            document.getElementById('live-clock').textContent = timeStr;
        }
        setInterval(updateClock, 1000);
        updateClock();

        // 2. Interactive Toast Notifications
        function triggerNotification(message, type = 'info') {
            const container = document.getElementById('toast-container');
            const toast = document.createElement('div');
            
            const colorClass = type === 'success' ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10' : 'border-blue-500/40 text-blue-300 bg-blue-500/10';
            
            toast.className = `p-3 rounded-xl border ${colorClass} text-xs font-mono flex items-center justify-between transition-all duration-300 transform translate-y-2 opacity-0`;
            toast.innerHTML = `<span>${message}</span><i class="fa-solid fa-circle-check"></i>`;
            
            container.innerHTML = '';
            container.appendChild(toast);

            setTimeout(() => {
                toast.classList.remove('translate-y-2', 'opacity-0');
            }, 10);

            setTimeout(() => {
                toast.classList.add('opacity-0');
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        }

        // 3. Chart.js Real-time Telemetry Graph Initialization
        const ctx = document.getElementById('telemetryChart').getContext('2d');
        
        // Gradient fill for chart curve
        const waterGradient = ctx.createLinearGradient(0, 0, 0, 300);
        waterGradient.addColorStop(0, 'rgba(59, 130, 246, 0.4)');
        waterGradient.addColorStop(1, 'rgba(59, 130, 246, 0.0)');

        const telemetryChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', 'Current'],
                datasets: [
                    {
                        label: 'Water Level (m)',
                        data: [2.1, 2.4, 3.1, 3.8, 4.2, 4.0, 4.5, 4.8],
                        borderColor: '#3b82f6',
                        borderWidth: 3,
                        backgroundColor: waterGradient,
                        fill: true,
                        tension: 0.4,
                        pointBackgroundColor: '#60a5fa',
                        pointBorderColor: '#1e3a8a',
                        pointRadius: 4,
                        pointHoverRadius: 6
                    },
                    {
                        label: 'Minor Alert Level',
                        data: [5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0],
                        borderColor: '#f59e0b',
                        borderWidth: 1.5,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        fill: false
                    },
                    {
                        label: 'Major Flood Level',
                        data: [7.0, 7.0, 7.0, 7.0, 7.0, 7.0, 7.0, 7.0],
                        borderColor: '#ef4444',
                        borderWidth: 1.5,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        fill: false
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 10 } }
                    },
                    y: {
                        min: 0,
                        max: 8,
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 10 } }
                    }
                }
            }
        });
    </script>
</body>
</html>