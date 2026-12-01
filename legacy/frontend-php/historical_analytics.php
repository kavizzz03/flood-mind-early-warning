<?php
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
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
    ]);
} catch (PDOException $e) {
    die(json_encode(["error" => "Analytics Engine Connection Failure: " . $e->getMessage()]));
}

// --- AJAX API ROUTE: FETCH HISTORICAL TELEMETRY MATRICES ---
if (isset($_GET['action']) && $_GET['action'] === 'get_historical_data') {
    header('Content-Type: application/json');
    
    $range = $_GET['range'] ?? '24h';
    
    // Core Configuration Matrix: Sets historical boundaries and intelligent downsampling groupings
    switch ($range) {
        case '6h':   
            $interval = "INTERVAL 6 HOUR"; 
            $groupBy = "w.id"; // Raw resolution
            $timeSelect = "w.recorded_at";
            break;
        case '24h':  
            $interval = "INTERVAL 24 HOUR"; 
            $groupBy = "w.id"; 
            $timeSelect = "w.recorded_at";
            break;
        case '2d':   
            $interval = "INTERVAL 2 DAY"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')"; 
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at";
            break;
        case '4d':   
            $interval = "INTERVAL 4 DAY"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')";
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at";
            break;
        case '7d':   
            $interval = "INTERVAL 7 DAY"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')";
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at";
            break;
        case '2w':   
            $interval = "INTERVAL 14 DAY"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')";
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at";
            break;
        case '1m':   
            $interval = "INTERVAL 1 MONTH"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00:00')"; 
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d %H:00') AS recorded_at";
            break;
        case '6m':   
            $interval = "INTERVAL 6 MONTH"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d 00:00:00')"; 
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d') AS recorded_at";
            break;
        case '1y':   
            $interval = "INTERVAL 1 YEAR"; 
            $groupBy = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d 00:00:00')";
            $timeSelect = "DATE_FORMAT(w.recorded_at, '%Y-%m-%d') AS recorded_at";
            break;
        default:     
            $interval = "INTERVAL 24 HOUR"; 
            $groupBy = "w.id";
            $timeSelect = "w.recorded_at";
            break;
    }

    $stations = $pdo->query("SELECT id, name, minor_flood_m, major_flood_m, critical_flood_m FROM stations ORDER BY name ASC")->fetchAll();
    $output = [];

    foreach ($stations as $station) {
        $logQuery = "
            SELECT 
                $timeSelect,
                ROUND(AVG(w.scaled_depth_meters), 2) as scaled_depth_meters,
                ROUND(SUM(w.rainfall), 2) as rainfall,
                ROUND(AVG(w.humidity), 0) as humidity,
                ROUND(AVG(w.temperature), 1) as temperature
            FROM water_level_logs w
            WHERE w.station_id = :station_id AND w.recorded_at >= NOW() - $interval
            GROUP BY $groupBy
            ORDER BY w.recorded_at ASC";
        
        $stmt = $pdo->prepare($logQuery);
        $stmt->execute(['station_id' => $station['id']]);
        $logs = $stmt->fetchAll();

        $output[] = [
            'station_metadata' => $station,
            'timeline_logs' => $logs
        ];
    }

    echo json_encode($output);
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FloodMind Kelani | Historical Trend Analyzer</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <!-- Font Awesome -->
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
        .glass-card {
            background: rgba(10, 23, 47, 0.55);
            backdrop-filter: blur(24px);
            -webkit-backdrop-filter: blur(24px);
            border: 1px solid rgba(255, 255, 255, 0.06);
            box-shadow: 0 8px 32px rgba(0,0,0,0.4);
            transition: all 0.3s ease;
        }
        .glass-card:hover {
            border-color: rgba(6, 182, 212, 0.2);
            box-shadow: 0 8px 40px rgba(6, 182, 212, 0.1);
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

        /* Gradient text */
        .gradient-text {
            background: linear-gradient(135deg, #06b6d4, #3b82f6);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        /* Time button active state */
        .time-btn.active {
            background: #2563eb;
            color: white;
            box-shadow: 0 0 20px rgba(37, 99, 235, 0.3);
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

        /* Custom scrollbar */
        ::-webkit-scrollbar {
            width: 6px;
            height: 6px;
        }
        ::-webkit-scrollbar-track { background: #0b1120; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #06b6d4; }

        /* Chart container hover */
        .chart-wrapper:hover canvas {
            filter: brightness(1.05);
        }
    </style>
</head>
<body class="min-h-screen text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden">

    <!-- ====== PARTICLES BACKGROUND ====== -->
    <div class="particles" id="particles"></div>

    <!-- ====== HEADER ====== -->
    <header class="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50 shadow-2xl">
        <div class="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
            <div class="flex items-center gap-3">
                <div class="bg-gradient-to-br from-blue-600 to-teal-500 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
                    <i class="fas fa-chart-line text-white text-xl"></i>
                </div>
                <div>
                    <h1 class="text-md font-bold tracking-wider text-slate-100 uppercase">
                        <span class="gradient-text">Historical Trend Analyzer</span>
                    </h1>
                    <p class="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                        <i class="fas fa-database text-cyan-400 mr-1"></i> FloodMind Climate Core Subsystem
                    </p>
                </div>
            </div>
            
            <div class="flex items-center gap-4">
                <div class="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-400 flex items-center gap-2 text-xs font-mono">
                    <span class="live-dot"></span>
                    <span>Pipeline:</span>
                    <span class="text-cyan-400 font-bold">ONLINE</span>
                </div>
                <div id="live-clock" class="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-300 flex items-center gap-2 text-xs font-mono">
                    <i class="far fa-clock text-cyan-400"></i>
                    <span id="clock-display"></span>
                </div>
                <a href="dashboard.php" class="text-[11px] font-mono font-bold tracking-wider uppercase border border-slate-800 bg-slate-900 text-slate-300 px-4 py-2 rounded-xl hover:bg-slate-800 transition-all flex items-center gap-2">
                    <i class="fas fa-arrow-left"></i> Dashboard
                </a>
            </div>
        </div>
    </header>

    <!-- ====== HERO BANNER ====== -->
    <section class="max-w-7xl mx-auto px-6 pt-6">
        <div class="hero-wave glass-card p-6 md:p-10 rounded-2xl shadow-2xl relative overflow-hidden">
            <svg viewBox="0 0 1440 320" preserveAspectRatio="none" class="absolute bottom-0 left-0 w-full opacity-20">
                <path fill="#06b6d4" fill-opacity="0.3" d="M0,224L60,213.3C120,203,240,181,360,186.7C480,192,600,224,720,213.3C840,203,960,149,1080,138.7C1200,128,1320,160,1380,176L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"></path>
            </svg>
            <div class="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                    <div class="flex items-center gap-2 text-3xl md:text-4xl mb-2">
                        <i class="fas fa-history text-blue-400"></i>
                        <span class="font-black text-white">Past Water Level</span>
                        <span class="gradient-text">Analysis</span>
                    </div>
                    <p class="text-sm text-slate-300 max-w-xl leading-relaxed">
                        <i class="fas fa-chart-simple text-cyan-400 mr-1"></i>
                        Explore historical telemetry data across all monitoring stations. Adjust the timeframe to spot trends.
                    </p>
                    <div class="flex flex-wrap gap-3 mt-4">
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-calendar-alt text-blue-400"></i> Up to 1 Year
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-chart-bar text-emerald-400"></i> Downsampled
                        </span>
                        <span class="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fas fa-bolt text-yellow-400"></i> Real‑time Fetch
                        </span>
                    </div>
                </div>
                <div class="text-6xl md:text-7xl opacity-80 select-none">
                    <i class="fas fa-water text-blue-400/60"></i>
                    <i class="fas fa-chart-pie text-teal-400/60 -ml-4"></i>
                </div>
            </div>
        </div>
    </section>

    <!-- ====== MAIN CONTENT ====== -->
    <main class="max-w-7xl w-full mx-auto p-6 space-y-8 flex-grow">

        <!-- Timeframe Controls + Emergency Contacts -->
        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div class="flex flex-wrap items-center gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800 glass-card">
                <button onclick="changeTimeframe('6h', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">6H</button>
                <button onclick="changeTimeframe('24h', this)" class="time-btn active px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-white transition-all cursor-pointer">24H</button>
                <button onclick="changeTimeframe('2d', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">2D</button>
                <button onclick="changeTimeframe('4d', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">4D</button>
                <button onclick="changeTimeframe('7d', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">7D</button>
                <button onclick="changeTimeframe('2w', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">2W</button>
                <button onclick="changeTimeframe('1m', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">1M</button>
                <button onclick="changeTimeframe('6m', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">6M</button>
                <button onclick="changeTimeframe('1y', this)" class="time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer">1Y</button>
            </div>
            <div class="flex items-center gap-2 text-[11px] font-mono text-slate-400 bg-slate-950/40 px-4 py-2 rounded-xl border border-slate-800">
                <i class="fas fa-phone-alt text-emerald-400"></i>
                <span>Emergency: <span class="text-emerald-400 font-bold">1990</span> (Suwasariya) | <span class="text-blue-400 font-bold">117</span> (DMC)</span>
            </div>
        </div>

        <!-- Charts Grid -->
        <div id="chartsContainerGrid" class="grid grid-cols-1 gap-8">
            <div class="text-center py-20 text-slate-500 font-mono text-xs animate-pulse flex flex-col items-center gap-4">
                <i class="fas fa-spinner fa-spin text-3xl text-cyan-400"></i>
                <span>Processing historical tracking queries...</span>
            </div>
        </div>
    </main>

    <!-- ====== FOOTER ====== -->
    <footer class="bg-slate-950 border-t border-slate-900 py-4 mt-8">
        <div class="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[10px] font-mono text-slate-500">
            <p>&copy; <?= date('Y') ?> FloodMind Data System Engine Module.</p>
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

        // 2. Live Clock
        function updateClock() {
            const now = new Date();
            const options = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Colombo' };
            document.getElementById('clock-display').textContent = now.toLocaleTimeString('en-US', options);
        }
        updateClock();
        setInterval(updateClock, 1000);

        // 3. Chart logic
        let currentActiveRange = '24h';
        let instancesMap = {};

        document.addEventListener('DOMContentLoaded', () => {
            loadHistoricalDatasets(currentActiveRange);
        });

        function changeTimeframe(selectedRange, targetButtonElement) {
            document.querySelectorAll('.time-btn').forEach(btn => {
                btn.className = "time-btn px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-slate-400 hover:text-white transition-all cursor-pointer";
            });
            targetButtonElement.className = "time-btn active px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter text-white transition-all cursor-pointer";
            
            currentActiveRange = selectedRange;
            loadHistoricalDatasets(selectedRange);
        }

        function loadHistoricalDatasets(timeframeString) {
            const container = document.getElementById('chartsContainerGrid');
            container.innerHTML = `<div class="text-center py-20 text-slate-500 font-mono text-xs animate-pulse flex flex-col items-center gap-4">
                <i class="fas fa-spinner fa-spin text-3xl text-cyan-400"></i>
                <span>Loading ${timeframeString.toUpperCase()} data...</span>
            </div>`;

            fetch(`?action=get_historical_data&range=${timeframeString}`)
                .then(res => res.json())
                .then(dataArray => {
                    container.innerHTML = '';
                    
                    dataArray.forEach(dataset => {
                        const meta = dataset.station_metadata;
                        const logs = dataset.timeline_logs;
                        
                        const cardId = `station_card_${meta.id}`;
                        const canvasId = `chart_canvas_${meta.id}`;

                        if (!logs || logs.length === 0) {
                            container.innerHTML += `
                                <div id="${cardId}" class="glass-card p-8 rounded-2xl border border-slate-900 flex flex-col items-center justify-center text-center space-y-2 min-h-[220px]">
                                    <div class="text-4xl text-slate-600"><i class="fas fa-database"></i></div>
                                    <h3 class="text-sm font-bold text-slate-300">${meta.name} Station</h3>
                                    <p class="text-xs text-slate-500 font-mono">No telemetry records found for this timeframe (${timeframeString.toUpperCase()}).</p>
                                </div>
                            `;
                            return; 
                        }

                        // Map data
                        const labels = logs.map(l => l.recorded_at);
                        const waterLevels = logs.map(l => l.scaled_depth_meters !== null ? parseFloat(l.scaled_depth_meters) : 0);
                        const rainfallValues = logs.map(l => l.rainfall !== null ? parseFloat(l.rainfall) : 0);
                        const humidityValues = logs.map(l => l.humidity !== null ? parseFloat(l.humidity) : 0);

                        // Risk analysis
                        let totalPoints = waterLevels.length;
                        let criticalCount = 0, majorCount = 0, minorCount = 0;
                        waterLevels.forEach(val => {
                            if (val >= parseFloat(meta.critical_flood_m)) criticalCount++;
                            else if (val >= parseFloat(meta.major_flood_m)) majorCount++;
                            else if (val >= parseFloat(meta.minor_flood_m)) minorCount++;
                        });

                        let hazardBadgeHTML = `<span class="bg-emerald-950/40 text-emerald-400 border border-emerald-900/50 px-2.5 py-1 rounded-lg text-[10px] font-mono"><i class="fas fa-check-circle mr-1"></i>Normal Baseline</span>`;
                        let cardOutline = 'border-slate-800/80';

                        if (criticalCount > (totalPoints * 0.2)) {
                            hazardBadgeHTML = `<span class="bg-rose-950/60 text-rose-400 border border-rose-800 px-2.5 py-1 rounded-lg text-[10px] font-mono animate-pulse"><i class="fas fa-exclamation-triangle mr-1"></i>Critical Hazard</span>`;
                            cardOutline = 'border-rose-900/60 shadow-lg shadow-rose-950/20';
                        } else if (majorCount > (totalPoints * 0.2)) {
                            hazardBadgeHTML = `<span class="bg-orange-950/50 text-orange-400 border border-orange-800/60 px-2.5 py-1 rounded-lg text-[10px] font-mono"><i class="fas fa-exclamation-circle mr-1"></i>High Risk</span>`;
                            cardOutline = 'border-orange-900/50';
                        } else if (minorCount > (totalPoints * 0.2)) {
                            hazardBadgeHTML = `<span class="bg-amber-950/40 text-amber-400 border border-amber-900/40 px-2.5 py-1 rounded-lg text-[10px] font-mono"><i class="fas fa-exclamation mr-1"></i>Alert Boundary</span>`;
                            cardOutline = 'border-amber-900/40';
                        }

                        container.innerHTML += `
                            <div id="${cardId}" class="glass-card p-6 rounded-2xl border ${cardOutline} transition-all space-y-4">
                                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800/60 pb-3">
                                    <div>
                                        <h3 class="text-base font-black text-slate-100 flex items-center gap-2">
                                            <i class="fas fa-tower-broadcast text-cyan-400"></i>
                                            ${meta.name} Station
                                        </h3>
                                        <p class="text-[10px] font-mono text-slate-500 uppercase mt-0.5">
                                            <i class="fas fa-flag-checkered text-yellow-400 mr-1"></i>Minor: ${meta.minor_flood_m}m 
                                            <span class="mx-1">|</span>
                                            <i class="fas fa-flag text-amber-400 mr-1"></i>Major: ${meta.major_flood_m}m 
                                            <span class="mx-1">|</span>
                                            <i class="fas fa-skull-crossbones text-rose-400 mr-1"></i>Crit: ${meta.critical_flood_m}m
                                        </p>
                                    </div>
                                    <div class="text-[10px] font-mono uppercase tracking-wider font-bold">
                                        ${hazardBadgeHTML}
                                    </div>
                                </div>
                                <div class="relative w-full h-[320px] chart-wrapper">
                                    <canvas id="${canvasId}"></canvas>
                                </div>
                            </div>
                        `;

                        // Render chart
                        setTimeout(() => {
                            const ctx = document.getElementById(canvasId).getContext('2d');
                            if (instancesMap[canvasId]) { instancesMap[canvasId].destroy(); }

                            // Gradient fill
                            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
                            gradient.addColorStop(0, 'rgba(59, 130, 246, 0.25)');
                            gradient.addColorStop(1, 'rgba(59, 130, 246, 0.01)');

                            instancesMap[canvasId] = new Chart(ctx, {
                                type: 'line',
                                data: {
                                    labels: labels,
                                    datasets: [
                                        {
                                            label: 'Water Depth (m)',
                                            data: waterLevels,
                                            borderColor: '#3b82f6',
                                            backgroundColor: gradient,
                                            borderWidth: 2.5,
                                            pointRadius: totalPoints > 50 ? 0 : 2,
                                            yAxisID: 'yWater',
                                            tension: 0.15,
                                            fill: true,
                                            order: 1
                                        },
                                        {
                                            label: 'Rainfall (mm)',
                                            data: rainfallValues,
                                            borderColor: '#2dd4bf',
                                            backgroundColor: 'transparent',
                                            borderWidth: 2,
                                            pointRadius: totalPoints > 50 ? 0 : 1.5,
                                            borderDash: [4, 4],
                                            yAxisID: 'yRain',
                                            tension: 0.1,
                                            order: 2
                                        },
                                        {
                                            label: 'Humidity (%)',
                                            data: humidityValues,
                                            borderColor: '#fb923c',
                                            backgroundColor: 'transparent',
                                            borderWidth: 1.2,
                                            pointRadius: 0,
                                            yAxisID: 'yHumidity',
                                            tension: 0.15,
                                            order: 3
                                        }
                                    ]
                                },
                                options: {
                                    responsive: true,
                                    maintainAspectRatio: false,
                                    interaction: { mode: 'index', intersect: false },
                                    scales: {
                                        x: {
                                            grid: { color: 'rgba(30, 41, 59, 0.2)' },
                                            ticks: { color: '#64748b', font: { size: 9, family: 'monospace' }, maxTicksLimit: 10 }
                                        },
                                        yWater: {
                                            type: 'linear',
                                            position: 'left',
                                            title: { display: true, text: 'Water Level (m)', color: '#3b82f6', font: { size: 10, weight: 'bold' } },
                                            grid: { color: 'rgba(30, 41, 59, 0.3)' },
                                            ticks: { color: '#94a3b8', font: { family: 'monospace' } }
                                        },
                                        yRain: {
                                            type: 'linear',
                                            position: 'right',
                                            title: { display: true, text: 'Rainfall (mm)', color: '#2dd4bf', font: { size: 10, weight: 'bold' } },
                                            grid: { display: false },
                                            ticks: { color: '#94a3b8', font: { family: 'monospace' } }
                                        },
                                        yHumidity: {
                                            type: 'linear',
                                            position: 'right',
                                            min: 0, max: 100, display: false
                                        }
                                    },
                                    plugins: {
                                        legend: { 
                                            labels: { color: '#cbd5e1', font: { size: 10, family: 'monospace' } }
                                        }
                                    }
                                }
                            });
                        }, 50);
                    });
                })
                .catch(err => {
                    container.innerHTML = `<div class="text-center py-20 text-rose-400 font-mono text-sm">
                        <i class="fas fa-exclamation-triangle text-3xl block mb-4"></i>
                        Error loading data. Please refresh.
                    </div>`;
                    console.error(err);
                });
        }
    </script>
</body>
</html>