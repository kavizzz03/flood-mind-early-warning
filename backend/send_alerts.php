<?php
// send_alerts.php
header('Content-Type: application/json');

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require __DIR__ . '/../PHPMailer/src/Exception.php';
require __DIR__ . '/../PHPMailer/src/PHPMailer.php';
require __DIR__ . '/../PHPMailer/src/SMTP.php';

// Database Configuration
$host    = '127.0.0.1'; 
$db      = 'floodmind kelani';
$user    = 'root';
$pass    = '';
$charset = 'utf8mb4';

$dsn = "mysql:host=$host;port=3306;dbname=$db;charset=$charset";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    echo json_encode([
        'success' => false, 
        'message' => "Database Connection Failed: " . $e->getMessage()
    ]);
    exit;
}

// 1. Fetch active alerts for Kelani River Basin stations
$alertQuery = "
    SELECT 
        fp.id AS prediction_id,
        fp.station_id,
        s.name AS station_name,
        fp.prediction_date,
        fp.prediction_day,
        fp.predicted_water_level,
        fp.predicted_rainfall,
        fp.flood_status
    FROM future_predictions fp
    JOIN stations s ON fp.station_id = s.id
    WHERE fp.flood_status IN ('Minor Flood', 'Major Flood', 'Critical Flood')
      AND fp.generated_at >= (
          SELECT MAX(generated_at) - INTERVAL 10 MINUTE FROM future_predictions
      )
    GROUP BY fp.id, fp.station_id, s.name, fp.prediction_date, fp.prediction_day, 
             fp.predicted_water_level, fp.predicted_rainfall, fp.flood_status
    ORDER BY s.name ASC, fp.prediction_date ASC
";

$stmt = $pdo->prepare($alertQuery);
$stmt->execute();
$alerts = $stmt->fetchAll();

if (empty($alerts)) {
    echo json_encode([
        'success' => false, 
        'message' => 'No active flood alerts found in the latest prediction run.', 
        'sent'    => 0,
        'failed'  => 0
    ]);
    exit;
}

$stationsAtRisk = array_unique(array_column($alerts, 'station_name'));

// Standard Kelani River Basin thresholds mapping
$thresholdsMap = [
    'Nagalagam Street' => ['minor' => 4.00, 'major' => 5.00, 'critical' => 7.00],
    'Hanwella'         => ['minor' => 7.00, 'major' => 8.00, 'critical' => 10.00],
    'Glencourse'       => ['minor' => 15.00, 'major' => 16.50, 'critical' => 19.00],
    'Kithulgala'       => ['minor' => 3.00, 'major' => 4.00, 'critical' => 6.00],
    'Holombuwa'        => ['minor' => 3.00, 'major' => 3.50, 'critical' => 5.00],
    'Deraniyagala'     => ['minor' => 4.80, 'major' => 5.80, 'critical' => 7.00],
    'Norwood'          => ['minor' => 1.50, 'major' => 3.00, 'critical' => 4.50]
];

// 2. Fetch subscribers pool
$userQuery = "
    SELECT DISTINCT 
        full_name,
        email
    FROM user_subscribers
    WHERE email IS NOT NULL 
      AND TRIM(email) != ''
";

$uStmt = $pdo->prepare($userQuery);
$uStmt->execute();
$subscribers = $uStmt->fetchAll();

if (empty($subscribers)) {
    echo json_encode([
        'success'           => false,
        'alerts_found'      => count($alerts),
        'subscribers_found' => 0,
        'message'           => 'Active alerts found, but no email subscribers exist in database.'
    ]);
    exit;
}

// 3. Construct Telemetry Rows for Stations in Risk
$alertRowsHtml = '';
foreach ($alerts as $alert) {
    $statusColor = ($alert['flood_status'] === 'Critical Flood') ? '#dc2626' : (($alert['flood_status'] === 'Major Flood') ? '#ea580c' : '#d97706');
    
    $sName    = $alert['station_name'];
    $minorLvl = isset($thresholdsMap[$sName]) ? $thresholdsMap[$sName]['minor'] . 'm' : 'N/A';
    $majorLvl = isset($thresholdsMap[$sName]) ? $thresholdsMap[$sName]['major'] . 'm' : 'N/A';
    $critLvl  = isset($thresholdsMap[$sName]) ? $thresholdsMap[$sName]['critical'] . 'm' : 'N/A';

    $alertRowsHtml .= "
        <tr style='border-bottom: 1px solid #e2e8f0;'>
            <td style='padding: 12px; font-weight: 700; color: #0f172a; vertical-align: top;'>
                " . htmlspecialchars($sName) . "
                <div style='font-size: 11px; color: #64748b; margin-top: 4px;'>Forecast Date: " . htmlspecialchars($alert['prediction_date']) . " (Day {$alert['prediction_day']})</div>
            </td>
            <td style='padding: 12px; vertical-align: top;'>
                <span style='color: {$statusColor}; font-weight: 700; background-color: #fef2f2; padding: 3px 8px; border-radius: 4px; font-size: 12px;'>
                    " . htmlspecialchars(strtoupper($alert['flood_status'])) . "
                </span>
            </td>
            <td style='padding: 12px; vertical-align: top; color: #1e293b;'>
                <strong>" . htmlspecialchars($alert['predicted_water_level']) . " m</strong>
                <div style='font-size: 11px; color: #64748b; margin-top: 2px;'>Rainfall: " . htmlspecialchars($alert['predicted_rainfall']) . " mm</div>
            </td>
            <td style='padding: 12px; vertical-align: top; font-size: 12px; color: #334155;'>
                <div>Minor: <strong>{$minorLvl}</strong></div>
                <div>Major: <strong>{$majorLvl}</strong></div>
                <div>Critical: <strong>{$critLvl}</strong></div>
            </td>
        </tr>
    ";
}

// 4. Initialize PHPMailer Engine
$mail = new PHPMailer(true);

try {
    $mail->isSMTP();
    $mail->Host       = 'smtp.gmail.com';
    $mail->SMTPAuth   = true;
    $mail->Username   = '';
    $mail->Password   = '';
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Port       = 587;

    $mail->SMTPOptions = array(
        'ssl' => array(
            'verify_peer'       => false,
            'verify_peer_name'  => false,
            'allow_self_signed' => true
        )
    );

    $mail->setFrom('colombomc09@gmail.com', 'FloodMind Kelani Early Warning');
    $mail->addReplyTo('colombomc09@gmail.com', 'No Reply');

    $sentCount   = 0;
    $failedCount = 0;
    $lastError   = '';

    $subject = "URGENT FLOOD ALERT: Kelani River Basin Water Level Notice";

    // 5. Send ONE professional alert email per subscriber
    foreach ($subscribers as $sub) {
        $emailBody = '
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>' . htmlspecialchars($subject) . '</title>
        </head>
        <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; padding: 20px 10px;">
                <tr>
                    <td align="center">
                        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 680px; background-color: #ffffff; border-radius: 12px; border: 1px solid #cbd5e1; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                            
                            <!-- Professional Header Header -->
                            <tr>
                                <td align="left" style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 24px 32px; border-bottom: 4px solid #dc2626;">
                                    <h1 style="color: #ffffff; font-size: 22px; font-weight: 700; margin: 0; padding: 0;">FloodMind Kelani</h1>
                                    <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0;">Early Warning System & River Basin Intelligence</p>
                                </td>
                            </tr>

                            <!-- Content Body -->
                            <tr>
                                <td style="padding: 28px 32px; color: #334155; font-size: 14px; line-height: 1.6;">
                                    <p style="margin-top: 0;">Dear <strong>' . htmlspecialchars($sub['full_name']) . '</strong>,</p>
                                    
                                    <p>Our predictive system has detected elevated water levels across key monitoring stations along the <strong>Kelani River Basin</strong>. <strong>All residents within the Kelani River Basin are strongly advised to exercise caution and monitor water levels closely.</strong></p>

                                    <!-- Table Header Title -->
                                    <h3 style="color: #0f172a; font-size: 16px; margin: 24px 0 12px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">Kelani Basin Stations at Risk</h3>

                                    <!-- Data Table -->
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; font-size: 13px;">
                                        <thead>
                                            <tr style="background-color: #f1f5f9; text-align: left; border-bottom: 2px solid #cbd5e1; color: #334155;">
                                                <th style="padding: 10px;">Station</th>
                                                <th style="padding: 10px;">Status</th>
                                                <th style="padding: 10px;">Predicted Level</th>
                                                <th style="padding: 10px;">Threshold Limits</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ' . $alertRowsHtml . '
                                        </tbody>
                                    </table>

                                    <!-- Vigilance Guidance -->
                                    <div style="background-color: #fffbebfb; border-left: 4px solid #f59e0b; padding: 14px; border-radius: 4px; margin-bottom: 24px;">
                                        <p style="margin: 0; font-weight: 600; color: #92400e; font-size: 13px;">
                                            ⚠️ Notice for All Kelani River Basin Residents:
                                        </p>
                                        <p style="margin: 6px 0 0 0; color: #78350f; font-size: 13px;">
                                            River conditions can change rapidly following heavy upstream rainfall. Please remain alert, monitor continuous updates from <strong>FloodMind Kelani</strong>, and prepare your household for precautionary measures if water levels continue rising.
                                        </p>
                                    </div>

                                    <!-- Actionable Instructions -->
                                    <h3 style="color: #0f172a; font-size: 16px; margin: 24px 0 12px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">Safety Guidelines</h3>
                                    <ul style="margin: 0; padding-left: 20px; color: #334155; line-height: 1.7;">
                                        <li><strong>Elevate Valuables:</strong> Move essential electronics, important personal documents, and household valuables to upper floors.</li>
                                        <li><strong>Prepare Emergency Kit:</strong> Keep clean drinking water, non-perishable food, flashlights, batteries, and essential medicines ready.</li>
                                        <li><strong>Avoid High-Risk Areas:</strong> Stay clear of riverbanks, low-lying ground, and flooded roads.</li>
                                        <li><strong>Follow Authorities:</strong> Heed official instructions from local disaster management officials promptly.</li>
                                    </ul>

                                    <!-- Emergency Contacts Section -->
                                    <h3 style="color: #0f172a; font-size: 16px; margin: 24px 0 12px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">Emergency Hotlines (Sri Lanka)</h3>
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 13px; margin-bottom: 20px;">
                                        <tr>
                                            <td style="padding: 6px 12px; font-weight: 700; color: #1e293b;">Disaster Management Centre (DMC Hotline):</td>
                                            <td style="padding: 6px 12px; color: #dc2626; font-weight: 700;">117</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 6px 12px; font-weight: 700; color: #1e293b;">Police Emergency Hotline:</td>
                                            <td style="padding: 6px 12px; color: #1e293b; font-weight: 700;">118 / 119</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 6px 12px; font-weight: 700; color: #1e293b;">Suwa Seriya Emergency Ambulance:</td>
                                            <td style="padding: 6px 12px; color: #1e293b; font-weight: 700;">1990</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 6px 12px; font-weight: 700; color: #1e293b;">Sri Lanka Navy Rescue Operations:</td>
                                            <td style="padding: 6px 12px; color: #1e293b; font-weight: 700;">011 244 5368</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 6px 12px; font-weight: 700; color: #1e293b;">Irrigation Department (Hydrology Unit):</td>
                                            <td style="padding: 6px 12px; color: #1e293b; font-weight: 700;">011 258 1162</td>
                                        </tr>
                                    </table>

                                    <p style="font-size: 13px; color: #475569; text-align: center; margin-top: 24px; font-weight: 600;">
                                        Stay Informed. Stay Prepared. Stay Safe.<br>
                                        <span style="font-size: 11px; font-weight: 400; color: #94a3b8;">Automated updates powered by FloodMind Kelani Intelligence</span>
                                    </p>
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        </body>
        </html>';

        try {
            $mail->clearAddresses();
            $mail->addAddress(trim($sub['email']), $sub['full_name']);

            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body    = $emailBody;

            $mail->send();
            $sentCount++;
        } catch (Exception $e) {
            $failedCount++;
            $lastError = $mail->ErrorInfo;
        }
    }

    echo json_encode([
        'success'           => $sentCount > 0,
        'alerts_found'      => count($alerts),
        'stations_at_risk'  => count($stationsAtRisk),
        'subscribers_found' => count($subscribers),
        'sent'              => $sentCount,
        'failed'            => $failedCount,
        'last_error'        => $lastError
    ]);

} catch (Exception $e) {
    echo json_encode(['success' => false, 'message' => "SMTP Configuration Error: {$mail->ErrorInfo}"]);
}
