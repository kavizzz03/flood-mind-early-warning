<?php
// ==========================================
// USER MANAGEMENT DASHBOARD – FloodMind Kelani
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
    <title>User Management – FloodMind Kelani</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        /* ===== GLOBAL & GLASS ===== */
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
            width: 100%;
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
            width: 100%;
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
            cursor: pointer;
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
            cursor: pointer;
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
        .btn-danger-outline {
            background: rgba(220, 38, 38, 0.1);
            border: 1px solid #dc2626;
            color: #f87171;
            border-radius: 0.75rem;
            padding: 0.35rem 0.7rem;
            font-size: 0.78rem;
            transition: all 0.2s;
            cursor: pointer;
        }
        .btn-danger-outline:hover {
            background: #dc2626;
            color: white;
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
        /* Modal */
        .modal-overlay {
            display: none;
            position: fixed;
            top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.7);
            backdrop-filter: blur(6px);
            z-index: 1000;
            align-items: center;
            justify-content: center;
        }
        .modal-overlay.active {
            display: flex;
        }
        .modal-box {
            background: rgba(15, 23, 42, 0.95);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 1.5rem;
            padding: 2rem;
            max-width: 600px;
            width: 90%;
            max-height: 90vh;
            overflow-y: auto;
            box-shadow: 0 30px 60px -20px rgba(0,0,0,0.8);
            position: relative;
        }
        .modal-close {
            position: absolute;
            top: 1rem;
            right: 1.5rem;
            color: #94a3b8;
            font-size: 1.5rem;
            cursor: pointer;
            transition: color 0.2s;
        }
        .modal-close:hover {
            color: #f8fafc;
        }
        .modal-title {
            font-size: 1.1rem;
            font-weight: 700;
            font-family: monospace;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #e2e8f0;
            margin-bottom: 1.5rem;
        }
    </style>
</head>
<body class="min-h-screen flex flex-col justify-between">

    <!-- ===== HEADER (identical to broadcast) ===== -->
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

        <!-- Back to Admin Dashboard (extra) -->
        <div>
            <a href="admin_dashboard.php" class="btn-outline-custom inline-flex items-center gap-2">
                <i class="fa-solid fa-arrow-left"></i> Back to Admin Dashboard
            </a>
        </div>

        <!-- User Management Panel -->
        <section class="glass-panel p-6 rounded-2xl">
            <div class="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div class="flex items-center gap-2.5">
                    <div class="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        <i class="fa-solid fa-users-gear text-xs"></i>
                    </div>
                    <h2 class="text-sm font-bold font-mono uppercase tracking-wider text-slate-200">User Management</h2>
                </div>
                <div class="flex items-center gap-3">
                    <button onclick="openAddModal()" class="btn-cyan-glow flex items-center gap-2 text-sm py-2 px-4">
                        <i class="fa-solid fa-plus"></i> Add User
                    </button>
                    <div class="bg-slate-950/60 px-3.5 py-1.5 rounded-xl border border-slate-800 text-xs font-mono text-slate-400" id="totalCountDisplay">
                        Loading...
                    </div>
                </div>
            </div>

            <!-- Search & Filters -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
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
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">District</label>
                    <select id="districtSelect" class="form-select-dark w-full" onchange="loadUsers(1)">
                        <option value="">All Districts</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Local Authority</label>
                    <select id="authoritySelect" class="form-select-dark w-full" onchange="loadUsers(1)">
                        <option value="">All Authorities</option>
                    </select>
                </div>
            </div>

            <!-- Table -->
            <div class="scroll-table rounded-xl border border-slate-800/80 bg-slate-950/40">
                <table class="table-dark-custom w-full text-left">
                    <thead>
                        <tr>
                            <th>Phone</th>
                            <th>Full Name</th>
                            <th>Email</th>
                            <th>District</th>
                            <th>Authority / GN</th>
                            <th style="width: 120px;">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="userList">
                        <tr>
                            <td colspan="6" class="text-center text-slate-500 py-10">
                                <i class="fa-solid fa-spinner fa-spin mr-2"></i> Loading users...
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- Pagination -->
            <div class="flex flex-wrap items-center justify-between gap-3 mt-5 pt-3 border-t border-slate-800/60">
                <div class="text-xs font-mono text-slate-400" id="paginationInfo"></div>
                <div id="pagination" class="flex flex-wrap gap-1"></div>
            </div>
        </section>

    </main>

    <!-- ===== FOOTER (identical, with "User Management" label) ===== -->
    <footer class="bg-slate-950 border-t border-slate-900 py-6 mt-12">
        <div class="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] font-mono text-slate-500">
            <p>&copy; <?= date('Y') ?> FloodMind Kelani Early Warning Systems Infrastructure.</p>
            <div class="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400 shadow-inner">
                <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                <span>User Management</span>
                <span class="text-cyan-400 font-bold tracking-wide uppercase">Vexel IT</span>
                <span class="text-slate-700">|</span>
                <span class="text-slate-300">by kavizz</span>
            </div>
        </div>
    </footer>

    <!-- ===== MODALS ===== -->
    <!-- Add/Edit User Modal -->
    <div id="userModal" class="modal-overlay">
        <div class="modal-box">
            <span class="modal-close" onclick="closeModal()">&times;</span>
            <div class="modal-title" id="modalTitle">Add New User</div>
            <form id="userForm" onsubmit="return submitUserForm(event)">
                <input type="hidden" id="editPhone" value="">

                <div class="space-y-4">
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Phone Number *</label>
                        <input type="text" id="phoneInput" class="form-control-dark" placeholder="+94 77 123 4567" required>
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Full Name *</label>
                        <input type="text" id="nameInput" class="form-control-dark" placeholder="John Doe" required>
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Email *</label>
                        <input type="email" id="emailInput" class="form-control-dark" placeholder="john@example.com" required>
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Address</label>
                        <input type="text" id="addressInput" class="form-control-dark" placeholder="123 Main St">
                    </div>

                    <!-- Cascading Geographic Dropdowns -->
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">District *</label>
                        <select id="editDistrict" name="district" class="form-select-dark" required>
                            <option value="">Select District</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Local Authority *</label>
                        <select id="editLocalAuth" name="local_authority" class="form-select-dark" required disabled>
                            <option value="">Select Local Authority</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">GN Zone *</label>
                        <select id="editGn" name="gn_zone" class="form-select-dark" required disabled>
                            <option value="">Select GN Zone</option>
                        </select>
                    </div>

                    <div>
                        <label class="block text-[10px] font-mono tracking-widest uppercase text-slate-400 mb-1.5">Password <?= isset($editPhone) ? '(leave blank to keep current)' : '*' ?></label>
                        <input type="password" id="passwordInput" class="form-control-dark" placeholder="••••••••">
                    </div>
                </div>

                <div class="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-800/60">
                    <button type="button" onclick="closeModal()" class="btn-outline-custom">Cancel</button>
                    <button type="submit" class="btn-cyan-glow" id="modalSubmitBtn">Save User</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Delete Confirmation Modal -->
    <div id="deleteModal" class="modal-overlay">
        <div class="modal-box max-w-md">
            <span class="modal-close" onclick="closeDeleteModal()">&times;</span>
            <div class="modal-title text-rose-400">Confirm Deletion</div>
            <p class="text-slate-300 mb-6">Are you sure you want to delete user <strong id="deleteUserName"></strong>? This action cannot be undone.</p>
            <div class="flex justify-end gap-3">
                <button onclick="closeDeleteModal()" class="btn-outline-custom">Cancel</button>
                <button onclick="confirmDelete()" class="btn-danger-outline" style="padding: 0.65rem 1.5rem; font-weight: 600;">Delete Permanently</button>
            </div>
        </div>
    </div>

    <!-- ===== SCRIPTS ===== -->
    <script>
        let currentPage = 1;
        let deleteTarget = null; // phone of user to delete
        let locationData = [];   // for cascading dropdowns

        // DOM refs for cascading
        const distSelect = document.getElementById('editDistrict');
        const authSelect = document.getElementById('editLocalAuth');
        const gnSelect = document.getElementById('editGn');

        document.addEventListener("DOMContentLoaded", () => {
            loadDropdownOptions();
            loadUsers(1);
            loadLocationData();

            document.getElementById('searchInput').addEventListener('input', debounce(() => loadUsers(1), 400));
            document.getElementById('districtSelect').addEventListener('change', () => loadUsers(1));
            document.getElementById('authoritySelect').addEventListener('change', () => loadUsers(1));
        });

        // ---- Load location data for cascading ----
        function loadLocationData() {
            fetch('../backend/api/locations.php')
                .then(res => res.json())
                .then(data => {
                    locationData = data;
                    populateDistrictOptions();
                    setupCascading();
                })
                .catch(err => console.error('Failed to load locations:', err));
        }

        function populateDistrictOptions() {
            const districts = [...new Set(locationData.map(item => item.district))];
            distSelect.innerHTML = '<option value="">Select District</option>';
            districts.forEach(d => {
                distSelect.innerHTML += `<option value="${d}">${d}</option>`;
            });
        }

        function setupCascading() {
            distSelect.addEventListener('change', function() {
                authSelect.innerHTML = '<option value="">Select Local Authority</option>';
                gnSelect.innerHTML = '<option value="">Select GN Zone</option>';
                authSelect.disabled = true;
                gnSelect.disabled = true;
                if (this.value) {
                    const authorities = [...new Set(locationData.filter(i => i.district === this.value).map(i => i.local_authority))];
                    authorities.forEach(a => {
                        authSelect.innerHTML += `<option value="${a}">${a}</option>`;
                    });
                    authSelect.disabled = false;
                }
            });

            authSelect.addEventListener('change', function() {
                gnSelect.innerHTML = '<option value="">Select GN Zone</option>';
                gnSelect.disabled = true;
                if (this.value && distSelect.value) {
                    const zones = [...new Set(locationData.filter(i => i.district === distSelect.value && i.local_authority === this.value).map(i => i.gn_zone))];
                    zones.forEach(g => {
                        gnSelect.innerHTML += `<option value="${g}">${g}</option>`;
                    });
                    gnSelect.disabled = false;
                }
            });
        }

        // ---- Load dropdown options for filters (district & authority) ----
        function loadDropdownOptions() {
            fetch('../backend/fetch_subscribers.php?action=get_options')
                .then(res => res.json())
                .then(data => {
                    const distSel = document.getElementById('districtSelect');
                    if (distSel.options.length === 1 && data.districts) {
                        data.districts.forEach(d => distSel.add(new Option(d, d)));
                    }
                    const authSel = document.getElementById('authoritySelect');
                    if (authSel.options.length === 1 && data.authorities) {
                        data.authorities.forEach(a => authSel.add(new Option(a, a)));
                    }
                })
                .catch(err => console.error("Error loading dropdowns:", err));
        }

        // ---- Load users via AJAX (using fetch_subscribers.php) ----
        function loadUsers(page = 1) {
            currentPage = page;
            const search = document.getElementById('searchInput').value;
            const district = document.getElementById('districtSelect').value;
            const authority = document.getElementById('authoritySelect').value;

            const params = new URLSearchParams({
                search, district, local_authority: authority, page
            });

            fetch(`../backend/fetch_subscribers.php?${params}`)
                .then(res => res.json())
                .then(data => {
                    const tbody = document.getElementById('userList');
                    tbody.innerHTML = '';

                    if (!data.subscribers || data.subscribers.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-slate-500 py-10"><i class="fa-solid fa-circle-info mr-2"></i> No users found</td></tr>';
                        document.getElementById('totalCountDisplay').innerText = '0 users';
                        document.getElementById('paginationInfo').innerText = '';
                        document.getElementById('pagination').innerHTML = '';
                        return;
                    }

                    document.getElementById('totalCountDisplay').innerText = `${data.total} users`;

                    data.subscribers.forEach(user => {
                        tbody.innerHTML += `
                            <tr>
                                <td class="font-mono text-xs text-cyan-300">${escapeHtml(user.phone_number)}</td>
                                <td><span class="font-bold text-slate-200">${escapeHtml(user.full_name)}</span></td>
                                <td class="text-slate-300">${escapeHtml(user.email)}</td>
                                <td><span class="badge-zone">${escapeHtml(user.district)}</span></td>
                                <td>
                                    <span class="badge-zone mr-1">${escapeHtml(user.local_authority)}</span>
                                    <span class="badge-zone bg-slate-900 text-slate-400 border-slate-800">${escapeHtml(user.gn_zone)}</span>
                                </td>
                                <td>
                                    <button onclick="openEditModal('${escapeJs(user.phone_number)}')" class="btn-outline-custom text-xs py-1 px-2 mr-1" title="Edit">
                                        <i class="fa-solid fa-pen"></i>
                                    </button>
                                    <button onclick="openDeleteModal('${escapeJs(user.phone_number)}', '${escapeJs(user.full_name)}')" class="btn-danger-outline text-xs py-1 px-2" title="Delete">
                                        <i class="fa-solid fa-trash"></i>
                                    </button>
                                </td>
                            </tr>
                        `;
                    });

                    renderPagination(data.pages, data.current_page);
                    document.getElementById('paginationInfo').innerText = `Page ${data.current_page} of ${data.pages}`;
                })
                .catch(err => {
                    document.getElementById('userList').innerHTML = `<tr><td colspan="6" class="text-center text-rose-400 py-8"><i class="fa-solid fa-triangle-exclamation mr-1"></i> Error: ${err.message}</td></tr>`;
                });
        }

        // ---- Pagination ----
        function renderPagination(totalPages, currentPage) {
            const container = document.getElementById('pagination');
            container.innerHTML = '';
            if (totalPages <= 1) return;

            let start = Math.max(1, currentPage - 2);
            let end = Math.min(totalPages, start + 4);
            if (end - start < 4) start = Math.max(1, end - 4);

            for (let i = start; i <= end; i++) {
                const btn = document.createElement('button');
                btn.className = `btn-outline-custom ${i === currentPage ? 'active' : ''}`;
                btn.innerText = i;
                btn.onclick = () => loadUsers(i);
                container.appendChild(btn);
            }
        }

        // ---- Modal controls ----
        function openAddModal() {
            document.getElementById('modalTitle').innerText = 'Add New User';
            document.getElementById('editPhone').value = '';
            document.getElementById('userForm').reset();
            document.getElementById('passwordInput').required = true;
            document.getElementById('passwordInput').placeholder = 'New password (required)';
            // Reset cascading dropdowns
            distSelect.value = '';
            authSelect.innerHTML = '<option value="">Select Local Authority</option>';
            gnSelect.innerHTML = '<option value="">Select GN Zone</option>';
            authSelect.disabled = true;
            gnSelect.disabled = true;
            document.getElementById('modalSubmitBtn').innerText = 'Add User';
            document.getElementById('userModal').classList.add('active');
        }

        function openEditModal(phone) {
            document.getElementById('modalTitle').innerText = 'Edit User';
            document.getElementById('editPhone').value = phone;
            document.getElementById('passwordInput').required = false;
            document.getElementById('passwordInput').placeholder = 'Leave blank to keep current';
            document.getElementById('modalSubmitBtn').innerText = 'Update User';

            // Fetch user data
            fetch(`../backend/user_operations.php?action=get_user&phone=${encodeURIComponent(phone)}`)
                .then(res => res.json())
                .then(data => {
                    if (!data.success) {
                        alert('Error: ' + data.message);
                        return;
                    }
                    const u = data.user;
                    document.getElementById('phoneInput').value = u.phone_number;
                    document.getElementById('nameInput').value = u.full_name;
                    document.getElementById('emailInput').value = u.email;
                    document.getElementById('addressInput').value = u.address || '';

                    // Set district and trigger cascading
                    distSelect.value = u.district;
                    const event = new Event('change');
                    distSelect.dispatchEvent(event);
                    setTimeout(() => {
                        authSelect.value = u.local_authority;
                        const event2 = new Event('change');
                        authSelect.dispatchEvent(event2);
                        setTimeout(() => {
                            gnSelect.value = u.gn_zone;
                        }, 100);
                    }, 150);

                    document.getElementById('userModal').classList.add('active');
                })
                .catch(err => alert('Failed to load user: ' + err.message));
        }

        function closeModal() {
            document.getElementById('userModal').classList.remove('active');
        }

        function openDeleteModal(phone, name) {
            deleteTarget = phone;
            document.getElementById('deleteUserName').innerText = name;
            document.getElementById('deleteModal').classList.add('active');
        }

        function closeDeleteModal() {
            document.getElementById('deleteModal').classList.remove('active');
            deleteTarget = null;
        }

        function confirmDelete() {
            if (!deleteTarget) return;
            fetch('../backend/user_operations.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `action=delete_user&phone=${encodeURIComponent(deleteTarget)}`
            })
            .then(res => res.json())
            .then(data => {
                closeDeleteModal();
                if (data.success) {
                    alert('User deleted successfully.');
                    loadUsers(currentPage);
                } else {
                    alert('Error: ' + data.message);
                }
            })
            .catch(err => alert('Request failed: ' + err.message));
        }

        // ---- Submit form (add/update) ----
        function submitUserForm(e) {
            e.preventDefault();
            const editPhone = document.getElementById('editPhone').value;
            const phone = document.getElementById('phoneInput').value.trim();
            const name = document.getElementById('nameInput').value.trim();
            const email = document.getElementById('emailInput').value.trim();
            const address = document.getElementById('addressInput').value.trim();
            const district = document.getElementById('editDistrict').value;
            const authority = document.getElementById('editLocalAuth').value;
            const gn = document.getElementById('editGn').value;
            const password = document.getElementById('passwordInput').value;

            if (!phone || !name || !email || !district || !authority || !gn) {
                alert('All fields marked with * are required.');
                return false;
            }

            const isEdit = editPhone !== '';
            const action = isEdit ? 'update_user' : 'add_user';
            const data = {
                action: action,
                phone: phone,
                full_name: name,
                email: email,
                address: address,
                district: district,
                local_authority: authority,
                gn_zone: gn,
                password: password
            };
            if (isEdit) {
                data.editPhone = editPhone;
            }

            const btn = document.getElementById('modalSubmitBtn');
            btn.disabled = true;
            btn.innerText = 'Saving...';

            fetch('../backend/user_operations.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams(data)
            })
            .then(res => res.json())
            .then(resp => {
                btn.disabled = false;
                btn.innerText = isEdit ? 'Update User' : 'Add User';
                if (resp.success) {
                    alert(isEdit ? 'User updated successfully.' : 'User added successfully.');
                    closeModal();
                    loadUsers(currentPage);
                } else {
                    alert('Error: ' + resp.message);
                }
            })
            .catch(err => {
                btn.disabled = false;
                btn.innerText = isEdit ? 'Update User' : 'Add User';
                alert('Request failed: ' + err.message);
            });

            return false;
        }

        // ---- Utility functions ----
        function escapeHtml(str) {
            if (!str) return '';
            return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
        }
        function escapeJs(str) {
            return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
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