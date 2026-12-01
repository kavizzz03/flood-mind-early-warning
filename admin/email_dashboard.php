<?php
// ==========================================
// EMAIL BROADCAST DASHBOARD – FloodMind Kelani
// ==========================================
session_start();

$host = "127.0.0.1";
$user = "root";
$pass = "";
$db   = "floodmind kelani";

$dbError = false;
$pdo = null;

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    $dbError = true;
}

// Get user profile if logged in
$profile = null;
if (!$dbError && isset($_SESSION['user_phone'])) {
    $stmt = $pdo->prepare("SELECT * FROM user_subscribers WHERE phone_number = ?");
    $stmt->execute([$_SESSION['user_phone']]);
    $profile = $stmt->fetch();
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Email Broadcast Hub – FloodMind Kelani</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        body {
            background: #090d16;
            color: #e2e8f0;
            font-family: 'Inter', system-ui, -apple-system, sans-serif;
            overflow-x: hidden;
        }
        .glass-panel {
            background: rgba(15, 23, 42, 0.75);
            backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.07);
            box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.5);
        }
        .glass-panel-subtle {
            background: rgba(30, 41, 59, 0.4);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.04);
        }
        .table-dark-custom th {
            background: rgba(15, 23, 42, 0.95);
            color: #64748b;
            font-size: 0.7rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            padding: 0.85rem 0.75rem;
        }
        .table-dark-custom td {
            padding: 0.85rem 0.75rem;
            border-bottom: 1px solid rgba(255, 255, 255, 0.04);
            vertical-align: middle;
            font-size: 0.825rem;
        }
        .table-dark-custom tr:hover td {
            background: rgba(6, 182, 212, 0.04);
        }
        .form-control-dark {
            background: #0b1329;
            border: 1px solid #1e293b;
            color: #e2e8f0;
            border-radius: 0.75rem;
            padding: 0.65rem 1rem;
            font-size: 0.85rem;
            transition: all 0.25s ease;
        }
        .form-control-dark:focus {
            border-color: #06b6d4;
            box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.15);
            outline: none;
            background: #0f172a;
        }
        .form-control-dark::placeholder {
            color: #475569;
        }
        .form-select-dark {
            background: #0b1329;
            border: 1px solid #1e293b;
            color: #e2e8f0;
            border-radius: 0.75rem;
            padding: 0.65rem 2.25rem 0.65rem 1rem;
            font-size: 0.85rem;
            appearance: none;
            background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
            background-position: right 0.75rem center;
            background-repeat: no-repeat;
            background-size: 1.25em;
            transition: all 0.25s ease;
        }
        .form-select-dark:focus {
            border-color: #06b6d4;
            box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.15);
            outline: none;
            background: #0f172a;
        }
        .form-select-dark option {
            background: #0f172a;
            color: #e2e8f0;
        }
        .badge-zone {
            background: #1e293b;
            color: #cbd5e1;
            border: 1px solid rgba(255, 255, 255, 0.08);
            font-weight: 500;
            padding: 0.2rem 0.65rem;
            border-radius: 9999px;
            font-size: 0.72rem;
        }
        .btn-cyan-glow {
            background: linear-gradient(135deg, #06b6d4, #3b82f6);
            border: none;
            color: white;
            font-weight: 600;
            padding: 0.65rem 1.5rem;
            border-radius: 0.75rem;
            transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
            font-size: 0.85rem;
            box-shadow: 0 4px 15px rgba(6, 182, 212, 0.25);
        }
        .btn-cyan-glow:hover {
            transform: translateY(-1px);
            box-shadow: 0 6px 20px rgba(6, 182, 212, 0.4);
        }
        .btn-cyan-glow:disabled {
            opacity: 0.6;
            transform: none;
            box-shadow: none;
        }
        .btn-outline-custom {
            background: rgba(30, 41, 59, 0.5);
            border: 1px solid #1e293b;
            color: #94a3b8;
            border-radius: 0.75rem;
            padding: 0.45rem 0.9rem;
            font-size: 0.78rem;
            transition: all 0.2s;
        }
        .btn-outline-custom:hover {
            background: #1e293b;
            color: #f8fafc;
            border-color: #334155;
        }
        .btn-outline-custom.active {
            background: #06b6d4;
            border-color: #06b6d4;
            color: #090d16;
            font-weight: 700;
        }
        .scroll-table {
            max-height: 440px;
            overflow-y: auto;
        }
        .scroll-table::-webkit-scrollbar {
            width: 6px;
        }
        .scroll-table::-webkit-scrollbar-track {
            background: #090d16;
        }
        .scroll-table::-webkit-scrollbar-thumb {
            background: #1e293b;
            border-radius: 3px;
        }
        .scroll-table::-webkit-scrollbar-thumb:hover {
            background: #06b6d4;
        }
        .checkbox-custom {
            accent-color: #06b6d4;
            width: 1rem;
            height: 1rem;
            border-radius: 0.25rem;
            cursor: pointer;
        }
    </style>
</head>
<body class="min-h-screen flex flex-col justify-between">

    <!-- ===== HEADER ===== -->
    <header class="bg-slate-900/90 backdrop-blur-md border-b border-slate-800/80 sticky top-0 z-50 shadow-2xl">
        <div class="max-w-7xl mx-auto px-6 py-3.5 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div class="flex items-center gap-3.5">
                <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 text-slate-950 font-black">
                    <i class="fa-solid fa-water text-lg"></i>
                </div>
                <div>
                    <h1 class="text-base font-black tracking-wider uppercase bg-gradient-to-r from-cyan-400 via-teal-300 to-blue-400 bg-clip-text text-transparent">FloodMind Kelani</h1>
                    <p class="text-[10px] font-mono tracking-widest text-slate-400 uppercase">Early Warning & Monitoring System</p>
                </div>
            </div>
            
            <div class="flex items-center gap-3">
                <?php if ($profile): ?>
                    <div class="bg-slate-950/60 px-3.5 py-1.5 rounded-xl border border-slate-800/80 flex items-center gap-2.5">
                        <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span class="text-xs font-mono text-cyan-300 font-semibold"><?= htmlspecialchars($profile['full_name']) ?></span>
                    </div>
                <?php endif; ?>

                <a href="admin_dashboard.php" class="bg-slate-800/80 hover:bg-slate-700/80 text-xs px-3.5 py-2 border border-slate-700/60 rounded-xl font-mono tracking-wide text-slate-300 transition-all flex items-center gap-2 shadow-sm">
                    <i class="fa-solid fa-gauge-high text-cyan-400"></i> Admin Dashboard
                </a>
            </div>
        </div>
    </header>

    <!-- ===== MAIN CONTENT ===== -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full flex-grow">

        <?php if ($dbError): ?>
            <div class="bg-rose-950/40 border border-rose-500/30 p-4 rounded-2xl flex items-center gap-3 text-rose-300 text-sm">
                <i class="fa-solid fa-triangle-exclamation text-lg"></i>
                <div>
                    <span class="font-bold">Database Connection Error:</span> Could not connect to local MySQL server. Please verify database configurations.
                </div>
            </div>
        <?php endif; ?>

        <!-- Filter Panel -->
        <section class="glass-panel p-6 rounded-2xl">
            <div class="flex items-center justify-between mb-5">
                <div class="flex items-center gap-2.5">
                    <div class="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                        <i class="fa-solid fa-filter text-xs"></i>
                    </div>
                    <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">Audience Segmentation Filters</h2>
                </div>
                <button onclick="resetFilters()" class="text-xs text-slate-400 hover:text-cyan-400 transition-colors font-mono flex items-center gap-1">
                    <i class="fa-solid fa-rotate-left"></i> Reset Filters
                </button>
            </div>
            
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Keyword Search</label>
                    <div class="relative">
                        <span class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-500">
                            <i class="fa-solid fa-magnifying-glass text-xs"></i>
                        </span>
                        <input type="text" id="searchInput" class="form-control-dark w-full pl-9" placeholder="Name, email, phone...">
                    </div>
                </div>
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Monitoring Station</label>
                    <select id="stationSelect" class="form-select-dark w-full" onchange="loadSubscribers(1)">
                        <option value="">All Stations</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">District</label>
                    <select id="districtSelect" class="form-select-dark w-full" onchange="onDistrictChange()">
                        <option value="">All Districts</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Local Authority</label>
                    <select id="authoritySelect" class="form-select-dark w-full" onchange="onAuthorityChange()">
                        <option value="">All Authorities</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">GN Zone</label>
                    <select id="gnSelect" class="form-select-dark w-full" onchange="loadSubscribers(1)">
                        <option value="">All GN Zones</option>
                    </select>
                </div>
            </div>
        </section>

        <!-- Subscribers Table Section -->
        <section class="glass-panel p-6 rounded-2xl">
            <div class="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div class="flex items-center gap-2.5">
                    <div class="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        <i class="fa-solid fa-users text-xs"></i>
                    </div>
                    <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">Subscribers Directory</h2>
                </div>
                <div class="flex items-center gap-3">
                    <div class="bg-slate-950/60 px-3.5 py-1.5 rounded-xl border border-slate-800 text-xs font-mono">
                        <span class="text-slate-400">Selected Recipients:</span> 
                        <span id="selectedCount" class="text-cyan-400 font-bold ms-1">0</span>
                    </div>
                    <div class="bg-slate-950/60 px-3.5 py-1.5 rounded-xl border border-slate-800 text-xs font-mono text-slate-400" id="totalCountDisplay">
                        Loading...
                    </div>
                </div>
            </div>

            <div class="scroll-table rounded-xl border border-slate-800/80 bg-slate-950/40">
                <table class="table-dark-custom w-full text-left">
                    <thead>
                        <tr>
                            <th style="width: 45px;" class="text-center">
                                <input type="checkbox" id="selectAll" class="checkbox-custom">
                            </th>
                            <th>Subscriber Name & Address</th>
                            <th>Contact Channels</th>
                            <th>Administrative District</th>
                            <th>Authority & GN Division</th>
                        </tr>
                    </thead>
                    <tbody id="subscriberList">
                        <tr>
                            <td colspan="5" class="text-center text-slate-500 py-10">
                                <i class="fa-solid fa-spinner fa-spin mr-2"></i> Querying subscriber repository...
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- Pagination Bar -->
            <div class="flex flex-wrap items-center justify-between gap-3 mt-5 pt-3 border-t border-slate-800/60">
                <div class="text-xs font-mono text-slate-400" id="paginationInfo"></div>
                <div id="pagination" class="flex flex-wrap gap-1"></div>
            </div>
        </section>

        <!-- Broadcast Composer -->
        <section class="glass-panel p-6 rounded-2xl relative overflow-hidden">
            <div class="absolute top-0 right-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none"></div>
            
            <div class="flex items-center gap-2.5 mb-5">
                <div class="p-2 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20">
                    <i class="fa-solid fa-paper-plane text-xs"></i>
                </div>
                <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">Dispatch Email Broadcast</h2>
            </div>

            <div class="space-y-4">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div class="md:col-span-2">
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Email Subject Line</label>
                        <input type="text" id="emailSubject" class="form-control-dark w-full" placeholder="CRITICAL ALERT: Kelani River Water Level Rising – Immediate Precautionary Advisory">
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Template Presets</label>
                        <select id="templatePreset" class="form-select-dark w-full" onchange="applyTemplate(this.value)">
                            <option value="">Select Pre-built Template...</option>
                            <option value="warning">Minor Flood Warning Advisory</option>
                            <option value="critical">Critical Evacuation Order</option>
                            <option value="allclear">All-Clear Notice</option>
                        </select>
                    </div>
                </div>
                
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Message Content (HTML formatting fully supported)</label>
                    <textarea id="emailBody" rows="6" class="form-control-dark w-full" placeholder="Dear Resident,&#10;&#10;Automated monitoring nodes indicate rising telemetry along the Kelani River basin..."></textarea>
                </div>
                
                <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <div class="flex items-center gap-3">
                        <button id="sendBroadcastBtn" class="btn-cyan-glow flex items-center gap-2 cursor-pointer" onclick="sendBroadcast()">
                            <i class="fa-solid fa-paper-plane"></i> Execute Email Dispatch
                        </button>
                        <button onclick="previewBroadcast()" class="btn-outline-custom flex items-center gap-1.5">
                            <i class="fa-solid fa-eye text-xs"></i> Preview Message
                        </button>
                    </div>
                    <div id="statusMessage" class="font-mono text-xs text-slate-400"></div>
                </div>
            </div>
        </section>

    </main>

    <!-- ===== FOOTER ===== -->
    <footer class="bg-slate-950 border-t border-slate-900 py-6 mt-12">
        <div class="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] font-mono text-slate-500">
            <p>&copy; <?= date('Y') ?> FloodMind Kelani Early Warning Systems Infrastructure.</p>
            <div class="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400 shadow-inner">
                <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                <span>Broadcast Engine</span>
                <span class="text-cyan-400 font-bold tracking-wide uppercase">Vexel IT</span>
                <span class="text-slate-700">|</span>
                <span class="text-slate-300">by kavizz</span>
            </div>
        </div>
    </footer>

    <!-- ===== SCRIPTS ===== -->
    <script>
        let selectedRecipients = new Map();
        let currentPage = 1;

        document.addEventListener("DOMContentLoaded", () => {
            loadDropdownOptions();
            loadSubscribers(1);

            document.getElementById('searchInput').addEventListener('input', debounce(() => loadSubscribers(1), 400));

            document.getElementById('selectAll').addEventListener('change', function() {
                document.querySelectorAll('.sub-checkbox').forEach(cb => {
                    cb.checked = this.checked;
                    toggleRecipient(cb.dataset.email, cb.dataset.name, this.checked);
                });
                updateCount();
            });
        });

        function loadDropdownOptions() {
            const district = document.getElementById('districtSelect').value;
            const authority = document.getElementById('authoritySelect').value;

            fetch(`../backend/fetch_subscribers.php?action=get_options&district=${encodeURIComponent(district)}&local_authority=${encodeURIComponent(authority)}`)
                .then(res => res.json())
                .then(data => {
                    const stationSel = document.getElementById('stationSelect');
                    if (stationSel.options.length === 1 && data.stations) {
                        data.stations.forEach(s => stationSel.add(new Option(s.name, s.id)));
                    }
                    const distSel = document.getElementById('districtSelect');
                    if (distSel.options.length === 1 && data.districts) {
                        data.districts.forEach(d => distSel.add(new Option(d, d)));
                    }
                    const authSel = document.getElementById('authoritySelect');
                    const currentAuth = authSel.value;
                    authSel.innerHTML = '<option value="">All Authorities</option>';
                    if (data.authorities) {
                        data.authorities.forEach(a => authSel.add(new Option(a, a)));
                    }
                    authSel.value = currentAuth;

                    const gnSel = document.getElementById('gnSelect');
                    const currentGn = gnSel.value;
                    gnSel.innerHTML = '<option value="">All GN Zones</option>';
                    if (data.gn_zones) {
                        data.gn_zones.forEach(g => gnSel.add(new Option(g, g)));
                    }
                    gnSel.value = currentGn;
                })
                .catch(err => console.error("Error loading dropdown metadata:", err));
        }

        function onDistrictChange() {
            loadDropdownOptions();
            loadSubscribers(1);
        }

        function onAuthorityChange() {
            loadDropdownOptions();
            loadSubscribers(1);
        }

        function resetFilters() {
            document.getElementById('searchInput').value = '';
            document.getElementById('stationSelect').value = '';
            document.getElementById('districtSelect').value = '';
            document.getElementById('authoritySelect').value = '';
            document.getElementById('gnSelect').value = '';
            loadDropdownOptions();
            loadSubscribers(1);
        }

        function loadSubscribers(page = 1) {
            currentPage = page;
            const search    = document.getElementById('searchInput').value;
            const district  = document.getElementById('districtSelect').value;
            const authority = document.getElementById('authoritySelect').value;
            const gn        = document.getElementById('gnSelect').value;
            const station   = document.getElementById('stationSelect').value;

            const params = new URLSearchParams({
                search, district, local_authority: authority, gn_zone: gn, station_id: station, page
            });

            fetch(`../backend/fetch_subscribers.php?${params}`)
                .then(res => res.json())
                .then(data => {
                    const tbody = document.getElementById('subscriberList');
                    tbody.innerHTML = '';
                    
                    if (!data.subscribers || data.subscribers.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-slate-500 py-10"><i class="fa-solid fa-circle-info mr-2"></i> No matching subscribers found in database</td></tr>';
                        document.getElementById('totalCountDisplay').innerText = '0 records';
                        document.getElementById('paginationInfo').innerText = '';
                        document.getElementById('pagination').innerHTML = '';
                        return;
                    }

                    document.getElementById('totalCountDisplay').innerText = `${data.total} records total`;

                    data.subscribers.forEach(sub => {
                        const checked = selectedRecipients.has(sub.email) ? 'checked' : '';
                        tbody.innerHTML += `
                            <tr>
                                <td class="text-center">
                                    <input type="checkbox" class="checkbox-custom sub-checkbox" data-email="${sub.email}" data-name="${sub.full_name}" ${checked} onchange="onSingleCheck(this)">
                                </td>
                                <td>
                                    <div class="font-bold text-slate-200">${escapeHtml(sub.full_name)}</div>
                                    <div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(sub.address || 'N/A')}</div>
                                </td>
                                <td>
                                    <div class="text-cyan-400 font-mono text-xs">${escapeHtml(sub.email)}</div>
                                    <div class="text-[11px] text-slate-400 mt-0.5"><i class="fa-solid fa-phone mr-1 text-[9px]"></i>${escapeHtml(sub.phone_number)}</div>
                                </td>
                                <td><span class="badge-zone bg-slate-900 border-slate-700/80">${escapeHtml(sub.district)}</span></td>
                                <td>
                                    <span class="badge-zone mr-1">${escapeHtml(sub.local_authority)}</span>
                                    <span class="badge-zone bg-slate-900 text-slate-400 border-slate-800">${escapeHtml(sub.gn_zone)}</span>
                                </td>
                            </tr>
                        `;
                    });

                    renderPagination(data.pages, data.current_page);
                    document.getElementById('paginationInfo').innerText = `Displaying page ${data.current_page} of ${data.pages}`;
                })
                .catch(err => {
                    const tbody = document.getElementById('subscriberList');
                    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-rose-400 py-8"><i class="fa-solid fa-triangle-exclamation mr-1"></i> Failed to fetch records: ${err.message}</td></tr>`;
                });
        }

        function onSingleCheck(cb) {
            toggleRecipient(cb.dataset.email, cb.dataset.name, cb.checked);
            updateCount();
        }

        function toggleRecipient(email, name, add) {
            if (add) {
                selectedRecipients.set(email, { email, name });
            } else {
                selectedRecipients.delete(email);
            }
        }

        function updateCount() {
            document.getElementById('selectedCount').innerText = selectedRecipients.size;
        }

        function renderPagination(totalPages, currentPage) {
            const container = document.getElementById('pagination');
            container.innerHTML = '';
            if (totalPages <= 1) return;

            let startPage = Math.max(1, currentPage - 2);
            let endPage = Math.min(totalPages, startPage + 4);
            if (endPage - startPage < 4) {
                startPage = Math.max(1, endPage - 4);
            }

            for (let i = startPage; i <= endPage; i++) {
                const btn = document.createElement('button');
                btn.className = `btn-outline-custom ${i === currentPage ? 'active' : ''}`;
                btn.innerText = i;
                btn.onclick = () => loadSubscribers(i);
                container.appendChild(btn);
            }
        }

        function applyTemplate(type) {
            const subject = document.getElementById('emailSubject');
            const body = document.getElementById('emailBody');

            if (type === 'warning') {
                subject.value = "ADVISORY: Kelani River Water Level Approaching Minor Flood Threshold";
                body.value = "Dear Resident,\n\nTelemetry data from FloodMind Kelani automated monitoring nodes indicates rising water levels along the Kelani River basin. Residents residing in low-lying areas are advised to remain vigilant and monitor official updates.\n\nStay safe,\nFloodMind Kelani EWS Infrastructure";
            } else if (type === 'critical') {
                subject.value = "CRITICAL ALERT: Kelani River Major Flood – Immediate Evacuation Order";
                body.value = "URGENT ADVISORY:\n\nWater levels at key gauging stations have breached critical thresholds. Immediate evacuation to designated safe zones is strongly recommended for vulnerable sectors.\n\nTake essential documents and emergency kits.\n\nDisaster Management Division";
            } else if (type === 'allclear') {
                subject.value = "ALL-CLEAR NOTICE: Kelani River Water Levels Stabilizing";
                body.value = "Notice:\n\nTelemetry diagnostics confirm water levels along the Kelani River have receded below alert parameters and are currently stabilizing. Normal routines may resume with standard caution.\n\nFloodMind Kelani Monitoring Center";
            }
        }

        function previewBroadcast() {
            const subject = document.getElementById('emailSubject').value.trim();
            const body = document.getElementById('emailBody').value.trim();
            const count = selectedRecipients.size;

            if (!subject || !body) {
                alert('Please provide both a subject and message body before previewing.');
                return;
            }

            alert(`--- BROADCAST PREVIEW ---\nRecipients Targeted: ${count} selected\nSubject: ${subject}\n\nMessage Preview:\n${body}`);
        }

        function sendBroadcast() {
            const recipients = Array.from(selectedRecipients.values());
            const subject = document.getElementById('emailSubject').value.trim();
            const body = document.getElementById('emailBody').value.trim();

            if (recipients.length === 0) {
                alert('Please check and select at least one recipient from the directory.');
                return;
            }
            if (!subject || !body) {
                alert('Subject and message content are required.');
                return;
            }

            if (!confirm(`Are you sure you want to dispatch this broadcast email to ${recipients.length} recipients?`)) {
                return;
            }

            const status = document.getElementById('statusMessage');
            const sendBtn = document.getElementById('sendBroadcastBtn');
            sendBtn.disabled = true;
            status.className = 'font-mono text-xs text-cyan-400';
            status.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Dispatching to ${recipients.length} recipients...`;

            fetch('../backend/send_broadcast.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ recipients, subject, body })
            })
            .then(res => res.json())
            .then(data => {
                sendBtn.disabled = false;
                if (data.success) {
                    status.className = 'font-mono text-xs text-emerald-400';
                    status.innerHTML = `<i class="fa-solid fa-circle-check mr-1"></i> Successfully Sent: ${data.sent} | Failed: ${data.failed}`;
                } else {
                    status.className = 'font-mono text-xs text-rose-400';
                    status.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> Error: ${data.message}`;
                }
            })
            .catch(err => {
                sendBtn.disabled = false;
                status.className = 'font-mono text-xs text-rose-400';
                status.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> Network error: ${err.message}`;
            });
        }

        function escapeHtml(str) {
            if (!str) return '';
            return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
        }

        function debounce(func, delay) {
            let timer;
            return function(...args) {
                clearTimeout(timer);
                timer = setTimeout(() => func.apply(this, args), delay);
            };
        }
    </script>
</body>
</html>