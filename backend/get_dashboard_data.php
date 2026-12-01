<?php
// analytics.php
date_default_timezone_set('Asia/Colombo');

// 1. Establish Database Connection Pool
$host = "127.0.0.1";
$user = "root"; 
$pass = ""; 
$dbname = "floodmind kelani";

$conn = new mysqli($host, $user, $pass, $dbname);
if ($conn->connect_error) {
    die("<div style='color:#ef4444; font-family:monospace; padding:20px;'>Database Connection Severed: " . $conn->connect_error . "</div>");
}

// 2. Fetch Master Stations Metadata Array
$stations = [];
$stationQuery = "SELECT id, name, latitude, longitude, minor_flood_m, major_flood_m, critical_flood_m FROM `stations` ORDER BY id ASC";
$stationResult = $conn->query($stationQuery);
if ($stationResult && $stationResult->num_rows > 0) {
    while($row = $stationResult->fetch_assoc()) {
        $stations[$row['id']] = $row;
    }
}

// 3. Process Live Data Payload & Predictions
foreach ($stations as $id => $station) {
    // Fetch absolute latest telemetry log entry per station node
    $latestLogQuery = "SELECT scaled_depth_meters, raw_sensor_cm, alert_status, temperature, humidity, rainfall, recorded_at 
                       FROM `water_level_logs` 
                       WHERE station_id = $id 
                       ORDER BY recorded_at DESC LIMIT 1";
    $logResult = $conn->query($latestLogQuery);
    if ($logResult && $logResult->num_rows > 0) {
        $stations[$id]['current'] = $logResult->fetch_assoc();
    } else {
        $stations[$id]['current'] = [
            'scaled_depth_meters' => 0.00,
            'alert_status' => 'No Data',
            'temperature' => null,
            'humidity' => null,
            'rainfall' => 0.00,
            'recorded_at' => 'N/A'
        ];
    }

    // Fetch the 4 most recently added predictions (by insertion time)
    $predictQuery = "SELECT prediction_date, prediction_day, predicted_water_level, predicted_rainfall, flood_status, model_name, generated_at 
                     FROM `future_predictions` 
                     WHERE station_id = $id 
                     ORDER BY generated_at DESC LIMIT 4";
    $predictResult = $conn->query($predictQuery);
    $stations[$id]['predictions'] = [];
    if ($predictResult && $predictResult->num_rows > 0) {
        while($pRow = $predictResult->fetch_assoc()) {
            $stations[$id]['predictions'][] = $pRow;
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Predictive Hydrology Analytics — FloodMind Kelani</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Font Awesome Icons -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
    <!-- ChartJS -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <!-- ChartJS Annotation Plugin -->
    <script src="https://cdn.jsdelivr.net/npm/chartjs-plugin-annotation@2.2.1/dist/chartjs-plugin-annotation.min.js"></script>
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

        .station-card {
            background: rgba(15, 32, 67, 0.3);
            border: 1px solid rgba(255, 255, 255, 0.04);
            transition: all 0.3s ease;
        }
        .station-card:hover {
            border-color: rgba(6, 182, 212, 0.3);
            transform: translateY(-2px);
            box-shadow: 0 12px 40px rgba(0,0,0,0.5);
        }

        /* Live pulse dot */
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

        /* Animated gradient text */
        .gradient-text {
            background: linear-gradient(135deg, #06b6d4, #3b82f6);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        /* Table row animation */
        .table-row {
            animation: fadeInUp 0.4s ease forwards;
            opacity: 0;
        }
        @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
        }

        /* Custom scrollbar */
        ::-webkit-scrollbar {
            width: 6px;
            height: 6px;
        }
        ::-webkit-scrollbar-track { background: #0b1120; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #06b6d4; }

        /* Progress bar fill */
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

        /* Hover glow for chart container */
        .chart-container {
            transition: box-shadow 0.3s ease;
        }
        .chart-container:hover {
            box-shadow: 0 0 30px rgba(6, 182, 212, 0.1);
        }

        /* Hero wave */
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
            opacity: 0.15;
        }
    </style>
</head>
<body class="min-h-screen text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden">

    <!-- ====== PARTICLES BACKGROUND ====== -->
    <div class="particles" id="particles"></div>

    <!-- ====== MAIN WRAPPER ====== -->
    <div class="relative z-10 max-w-[1750px] mx-auto p-4 md:p-6 lg:p-8 space-y-6 lg:space-y-8">

        <!-- ====== HEADER ====== -->
        <header class="glass-panel p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-2xl">
            <div>
                <div class="flex items-center gap-3">
                    <span class="live-dot"></span>
                    <h1 class="text-xl md:text-2xl font-black uppercase tracking-tight">
                        <span class="gradient-text">FloodMind Kelani</span>
                        <span class="text-white ml-2">Analytics</span>
                    </h1>
                </div>
                <p class="text-xs font-mono text-slate-400 mt-0.5 flex items-center gap-2">
                    <i class="fas fa-satellite-dish text-cyan-400"></i>
                    Integrated Live Node Hydrographs &bull; Predictive Trends
                </p>
            </div>
            <div class="flex items-center gap-3 w-full md:w-auto font-mono text-xs flex-wrap">
                <div class="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-400 flex items-center gap-2">
                    <i class="fas fa-circle text-emerald-400 text-[8px]"></i>
                    <span>Pipeline:</span>
                    <span class="text-cyan-400 font-bold">ONLINE</span>
                </div>
                <div id="live-clock" class="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-300 flex items-center gap-2">
                    <i class="far fa-clock text-cyan-400"></i>
                    <span id="clock-display"></span>
                </div>
                <a href="http://localhost:3000/dashboard" class="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold rounded-xl border border-slate-800 transition duration-200 flex items-center gap-2">
                    <i class="fas fa-arrow-left"></i> Command Gate
                </a>
                <button onclick="location.reload()" class="px-4 py-2.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 font-bold rounded-xl border border-cyan-500/30 transition duration-200 flex items-center gap-2">
                    <i class="fas fa-sync-alt"></i> Refresh
                </button>
            </div>
        </header>

        <!-- ====== HERO BANNER ====== -->
        <section class="hero-wave glass-panel p-6 md:p-10 rounded-2xl shadow-2xl relative overflow-hidden">
            <svg viewBox="0 0 1440 320" preserveAspectRatio="none" class="absolute bottom-0 left-0 w-full opacity-20">
                <path fill="#06b6d4" fill-opacity="0.3" d="M0,224L60,213.3C120,203,240,181,360,186.7C480,192,600,224,720,213.3C840,203,960,149,1080,138.7C1200,128,1320,160,1380,176L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"></path>
            </svg>
            <div class="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                    <div class="flex items-center gap-2 text-3xl md:text-4xl mb-2">
                        <i class="fas fa-robot text-cyan-400"></i>
                        <span class="font-black text-white">Predictive</span>
                        <span class="gradient-text">Inundation</span>
                        <span class="text-slate-400 text-2xl">|</span>
                        <span class="text-slate-300 text-2xl font-light">AI‑Driven</span>
                    </div>
                    <p class="text-sm text-slate-300 max-w-xl leading-relaxed">
                        <i class="fas fa-brain text-cyan-400 mr-1"></i>
                        Real‑time water level forecasts with 4‑day horizon, powered by machine learning models.
                    </p>
                    <div class="flex flex-wrap gap-3 mt-4">
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-calendar-day text-blue-400"></i> 4‑Day Forecast
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-chart-line text-emerald-400"></i> Trend Analysis
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-bolt text-yellow-400"></i> Live Alerts
                        </span>
                    </div>
                </div>
                <div class="text-6xl md:text-7xl opacity-80 select-none">
                    <i class="fas fa-cloud-rain text-blue-400/60"></i>
                    <i class="fas fa-water text-cyan-400/60 -ml-4"></i>
                </div>
            </div>
        </section>

        <!-- ====== QUICK NAV & EMERGENCY BAR ====== -->
        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div class="flex flex-wrap items-center gap-3">
                <a href="http://localhost:3000/historical" class="px-4 py-2 bg-slate-800/50 hover:bg-slate-800 text-xs font-mono font-bold rounded-xl border border-slate-700 text-slate-300 transition flex items-center gap-2">
                    <i class="fas fa-history text-indigo-400"></i> Historical Trends
                </a>
                <a href="get_dashboard_data.php" class="px-4 py-2 bg-slate-800/50 hover:bg-slate-800 text-xs font-mono font-bold rounded-xl border border-slate-700 text-slate-300 transition flex items-center gap-2">
                    <i class="fas fa-robot text-cyan-400"></i> Prediction Models
                </a>
            </div>
            <div class="flex items-center gap-2 text-[11px] font-mono text-slate-400 bg-slate-950/40 px-4 py-2 rounded-xl border border-slate-800">
                <i class="fas fa-phone-alt text-emerald-400"></i>
                <span>Emergency: <span class="text-emerald-400 font-bold">1990</span> (Suwasariya) | <span class="text-blue-400 font-bold">117</span> (DMC)</span>
            </div>
        </div>

        <!-- ====== MAIN CONTENT ====== -->
        <main class="space-y-8">
            <?php foreach ($stations as $id => $station): 
                $curLevel = (float)$station['current']['scaled_depth_meters'];
                $minor = (float)$station['minor_flood_m'];
                $major = (float)$station['major_flood_m'];
                $critical = (float)$station['critical_flood_m'];
                
                // Determine risk level and color
                $riskLevel = 'Safe';
                $riskColor = 'text-emerald-400';
                $riskBadge = 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400';
                $barColor = 'bg-emerald-400';
                if ($curLevel >= $critical) {
                    $riskLevel = 'CRITICAL';
                    $riskColor = 'text-rose-400';
                    $riskBadge = 'bg-rose-500/30 border-rose-500/40 text-rose-400 animate-pulse';
                    $barColor = 'bg-rose-500';
                } elseif ($curLevel >= $major) {
                    $riskLevel = 'Major';
                    $riskColor = 'text-amber-400';
                    $riskBadge = 'bg-amber-500/20 border-amber-500/30 text-amber-400';
                    $barColor = 'bg-amber-500';
                } elseif ($curLevel >= $minor) {
                    $riskLevel = 'Minor';
                    $riskColor = 'text-yellow-400';
                    $riskBadge = 'bg-yellow-500/20 border-yellow-500/30 text-yellow-400';
                    $barColor = 'bg-yellow-400';
                }
                // Progress percentage for visual bar
                $maxLevel = max($critical, $curLevel + 0.5);
                $progress = min(($curLevel / $maxLevel) * 100, 100);
                
                // Prepare chart data
                $jsLabels = ["'Current'"];
                $jsWaterLevels = [$curLevel];
                $jsRainfalls = [(float)$station['current']['rainfall']];
                foreach ($station['predictions'] as $predict) {
                    $jsLabels[] = "'Day +" . $predict['prediction_day'] . "'";
                    $jsWaterLevels[] = (float)$predict['predicted_water_level'];
                    $jsRainfalls[] = $predict['predicted_rainfall'] !== null ? (float)$predict['predicted_rainfall'] : 0;
                }
            ?>
                <!-- ====== STATION CARD ====== -->
                <section class="glass-panel p-4 md:p-6 rounded-2xl shadow-xl space-y-6 transition-all duration-300">

                    <!-- Station Header -->
                    <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-800/60 pb-4">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-lg">
                                <i class="fas fa-water"></i>
                            </div>
                            <div>
                                <h2 class="text-base md:text-lg font-black tracking-tight text-white uppercase font-mono flex items-center gap-2">
                                    <span class="text-cyan-400">NODE_0<?= $id ?></span>
                                    <span class="text-slate-500 font-normal">//</span>
                                    <?= htmlspecialchars($station['name']) ?>
                                    <span class="text-[10px] font-normal text-slate-500 bg-slate-900/50 px-2 py-0.5 rounded-full">
                                        <i class="fas fa-map-pin text-cyan-400"></i> <?= $station['latitude'] ?>, <?= $station['longitude'] ?>
                                    </span>
                                </h2>
                            </div>
                        </div>

                        <!-- Threshold badges & risk indicator -->
                        <div class="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                            <div class="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400 flex items-center gap-1.5">
                                <i class="fas fa-flag-checkered text-yellow-400"></i> Minor: <span class="text-yellow-400 font-bold"><?= number_format($minor, 2) ?>m</span>
                            </div>
                            <div class="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400 flex items-center gap-1.5">
                                <i class="fas fa-flag text-amber-400"></i> Major: <span class="text-amber-400 font-bold"><?= number_format($major, 2) ?>m</span>
                            </div>
                            <div class="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400 flex items-center gap-1.5">
                                <i class="fas fa-skull-crossbones text-rose-400"></i> Critical: <span class="text-rose-400 font-bold"><?= number_format($critical, 2) ?>m</span>
                            </div>
                            <div class="px-3 py-1.5 rounded-xl border <?= $riskBadge ?> flex items-center gap-1.5 font-bold uppercase">
                                <i class="fas fa-exclamation-triangle"></i> <?= $riskLevel ?>
                            </div>
                        </div>
                    </div>

                    <!-- Two‑column layout: left summary + right chart -->
                    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <!-- Left: Live data summary -->
                        <div class="station-card p-4 rounded-xl flex flex-col justify-between space-y-4">
                            <div>
                                <div class="flex justify-between items-center font-mono text-[10px]">
                                    <span class="font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                        <i class="fas fa-microchip text-cyan-400"></i> Telemetry
                                    </span>
                                    <span class="px-2 py-0.5 rounded border uppercase text-[9px] <?= $riskBadge ?>">
                                        <?= htmlspecialchars($station['current']['alert_status']) ?>
                                    </span>
                                </div>
                                <div class="mt-2 flex items-end gap-2">
                                    <span class="text-3xl md:text-4xl font-black font-mono tracking-tight text-white">
                                        <?= number_format($curLevel, 2) ?>
                                    </span>
                                    <span class="text-sm font-normal text-slate-400 mb-1">meters</span>
                                </div>
                                <div class="risk-bar mt-2">
                                    <div class="risk-bar-fill <?= $barColor ?>" style="width: <?= $progress ?>%;"></div>
                                </div>
                                <p class="text-[11px] text-slate-500 font-mono mt-1 flex items-center gap-1">
                                    <i class="fas fa-ruler-vertical text-cyan-400"></i>
                                    Raw Ultrasonic: <?= number_format($station['current']['raw_sensor_cm'], 1) ?> cm
                                </p>
                            </div>

                            <div class="grid grid-cols-2 gap-2 font-mono text-xs pt-2 border-t border-slate-800/60">
                                <div class="bg-slate-950/50 p-2 rounded-lg flex items-center gap-2">
                                    <i class="fas fa-cloud-rain text-blue-400"></i>
                                    <div>
                                        <span class="text-[9px] text-slate-500 block uppercase">Rainfall</span>
                                        <span class="text-blue-400 font-bold"><?= number_format((float)$station['current']['rainfall'], 2) ?> mm</span>
                                    </div>
                                </div>
                                <div class="bg-slate-950/50 p-2 rounded-lg flex items-center gap-2">
                                    <i class="fas fa-thermometer-half text-emerald-400"></i>
                                    <div>
                                        <span class="text-[9px] text-slate-500 block uppercase">Temp</span>
                                        <span class="text-emerald-400 font-bold"><?= $station['current']['temperature'] ?? '--' ?>°C</span>
                                    </div>
                                </div>
                            </div>

                            <div class="text-[9px] font-mono text-slate-500 uppercase pt-1 flex items-center gap-2">
                                <i class="far fa-clock text-cyan-400"></i>
                                Last sync: <?= $station['current']['recorded_at'] ?>
                            </div>
                        </div>

                        <!-- Right: Chart -->
                        <div class="lg:col-span-2 bg-slate-950/30 p-4 rounded-xl border border-slate-800/60 h-[260px] lg:h-auto chart-container relative">
                            <canvas id="chart_node_<?= $id ?>"></canvas>
                        </div>
                    </div>

                    <!-- Prediction Table -->
                    <div class="w-full overflow-x-auto rounded-xl border border-slate-800/60 bg-slate-950/20">
                        <table class="w-full text-left font-mono text-xs border-collapse min-w-[750px]">
                            <thead>
                                <tr class="bg-slate-950/60 text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-800">
                                    <th class="py-3 px-4"><i class="fas fa-calendar-day mr-1"></i> Day</th>
                                    <th class="py-3 px-4"><i class="fas fa-calendar-alt mr-1"></i> Date</th>
                                    <th class="py-3 px-4"><i class="fas fa-water mr-1"></i> Predicted Level</th>
                                    <th class="py-3 px-4"><i class="fas fa-cloud-rain mr-1"></i> Rainfall</th>
                                    <th class="py-3 px-4"><i class="fas fa-exclamation-circle mr-1"></i> Risk</th>
                                    <th class="py-3 px-4"><i class="fas fa-brain mr-1"></i> Model</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-900/60">
                                <?php if (!empty($station['predictions'])): 
                                    $rowIndex = 0;
                                    foreach ($station['predictions'] as $predict): 
                                        $predLevel = (float)$predict['predicted_water_level'];
                                        $rowHighlight = "text-slate-300";
                                        $levelColor = "text-white font-bold";
                                        $badgeStyle = "bg-slate-900 border-slate-800 text-slate-500";
                                        if ($predLevel >= $critical) {
                                            $rowHighlight = "bg-rose-950/10 text-rose-200";
                                            $levelColor = "text-rose-400 font-black";
                                            $badgeStyle = "bg-rose-500/20 border-rose-500/30 text-rose-400";
                                        } elseif ($predLevel >= $major) {
                                            $rowHighlight = "bg-amber-950/10 text-amber-200";
                                            $levelColor = "text-amber-400 font-bold";
                                            $badgeStyle = "bg-amber-500/20 border-amber-500/30 text-amber-400";
                                        } elseif ($predLevel >= $minor) {
                                            $rowHighlight = "bg-yellow-950/10 text-yellow-200";
                                            $levelColor = "text-yellow-400 font-bold";
                                            $badgeStyle = "bg-yellow-500/20 border-yellow-500/30 text-yellow-400";
                                        }
                                        $rowIndex++;
                                ?>
                                    <tr class="hover:bg-slate-900/40 transition-colors <?= $rowHighlight ?> table-row" style="animation-delay: <?= $rowIndex * 0.05 ?>s;">
                                        <td class="py-3 px-4 font-bold text-cyan-400 flex items-center gap-1">
                                            <i class="fas fa-arrow-right text-[8px]"></i> Day +<?= htmlspecialchars($predict['prediction_day']) ?>
                                        </td>
                                        <td class="py-3 px-4 text-slate-400"><?= htmlspecialchars($predict['prediction_date']) ?></td>
                                        <td class="py-3 px-4 <?= $levelColor ?> text-sm">
                                            <?= number_format($predLevel, 2) ?>m
                                            <?php 
                                            $delta = $predLevel - $curLevel;
                                            if($delta > 0.05): ?>
                                                <span class="text-[10px] text-rose-400 font-normal ml-1">▲ +<?= number_format($delta,2) ?></span>
                                            <?php elseif($delta < -0.05): ?>
                                                <span class="text-[10px] text-emerald-400 font-normal ml-1">▼ <?= number_format($delta,2) ?></span>
                                            <?php endif; ?>
                                        </td>
                                        <td class="py-3 px-4 text-blue-400">
                                            <?= $predict['predicted_rainfall'] !== null ? number_format((float)$predict['predicted_rainfall'], 2) . " mm" : "0.00 mm" ?>
                                        </td>
                                        <td class="py-3 px-4">
                                            <span class="text-[10px] uppercase font-bold px-2 py-0.5 rounded border <?= $badgeStyle ?>">
                                                <?= htmlspecialchars($predict['flood_status'] ?? 'Safe') ?>
                                            </span>
                                        </td>
                                        <td class="py-3 px-4 text-[11px] text-slate-500 flex items-center gap-1">
                                            <i class="fas fa-code-branch text-cyan-400/50"></i>
                                            <?= htmlspecialchars($predict['model_name']) ?>
                                        </td>
                                    </tr>
                                <?php endforeach; 
                                else: ?>
                                    <tr>
                                        <td colspan="6" class="py-6 text-center text-slate-600 text-xs uppercase tracking-wider">
                                            <i class="fas fa-database mr-1"></i> No predictive timelines found.
                                        </td>
                                    </tr>
                                <?php endif; ?>
                            </tbody>
                        </table>
                    </div>
                </section>

                <!-- ====== CHART SCRIPT ====== -->
                <script>
                    (function() {
                        const ctx = document.getElementById('chart_node_<?= $id ?>').getContext('2d');
                        const gradient = ctx.createLinearGradient(0, 0, 0, 200);
                        gradient.addColorStop(0, 'rgba(6, 182, 212, 0.3)');
                        gradient.addColorStop(1, 'rgba(6, 182, 212, 0.01)');

                        new Chart(ctx, {
                            type: 'line',
                            data: {
                                labels: [<?= implode(',', $jsLabels) ?>],
                                datasets: [
                                    {
                                        label: 'Water Level (m)',
                                        data: [<?= implode(',', $jsWaterLevels) ?>],
                                        borderColor: '#06b6d4',
                                        backgroundColor: gradient,
                                        borderWidth: 2.5,
                                        tension: 0.3,
                                        pointBackgroundColor: '#06b6d4',
                                        pointBorderColor: '#0b1120',
                                        pointBorderWidth: 2,
                                        pointRadius: 4,
                                        fill: true,
                                        yAxisID: 'y',
                                        zIndex: 10
                                    },
                                    {
                                        label: 'Rainfall (mm)',
                                        data: [<?= implode(',', $jsRainfalls) ?>],
                                        borderColor: '#3b82f6',
                                        backgroundColor: 'rgba(59, 130, 246, 0.05)',
                                        borderWidth: 1.5,
                                        borderDash: [4, 4],
                                        tension: 0.2,
                                        pointBackgroundColor: '#3b82f6',
                                        pointBorderColor: '#0b1120',
                                        pointBorderWidth: 2,
                                        pointRadius: 3,
                                        yAxisID: 'yRain',
                                        zIndex: 5
                                    }
                                ]
                            },
                            options: {
                                responsive: true,
                                maintainAspectRatio: false,
                                interaction: { mode: 'index', intersect: false },
                                scales: {
                                    x: {
                                        grid: { color: 'rgba(255,255,255,0.03)' },
                                        ticks: { color: '#64748b', font: { family: 'monospace', size: 10 } }
                                    },
                                    y: {
                                        type: 'linear',
                                        display: true,
                                        position: 'left',
                                        grid: { color: 'rgba(255,255,255,0.04)' },
                                        ticks: { color: '#94a3b8', font: { family: 'monospace', size: 10 } },
                                        title: { display: true, text: 'Water Level (m)', color: '#64748b', font: { family: 'monospace', size: 9 } }
                                    },
                                    yRain: {
                                        type: 'linear',
                                        display: true,
                                        position: 'right',
                                        grid: { drawOnChartArea: false },
                                        ticks: { color: '#3b82f6', font: { family: 'monospace', size: 10 } },
                                        title: { display: true, text: 'Rainfall (mm)', color: '#3b82f6', font: { family: 'monospace', size: 9 } }
                                    }
                                },
                                plugins: {
                                    legend: {
                                        position: 'top',
                                        labels: { color: '#94a3b8', font: { family: 'monospace', size: 10 }, boxWidth: 12 }
                                    },
                                    annotation: {
                                        annotations: {
                                            minorLine: {
                                                type: 'line',
                                                yMin: <?= $minor ?>,
                                                yMax: <?= $minor ?>,
                                                borderColor: 'rgba(234, 179, 8, 0.5)',
                                                borderWidth: 1.5,
                                                borderDash: [6, 6],
                                                label: {
                                                    display: true,
                                                    content: 'Minor: <?= $minor ?>m',
                                                    position: 'start',
                                                    backgroundColor: 'rgba(234, 179, 8, 0.8)',
                                                    color: '#030712',
                                                    font: { size: 9, family: 'monospace', weight: 'bold' }
                                                }
                                            },
                                            majorLine: {
                                                type: 'line',
                                                yMin: <?= $major ?>,
                                                yMax: <?= $major ?>,
                                                borderColor: 'rgba(245, 158, 11, 0.6)',
                                                borderWidth: 1.5,
                                                borderDash: [6, 6],
                                                label: {
                                                    display: true,
                                                    content: 'Major: <?= $major ?>m',
                                                    position: 'start',
                                                    backgroundColor: 'rgba(245, 158, 11, 0.8)',
                                                    color: '#030712',
                                                    font: { size: 9, family: 'monospace', weight: 'bold' }
                                                }
                                            },
                                            criticalLine: {
                                                type: 'line',
                                                yMin: <?= $critical ?>,
                                                yMax: <?= $critical ?>,
                                                borderColor: 'rgba(239, 68, 68, 0.7)',
                                                borderWidth: 2,
                                                label: {
                                                    display: true,
                                                    content: 'CRITICAL: <?= $critical ?>m',
                                                    position: 'end',
                                                    backgroundColor: 'rgba(239, 68, 68, 0.9)',
                                                    color: '#ffffff',
                                                    font: { size: 9, family: 'monospace', weight: 'bold' }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        });
                    })();
                </script>
            <?php endforeach; ?>
        </main>

        <!-- ====== FOOTER ====== -->
        <footer class="glass-panel p-4 rounded-xl text-center font-mono text-[11px] text-slate-500 flex flex-col md:flex-row justify-between items-center gap-2">
            <span>Kelani Basin Core Data Systems Pipeline Engine &bull; Developed by Vexel IT by Kavizz</span>
            <span class="flex items-center gap-2">
                <i class="fas fa-shield-alt text-cyan-400/50"></i>
                <span class="text-slate-600">v2.0</span>
            </span>
        </footer>
    </div>

    <!-- ====== SCRIPTS ====== -->
    <script>
        // 1. Generate floating particles
        (function createParticles() {
            const container = document.getElementById('particles');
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

        // 2. Live clock
        function updateClock() {
            const now = new Date();
            const options = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Colombo' };
            document.getElementById('clock-display').textContent = now.toLocaleTimeString('en-US', options);
        }
        updateClock();
        setInterval(updateClock, 1000);

        // 3. Auto-refresh (optional) - uncomment to refresh every 60s
        // setTimeout(() => location.reload(), 60000);
    </script>
</body>
</html>