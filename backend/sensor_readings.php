<?php
// Configuration
$db_host = '127.0.0.1';
$db_user = 'root';
$db_pass = '';
$db_name = 'floodmind kelani';
$socket_port = 65432;

$conn = new mysqli($db_host, $db_user, $db_pass, $db_name);
if ($conn->connect_error) {
    die("Database Connection Failed: " . $conn->connect_error);
}

// Function to send command to Python TCP Socket Server
function sendSocketCommand($cmd, $port = 65432) {
    $fp = @fsockopen("127.0.0.1", $port, $errno, $errstr, 2);
    if (!$fp) {
        return "Socket Error: Connection refused. Ensure Python engine is running.";
    }
    fwrite($fp, $cmd . "\n");
    $response = fgets($fp, 1024);
    fclose($fp);
    return trim($response);
}

$action_message = "";

// Form Handling
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['action'])) {
        switch ($_POST['action']) {
            case 'poll_all':
                $action_message = sendSocketCommand("POLL_ALL", $socket_port);
                break;
            case 'toggle_auto':
                $action_message = sendSocketCommand("TOGGLE_AUTO", $socket_port);
                break;
            case 'set_interval':
                $interval = (int)$_POST['interval_seconds'];
                if ($interval >= 10) {
                    $action_message = sendSocketCommand("SET_INTERVAL:" . $interval, $socket_port);
                } else {
                    $action_message = "Interval must be at least 10 seconds.";
                }
                break;
            case 'poll_station':
                $st_id = (int)$_POST['station_id'];
                $action_message = sendSocketCommand("POLL_STATION:" . $st_id, $socket_port);
                break;
            case 'schedule_job':
                $st_ids = $conn->real_escape_string($_POST['target_stations']);
                $exec_time = $_POST['execution_time'];
                if (!empty($st_ids) && !empty($exec_time)) {
                    $stmt = $conn->prepare("INSERT INTO scheduled_jobs (station_ids, target_execution, is_executed) VALUES (?, ?, 0)");
                    $stmt->bind_param("ss", $st_ids, $exec_time);
                    if ($stmt->execute()) {
                        $action_message = "Scheduled job successfully created!";
                    } else {
                        $action_message = "Database error setting scheduled job.";
                    }
                    $stmt->close();
                }
                break;
        }
    }
}

// Fetch Stations with their Latest Valid Water Level Reading
$stations_res = $conn->query("
    SELECT s.*, 
           (SELECT scaled_depth_meters 
            FROM water_level_logs 
            WHERE station_id = s.id AND scaled_depth_meters >= 0 
            ORDER BY recorded_at DESC LIMIT 1) AS current_water_level,
           (SELECT scaled_depth_meters 
            FROM water_level_logs 
            WHERE station_id = s.id 
            ORDER BY recorded_at DESC LIMIT 1) AS latest_raw_level
    FROM stations s
");

$stations = [];
$sensor_faults = [];
if ($stations_res) {
    while ($row = $stations_res->fetch_assoc()) {
        $stations[] = $row;
        if ($row['latest_raw_level'] !== null && (float)$row['latest_raw_level'] < 0) {
            $sensor_faults[] = $row['name'] ?? ('Station #' . $row['id']);
        }
    }
}

// Fetch ONLY the Latest 4-Day Predictions per Station
$predictions_by_station = [];
$predictions_res = $conn->query("
    SELECT p.*, s.name AS station_name 
    FROM future_predictions p
    INNER JOIN stations s ON p.station_id = s.id
    INNER JOIN (
        SELECT station_id, MAX(generated_at) AS max_generated
        FROM future_predictions
        GROUP BY station_id
    ) latest 
      ON p.station_id = latest.station_id 
     AND p.generated_at = latest.max_generated
    ORDER BY p.station_id ASC, p.prediction_day ASC
");

if ($predictions_res) {
    while ($p = $predictions_res->fetch_assoc()) {
        $predictions_by_station[$p['station_id']][] = $p;
    }
}

// Fetch Telemetry Logs
$logs_res = $conn->query("
    SELECT l.*, s.name as station_name 
    FROM water_level_logs l 
    LEFT JOIN stations s ON l.station_id = s.id 
    ORDER BY l.recorded_at DESC LIMIT 15
");

// Fetch Scheduled Jobs
$jobs_res = $conn->query("SELECT * FROM scheduled_jobs ORDER BY target_execution DESC LIMIT 10");
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FloodMind Kelani | Analytics & Control Dashboard</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <meta http-equiv="refresh" content="30">
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen flex flex-col font-sans antialiased selection:bg-cyan-500 selection:text-white">

    <!-- Header Navigation -->
    <header class="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50 px-6 py-4 flex justify-between items-center shadow-lg">
        <div class="flex items-center gap-3">
            <div class="p-2 bg-cyan-500/10 border border-cyan-500/20 rounded-lg">
                <i class="fa-solid fa-water text-cyan-400 text-xl"></i>
            </div>
            <div>
                <h1 class="text-lg font-bold tracking-tight text-white leading-tight">FloodMind <span class="text-cyan-400">Kelani</span></h1>
                <p class="text-xs text-slate-400">Analytics & Telemetry Control Center</p>
            </div>
        </div>

        <div class="flex items-center gap-3">
            <!-- Back to Admin Dashboard Button -->
            <a href="../admin/admin_dashboard.php" class="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-cyan-400 hover:text-cyan-300 font-medium px-3.5 py-1.5 rounded-lg text-xs transition border border-slate-700 hover:border-cyan-500/50 shadow-sm">
                <i class="fa-solid fa-arrow-left text-xs"></i>
                <span>Admin Dashboard</span>
            </a>

            <!-- Sync Status Badge -->
            <div class="hidden sm:flex items-center gap-2 text-xs bg-slate-800/80 px-3 py-1.5 rounded-lg text-slate-300 border border-slate-700/80">
                <i class="fa-solid fa-arrows-rotate text-cyan-400 animate-spin" style="animation-duration: 8s;"></i>
                <span>Sync: <strong class="font-mono text-cyan-300"><?= date('H:i:s Y-m-d') ?></strong></span>
            </div>
        </div>
    </header>

    <main class="max-w-7xl mx-auto p-6 space-y-6 flex-1 w-full">

        <!-- System Message Banner -->
        <?php if (!empty($action_message)): ?>
            <div class="p-4 bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 rounded-xl flex items-center justify-between shadow-lg backdrop-blur-sm">
                <div class="flex items-center gap-3 text-sm">
                    <i class="fa-solid fa-circle-info text-cyan-400 text-base"></i>
                    <span><?= htmlspecialchars($action_message) ?></span>
                </div>
            </div>
        <?php endif; ?>

        <!-- Hardware Fault Banner -->
        <?php if (!empty($sensor_faults)): ?>
            <div class="p-4 bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl flex items-center gap-3 shadow-lg backdrop-blur-sm">
                <i class="fa-solid fa-triangle-exclamation text-rose-400 text-lg animate-pulse shrink-0"></i>
                <div class="text-sm">
                    <strong class="font-semibold text-rose-300">Hardware Fault Detected:</strong> Sensor disconnect or invalid telemetry (-1.0 m) at 
                    <span class="font-semibold text-rose-200 underline decoration-rose-500/50"><?= implode(', ', array_map('htmlspecialchars', $sensor_faults)) ?></span>. Check pin connections and real-time logs.
                </div>
            </div>
        <?php endif; ?>

        <!-- Quick Control & Scheduling Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

            <!-- System Controls Card -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col justify-between">
                <div>
                    <div class="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                        <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                            <i class="fa-solid fa-sliders text-cyan-400"></i> Manual Control
                        </h2>
                        <span class="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">TCP Engine</span>
                    </div>
                    
                    <div class="space-y-3">
                        <div class="grid grid-cols-2 gap-2">
                            <form method="POST">
                                <input type="hidden" name="action" value="poll_all">
                                <button type="submit" class="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-medium py-2 px-3 rounded-lg text-xs transition border border-cyan-500/30 flex items-center justify-center gap-2 shadow-sm">
                                    <i class="fa-solid fa-arrows-rotate"></i> Poll All Nodes
                                </button>
                            </form>
                            <form method="POST">
                                <input type="hidden" name="action" value="toggle_auto">
                                <button type="submit" class="w-full bg-amber-600 hover:bg-amber-500 text-white font-medium py-2 px-3 rounded-lg text-xs transition border border-amber-500/30 flex items-center justify-center gap-2 shadow-sm">
                                    <i class="fa-solid fa-power-off"></i> Toggle Auto
                                </button>
                            </form>
                        </div>

                        <form method="POST" class="pt-3 border-t border-slate-800/80 flex gap-2">
                            <input type="hidden" name="action" value="set_interval">
                            <input type="number" name="interval_seconds" min="10" placeholder="Interval (sec)" required class="bg-slate-950 border border-slate-700 text-white px-3 py-1.5 rounded-lg text-xs flex-1 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition">
                            <button type="submit" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-1.5 rounded-lg text-xs font-medium border border-slate-700 transition">
                                Apply
                            </button>
                        </form>
                    </div>
                </div>
            </div>

            <!-- Job Scheduler Card -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-xl">
                <div class="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                    <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <i class="fa-regular fa-calendar-plus text-cyan-400"></i> Schedule Job
                    </h2>
                    <span class="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">Cron Worker</span>
                </div>
                <form method="POST" class="space-y-3">
                    <input type="hidden" name="action" value="schedule_job">
                    <div>
                        <label class="block text-[11px] font-medium text-slate-400 mb-1">Target Stations (CSV, e.g: 1, 2, 3)</label>
                        <input type="text" name="target_stations" placeholder="1, 2" required class="w-full bg-slate-950 border border-slate-700 text-white px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-400 mb-1">Execution Datetime</label>
                        <input type="datetime-local" name="execution_time" required class="w-full bg-slate-950 border border-slate-700 text-white px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition">
                    </div>
                    <button type="submit" class="w-full bg-slate-800 hover:bg-slate-700 text-cyan-400 font-medium py-2 px-3 rounded-lg text-xs transition border border-slate-700 flex items-center justify-center gap-2">
                        <i class="fa-solid fa-clock-rotate-left"></i> Schedule Task
                    </button>
                </form>
            </div>

            <!-- Scheduled Queue View -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col">
                <div class="flex items-center justify-between mb-3 border-b border-slate-800 pb-3">
                    <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <i class="fa-solid fa-list-check text-cyan-400"></i> Scheduled Queue
                    </h2>
                    <span class="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">Queue Status</span>
                </div>
                <div class="max-h-44 overflow-y-auto space-y-2 pr-1 custom-scrollbar flex-1">
                    <?php if ($jobs_res && $jobs_res->num_rows > 0): ?>
                        <?php while ($job = $jobs_res->fetch_assoc()): ?>
                            <div class="p-2.5 bg-slate-950/60 rounded-lg border border-slate-800 text-xs flex justify-between items-center hover:border-slate-700 transition">
                                <div>
                                    <div class="font-medium text-slate-300">
                                        <span class="text-slate-500">Nodes:</span> <span class="text-cyan-400 font-mono"><?= htmlspecialchars($job['station_ids']) ?></span>
                                    </div>
                                    <div class="text-[11px] font-mono text-slate-500 mt-0.5"><?= $job['target_execution'] ?></div>
                                </div>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-medium border <?= $job['is_executed'] ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800' : 'bg-amber-950/60 text-amber-400 border-amber-800' ?>">
                                    <?= $job['is_executed'] ? 'Done' : 'Pending' ?>
                                </span>
                            </div>
                        <?php endwhile; ?>
                    <?php else: ?>
                        <div class="text-xs text-slate-500 italic text-center py-8">No scheduled tasks in queue.</div>
                    <?php endif; ?>
                </div>
            </div>

        </div>

        <!-- Water Level Analysis & ML Predictions -->
        <section class="space-y-4">
            <div class="flex justify-between items-center border-b border-slate-800 pb-3">
                <h2 class="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <i class="fa-solid fa-chart-line text-cyan-400"></i> Water Level Analysis & ML Forecasts
                </h2>
                <span class="text-xs text-slate-400">XGBoost Predictive Engine</span>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <?php foreach ($stations as $st): ?>
                    <?php 
                        $st_id = $st['id'];
                        $st_preds = $predictions_by_station[$st_id] ?? [];
                        $curr_water = $st['current_water_level'] !== null ? number_format((float)$st['current_water_level'], 2) : 'N/A';
                    ?>
                    <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-xl space-y-4 hover:border-slate-700/80 transition">
                        <div class="flex justify-between items-start border-b border-slate-800 pb-3">
                            <div>
                                <span class="text-[10px] font-mono uppercase bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">Station ID: <?= $st_id ?></span>
                                <h3 class="font-bold text-lg text-white mt-1.5"><?= htmlspecialchars($st['name'] ?? 'Station #' . $st_id) ?></h3>
                            </div>
                            <div class="text-right bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800">
                                <div class="text-[10px] uppercase font-medium text-slate-400">Current Level</div>
                                <div class="text-lg font-bold font-mono text-cyan-400"><?= $curr_water ?> <?= $curr_water !== 'N/A' ? 'm' : '' ?></div>
                            </div>
                        </div>

                        <!-- Threshold Status Indicators -->
                        <div class="grid grid-cols-3 gap-2 text-center text-xs bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
                            <div class="border-r border-slate-800/80 last:border-r-0">
                                <span class="text-[10px] uppercase font-medium text-slate-500">Minor</span>
                                <div class="text-amber-400 font-semibold font-mono mt-0.5"><?= $st['minor_flood_m'] ?>m</div>
                            </div>
                            <div class="border-r border-slate-800/80 last:border-r-0">
                                <span class="text-[10px] uppercase font-medium text-slate-500">Major</span>
                                <div class="text-orange-400 font-semibold font-mono mt-0.5"><?= $st['major_flood_m'] ?>m</div>
                            </div>
                            <div>
                                <span class="text-[10px] uppercase font-medium text-slate-500">Critical</span>
                                <div class="text-rose-500 font-semibold font-mono mt-0.5"><?= $st['critical_flood_m'] ?>m</div>
                            </div>
                        </div>

                        <!-- Prediction Chart -->
                        <div class="bg-slate-950/60 p-3 rounded-lg border border-slate-800 h-52">
                            <canvas id="chart_station_<?= $st_id ?>"></canvas>
                        </div>

                        <!-- 4-Day Forecast Table -->
                        <div class="overflow-x-auto rounded-lg border border-slate-800">
                            <table class="w-full text-left text-xs text-slate-300 border-collapse">
                                <thead>
                                    <tr class="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                                        <th class="py-2.5 px-3">Day</th>
                                        <th class="py-2.5 px-3">Date</th>
                                        <th class="py-2.5 px-3">Forecast Level</th>
                                        <th class="py-2.5 px-3">Rainfall</th>
                                        <th class="py-2.5 px-3">Status</th>
                                        <th class="py-2.5 px-3">Model</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-800/60 bg-slate-900/40">
                                    <?php if (!empty($st_preds)): ?>
                                        <?php foreach ($st_preds as $pred): ?>
                                            <?php
                                                $statusBadge = match($pred['flood_status']) {
                                                    'Critical Flood' => 'bg-rose-950/80 text-rose-300 border-rose-800',
                                                    'Major Flood'    => 'bg-orange-950/80 text-orange-300 border-orange-800',
                                                    'Minor Flood'    => 'bg-amber-950/80 text-amber-300 border-amber-800',
                                                    default          => 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                                                };
                                            ?>
                                            <tr class="hover:bg-slate-800/30 transition">
                                                <td class="py-2 px-3 font-semibold text-cyan-400">Day <?= $pred['prediction_day'] ?></td>
                                                <td class="py-2 px-3 text-slate-400 font-mono text-[11px]"><?= $pred['prediction_date'] ?></td>
                                                <td class="py-2 px-3 font-mono font-bold text-white"><?= number_format((float)$pred['predicted_water_level'], 2) ?> m</td>
                                                <td class="py-2 px-3 text-slate-300 font-mono text-[11px]"><?= number_format((float)$pred['predicted_rainfall'], 2) ?> mm</td>
                                                <td class="py-2 px-3">
                                                    <span class="px-2 py-0.5 rounded text-[10px] font-medium border <?= $statusBadge ?>">
                                                        <?= htmlspecialchars($pred['flood_status']) ?>
                                                    </span>
                                                </td>
                                                <td class="py-2 px-3 font-mono text-[10px] text-slate-500"><?= htmlspecialchars($pred['model_name'] ?? 'XGBoost') ?></td>
                                            </tr>
                                        <?php endforeach; ?>
                                    <?php else: ?>
                                        <tr>
                                            <td colspan="6" class="text-center py-4 text-slate-500 italic">No forecast records found. Run forecast_4days.py script.</td>
                                        </tr>
                                    <?php endif; ?>
                                </tbody>
                            </table>
                        </div>
                    </div>
                <?php endforeach; ?>
            </div>
        </section>

        <!-- Telemetry Logs Table -->
        <section class="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900">
                <h2 class="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <i class="fa-solid fa-database text-cyan-400"></i> Real-time Telemetry Ingestion Log
                </h2>
                <span class="text-[11px] text-slate-400 font-mono">Auto-refreshes (30s)</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                    <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                        <tr>
                            <th class="py-3 px-4">Recorded At</th>
                            <th class="py-3 px-4">Station</th>
                            <th class="py-3 px-4">Depth</th>
                            <th class="py-3 px-4">Alert Status</th>
                            <th class="py-3 px-4">Temp</th>
                            <th class="py-3 px-4">Humidity</th>
                            <th class="py-3 px-4">Rainfall</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/60 bg-slate-900/30">
                        <?php if ($logs_res && $logs_res->num_rows > 0): ?>
                            <?php while ($log = $logs_res->fetch_assoc()): ?>
                                <?php $is_sensor_err = (float)$log['scaled_depth_meters'] < 0; ?>
                                <tr class="hover:bg-slate-800/40 transition <?= $is_sensor_err ? 'bg-rose-950/20' : '' ?>">
                                    <td class="py-3 px-4 font-mono text-slate-400 text-[11px]"><?= $log['recorded_at'] ?></td>
                                    <td class="py-3 px-4 font-semibold text-white"><?= htmlspecialchars($log['station_name'] ?? 'ID: ' . $log['station_id']) ?></td>
                                    <td class="py-3 px-4 font-mono font-bold <?= $is_sensor_err ? 'text-rose-400' : 'text-cyan-300' ?>">
                                        <?= $log['scaled_depth_meters'] ?> m <?= $is_sensor_err ? '<span class="text-[10px] text-rose-500 font-normal ml-1">(Sensor Fault)</span>' : '' ?>
                                    </td>
                                    <td class="py-3 px-4">
                                        <?php
                                            $badgeClass = match($log['alert_status']) {
                                                'CRITICAL'    => 'bg-rose-950/80 text-rose-300 border-rose-800',
                                                'MAJOR FLOOD' => 'bg-orange-950/80 text-orange-300 border-orange-800',
                                                'MINOR FLOOD' => 'bg-amber-950/80 text-amber-300 border-amber-800',
                                                default       => 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                                            };
                                        ?>
                                        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-medium border <?= $badgeClass ?>">
                                            <?= htmlspecialchars($log['alert_status']) ?>
                                        </span>
                                    </td>
                                    <td class="py-3 px-4 font-mono text-slate-400"><?= $log['temperature'] !== null ? $log['temperature'] . ' °C' : 'N/A' ?></td>
                                    <td class="py-3 px-4 font-mono text-slate-400"><?= $log['humidity'] !== null ? $log['humidity'] . ' %' : 'N/A' ?></td>
                                    <td class="py-3 px-4 font-mono text-slate-400"><?= $log['rainfall'] !== null ? $log['rainfall'] . ' mm' : 'N/A' ?></td>
                                </tr>
                            <?php endwhile; ?>
                        <?php else: ?>
                            <tr>
                                <td colspan="7" class="text-center py-6 text-slate-500 italic">No telemetry data recorded yet.</td>
                            </tr>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </section>

    </main>

    <!-- Footer -->
    <footer class="bg-slate-900/90 border-t border-slate-800 text-center py-4 px-6 mt-8">
        <div class="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
            <div>
                &copy; <?= date('Y') ?> FloodMind Kelani. All rights reserved.
            </div>
            <div class="flex items-center gap-1.5 font-medium">
                <span>Powered by</span>
                <span class="text-cyan-400 font-bold tracking-wide">VEXEL IT</span>
                <span class="text-slate-600">|</span>
                <span class="text-slate-300">by Kavizz</span>
            </div>
        </div>
    </footer>

    <!-- Chart.js Graph Initialization Scripts -->
    <script>
    document.addEventListener("DOMContentLoaded", function () {
        <?php foreach ($stations as $st): ?>
            <?php 
                $st_id = $st['id'];
                $st_preds = $predictions_by_station[$st_id] ?? [];
                
                $labels = ["Current"];
                $data = [(float)($st['current_water_level'] ?? 0.0)];

                foreach ($st_preds as $p) {
                    $labels[] = "Day " . $p['prediction_day'];
                    $data[] = (float)$p['predicted_water_level'];
                }
            ?>
            
            (function() {
                const ctx = document.getElementById('chart_station_<?= $st_id ?>');
                if (!ctx) return;

                new Chart(ctx.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: <?= json_encode($labels) ?>,
                        datasets: [{
                            label: 'Water Level (m)',
                            data: <?= json_encode($data) ?>,
                            borderColor: '#22d3ee',
                            backgroundColor: 'rgba(34, 211, 238, 0.08)',
                            borderWidth: 2,
                            fill: true,
                            tension: 0.35,
                            pointBackgroundColor: '#22d3ee',
                            pointBorderColor: '#0f172a',
                            pointBorderWidth: 2,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            x: {
                                grid: { color: 'rgba(255, 255, 255, 0.03)' },
                                ticks: { color: '#64748b', font: { size: 10, family: 'monospace' } }
                            },
                            y: {
                                grid: { color: 'rgba(255, 255, 255, 0.03)' },
                                ticks: { color: '#64748b', font: { size: 10, family: 'monospace' } }
                            }
                        }
                    }
                });
            })();
        <?php endforeach; ?>
    });
    </script>
</body>
</html>