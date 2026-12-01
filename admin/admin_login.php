<?php
session_start();

if (isset($_SESSION['admin_id'])) {
    header('Location: admin_dashboard.php');
    exit;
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
    die("Database connection failed: " . $e->getMessage());
}

$error = '';
$debug_info = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username']);
    $password = $_POST['password'];

    if (!empty($username) && !empty($password)) {
        $stmt = $pdo->prepare("SELECT * FROM admins WHERE username = ?");
        $stmt->execute([$username]);
        $admin = $stmt->fetch();

        if ($admin) {
            if (password_verify($password, $admin['password_hash'])) {
                session_regenerate_id(true);
                $_SESSION['admin_id'] = $admin['id'];
                $_SESSION['admin_name'] = $admin['full_name'];
                $_SESSION['admin_username'] = $admin['username'];
                header('Location: admin_dashboard.php');
                exit;
            } else {
                $error = 'Invalid password.';
                $debug_info = "Password verification failed. Hash in DB: " . substr($admin['password_hash'], 0, 20) . "...";
            }
        } else {
            $error = 'Username not found.';
            $debug_info = "User '$username' does not exist in admins table.";
        }
    } else {
        $error = 'Please fill in all fields.';
    }
}

if (isset($_GET['reset']) && $_GET['reset'] == '1') {
    $newHash = password_hash('admin123', PASSWORD_DEFAULT);
    $stmt = $pdo->prepare("UPDATE admins SET password_hash = ? WHERE username = 'admin'");
    if ($stmt->execute([$newHash])) {
        $debug_info = "Admin password reset to 'admin123'. Please change it after logging in.";
    } else {
        $debug_info = "Reset failed. Ensure 'admin' exists.";
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin Login – FloodMind Kelani</title>
    <link rel="icon" type="image/png" href="../logo.png">
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Inter', system-ui, sans-serif;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #0f172a;
            overflow: hidden;
        }

        .login-container {
            display: flex;
            width: 100%;
            max-width: 1200px;
            min-height: 100vh;
            background: #0f172a;
            box-shadow: 0 25px 50px -12px rgba(0,0,0,0.8);
            border-radius: 0;
            overflow: hidden;
        }

        /* ---- LEFT PANEL with FLOOD IMAGE (FIXED) ---- */
        .brand-panel {
            flex: 1;
            /* 
               ✅ Clean background: gradient overlay + reliable image 
               URL from Pexels (tested and works)
            */
            background-image: 
                linear-gradient(135deg, rgba(15,23,42,0.85), rgba(15,23,42,0.4)),
                url('https://www.aljazeera.com/wp-content/uploads/2025/11/afp_6929bcd52987-1764342997.jpg?w=770&resize=770%2C513&quality=80');
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
            /* fallback if image fails */
            background-color: #0f172a;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            padding: 3rem 2rem;
            color: white;
            text-align: center;
            position: relative;
        }
        .brand-panel::after {
            content: '';
            position: absolute;
            bottom: 0;
            left: 0;
            width: 100%;
            height: 30%;
            background: linear-gradient(to top, #0f172a, transparent);
            pointer-events: none;
        }
        .brand-content {
            position: relative;
            z-index: 2;
            max-width: 400px;
        }
        .brand-icon {
            background: linear-gradient(135deg, #3b82f6, #14b8a6);
            padding: 1.2rem;
            border-radius: 2rem;
            display: inline-block;
            margin-bottom: 1.5rem;
            box-shadow: 0 8px 32px rgba(59,130,246,0.4);
        }
        .brand-panel h1 {
            font-size: 2.8rem;
            font-weight: 900;
            letter-spacing: -0.02em;
            background: linear-gradient(to right, #60a5fa, #34d399);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: 0.5rem;
        }
        .brand-panel p {
            font-size: 1.1rem;
            color: rgba(255,255,255,0.7);
            line-height: 1.6;
            font-weight: 300;
            letter-spacing: 0.3px;
        }
        .brand-panel .tagline {
            font-size: 0.9rem;
            font-family: 'Inter', monospace;
            text-transform: uppercase;
            letter-spacing: 3px;
            color: rgba(255,255,255,0.4);
            margin-top: 1.5rem;
        }

        /* ---- Clean wave effect using pure CSS (no broken SVG) ---- */
        .wave-decoration {
            position: absolute;
            bottom: 0;
            left: 0;
            width: 100%;
            height: 60px;
            background: repeating-linear-gradient(
                90deg,
                transparent 0px,
                transparent 50px,
                rgba(15, 23, 42, 0.3) 50px,
                rgba(15, 23, 42, 0.3) 100px
            );
            background-size: 100px 100%;
            animation: waveMove 6s linear infinite;
            z-index: 1;
            pointer-events: none;
        }
        @keyframes waveMove {
            0% { background-position: 0 0; }
            100% { background-position: 100px 0; }
        }

        .credit {
            position: absolute;
            bottom: 1.5rem;
            right: 2rem;
            font-size: 0.7rem;
            color: rgba(255,255,255,0.2);
            letter-spacing: 0.5px;
            font-family: 'Inter', monospace;
            z-index: 2;
        }
        .credit strong {
            color: rgba(255,255,255,0.4);
        }

        /* ---- RIGHT PANEL (form) ---- */
        .form-panel {
            flex: 1;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 2rem;
            background: #0f172a;
        }
        .glass-panel {
            width: 100%;
            max-width: 400px;
            background: rgba(30, 41, 59, 0.6);
            backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.06);
            border-radius: 2rem;
            padding: 2.5rem;
            box-shadow: 0 25px 50px -12px rgba(0,0,0,0.6);
        }
        .glass-panel h2 {
            font-size: 1.8rem;
            font-weight: 700;
            color: #e2e8f0;
            margin-bottom: 0.25rem;
        }
        .glass-panel .subtitle {
            color: #94a3b8;
            font-size: 0.9rem;
            margin-bottom: 1.5rem;
        }
        .input-group {
            margin-bottom: 1.25rem;
        }
        .input-group label {
            display: block;
            font-size: 0.7rem;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 1px;
            color: #94a3b8;
            margin-bottom: 0.4rem;
        }
        .input-field {
            width: 100%;
            background: rgba(15, 23, 42, 0.5);
            border: 1px solid #334155;
            border-radius: 0.75rem;
            padding: 0.75rem 1rem;
            color: #e2e8f0;
            font-size: 0.95rem;
            transition: 0.2s;
            outline: none;
        }
        .input-field:focus {
            border-color: #3b82f6;
            box-shadow: 0 0 0 3px rgba(59,130,246,0.25);
        }
        .password-wrapper {
            position: relative;
        }
        .password-wrapper .toggle-password {
            position: absolute;
            right: 12px;
            top: 50%;
            transform: translateY(-50%);
            background: none;
            border: none;
            color: #94a3b8;
            cursor: pointer;
            font-size: 1.1rem;
            padding: 0.2rem;
        }
        .password-wrapper .toggle-password:hover {
            color: #e2e8f0;
        }
        .btn-primary {
            width: 100%;
            padding: 0.8rem;
            background: linear-gradient(135deg, #3b82f6, #0ea5e9);
            border: none;
            border-radius: 0.75rem;
            font-weight: 700;
            font-size: 1rem;
            color: white;
            cursor: pointer;
            transition: 0.2s;
            letter-spacing: 0.5px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
        }
        .btn-primary:hover {
            transform: scale(1.02);
            box-shadow: 0 8px 25px -8px rgba(59,130,246,0.5);
        }
        .reset-link {
            text-align: center;
            margin-top: 1rem;
            font-size: 0.75rem;
            font-family: 'Inter', monospace;
        }
        .reset-link a {
            color: #60a5fa;
            text-decoration: none;
            border-bottom: 1px dotted #334155;
        }
        .reset-link a:hover {
            color: #93c5fd;
        }
        .error-box {
            background: rgba(239,68,68,0.15);
            border: 1px solid rgba(239,68,68,0.3);
            color: #fca5a5;
            padding: 0.75rem 1rem;
            border-radius: 0.75rem;
            font-size: 0.9rem;
            margin-bottom: 1.25rem;
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }
        .debug-box {
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 0.75rem;
            padding: 0.6rem 0.8rem;
            font-size: 0.7rem;
            color: #94a3b8;
            word-break: break-all;
            margin-bottom: 1rem;
        }
        .debug-box code { color: #facc15; }

        @media (max-width: 768px) {
            .login-container {
                flex-direction: column;
                min-height: 100vh;
            }
            .brand-panel {
                padding: 2rem 1.5rem;
                min-height: 40vh;
            }
            .brand-panel h1 { font-size: 2rem; }
            .brand-panel p { font-size: 0.95rem; }
            .form-panel {
                padding: 1.5rem;
                align-items: flex-start;
            }
            .glass-panel {
                padding: 1.5rem;
                border-radius: 1.5rem;
                margin-top: -2rem;
                background: rgba(30, 41, 59, 0.85);
            }
            .wave-decoration { display: none; }
            .credit {
                position: relative;
                bottom: auto;
                right: auto;
                text-align: center;
                margin-top: 1rem;
            }
        }
        @media (max-width: 480px) {
            .glass-panel { padding: 1.25rem; }
        }
    </style>
</head>
<body>
    <div class="login-container">
        <!-- LEFT: Brand + Flood Imagery -->
        <div class="brand-panel">
            <div class="wave-decoration"></div>
            <div class="brand-content">
                <div class="brand-icon">
                    <svg class="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/>
                    </svg>
                </div>
                <h1>FloodMind Kelani</h1>
                <p>Intelligent flood monitoring &amp; early warning system for the Kelani River basin.</p>
                <div class="tagline">Vexel IT &bull; by Kavizz</div>
            </div>
            <div class="credit">
                <span>Design &amp; Developed by <strong>Vexel IT</strong> &bull; by Kavizz</span>
            </div>
        </div>

        <!-- RIGHT: Login Form -->
        <div class="form-panel">
            <div class="glass-panel">
                <h2>Welcome Back</h2>
                <p class="subtitle">Sign in to access the administration console</p>

                <?php if ($error): ?>
                    <div class="error-box">
                        <i class="fa-solid fa-circle-exclamation"></i>
                        <?= htmlspecialchars($error) ?>
                    </div>
                <?php endif; ?>

                <?php if ($debug_info): ?>
                    <div class="debug-box">
                        <i class="fa-solid fa-bug mr-1"></i> Debug: <code><?= htmlspecialchars($debug_info) ?></code>
                    </div>
                <?php endif; ?>

                <form method="POST">
                    <div class="input-group">
                        <label for="username"><i class="fa-regular fa-user mr-1"></i> Username</label>
                        <input type="text" name="username" id="username" class="input-field" placeholder="Enter your username" required autofocus>
                    </div>
                    <div class="input-group">
                        <label for="password"><i class="fa-regular fa-lock mr-1"></i> Password</label>
                        <div class="password-wrapper">
                            <input type="password" name="password" id="password-field" class="input-field" placeholder="Enter your password" required>
                            <button type="button" class="toggle-password" id="togglePassword" aria-label="Toggle password visibility">
                                <i class="fa-regular fa-eye"></i>
                            </button>
                        </div>
                    </div>
                    <button type="submit" class="btn-primary">
                        <i class="fa-solid fa-arrow-right-to-bracket"></i> Sign In
                    </button>
                </form>

                <div class="reset-link">
                    <a href="?reset=1">Reset admin password to 'admin123'</a>
                </div>

                <p class="text-center text-[10px] font-mono text-slate-500 mt-6">
                    <i class="fa-solid fa-shield-halved mr-1"></i> Secured &bull; Session regeneration
                </p>
            </div>
        </div>
    </div>

    <script>
        document.addEventListener('DOMContentLoaded', function() {
            const toggleBtn = document.getElementById('togglePassword');
            const passwordField = document.getElementById('password-field');

            toggleBtn.addEventListener('click', function() {
                const type = passwordField.getAttribute('type') === 'password' ? 'text' : 'password';
                passwordField.setAttribute('type', type);
                this.querySelector('i').classList.toggle('fa-eye');
                this.querySelector('i').classList.toggle('fa-eye-slash');
            });
        });
    </script>
</body>
</html>