<?php
// send_broadcast.php
header('Content-Type: application/json');

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

// Manual imports as configured in your setup
require '../PHPMailer/src/Exception.php';
require '../PHPMailer/src/PHPMailer.php';
require '../PHPMailer/src/SMTP.php';

$input = json_decode(file_get_contents('php://input'), true);

$recipients = $input['recipients'] ?? [];
$subject    = $input['subject'] ?? '';
$rawBody    = $input['body'] ?? '';

if (empty($recipients) || empty($subject) || empty($rawBody)) {
    echo json_encode(['success' => false, 'message' => 'Missing required fields.']);
    exit;
}

// Convert plain text newlines to HTML breaks if raw text is provided
$formattedContent = str_contains($rawBody, '<') ? $rawBody : nl2br(htmlspecialchars($rawBody));

// Modern, High-Deliverability Responsive Email Template
$styledEmailTemplate = '
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>' . htmlspecialchars($subject) . '</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
    
    <!-- Hidden Preheader for Inbox Preview (Reduces Spam Flagging) -->
    <div style="display: none; max-height: 0px; overflow: hidden; opacity: 0; font-size: 1px; color: #f8fafc; line-height: 1px;">
        Official Hydromet Telemetry & Flood Advisory Notice — FloodMind Kelani Emergency Broadcast System.
    </div>

    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; padding: 30px 10px;">
        <tr>
            <td align="center">
                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                    
                    <!-- Top Brand Banner -->
                    <tr>
                        <td align="left" style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 28px 32px; border-bottom: 3px solid #0284c7;">
                            <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                <tr>
                                    <td>
                                        <span style="background-color: rgba(56, 189, 248, 0.15); color: #38bdf8; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; padding: 4px 10px; border-radius: 20px; display: inline-block; margin-bottom: 10px;">
                                            Official Emergency Alert
                                        </span>
                                        <h1 style="color: #ffffff; font-size: 22px; font-weight: 700; margin: 0; padding: 0; letter-spacing: -0.3px;">
                                            FloodMind Kelani
                                        </h1>
                                        <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0;">
                                            Early Warning & Telemetry Monitoring Center
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Email Main Body Content -->
                    <tr>
                        <td style="padding: 32px; color: #334155; font-size: 15px; line-height: 1.65;">
                            ' . $formattedContent . '
                        </td>
                    </tr>

                    <!-- System Safety Advisory Notice -->
                    <tr>
                        <td style="padding: 0 32px 28px 32px;">
                            <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f0f9ff; border-left: 4px solid #0284c7; border-radius: 4px; padding: 16px;">
                                <tr>
                                    <td style="color: #0369a1; font-size: 13px; font-weight: 600; line-height: 1.5;">
                                        ⚠️ <strong>Public Advisory:</strong> Please keep emergency kits ready and monitor local water levels continuously at your nearest river gauging station.
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer Section (Anti-Spam Compliance) -->
                    <tr>
                        <td align="center" style="background-color: #f8fafc; padding: 24px 32px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 12px; line-height: 1.6;">
                            <p style="margin: 0 0 4px 0; font-weight: 600; color: #475569;">
                                FloodMind Kelani Automated Broadcast System
                            </p>
                            <p style="margin: 0 0 8px 0; color: #64748b;">
                                You are receiving this automated alert because your email is registered in the Kelani River Basin subscriber directory.
                            </p>
                            <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                                &copy; ' . date('Y') . ' FloodMind Systems • No Reply Required
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
';

$mail = new PHPMailer(true);

try {
    // SMTP Server Settings
    $mail->isSMTP();
    $mail->Host       = 'smtp.gmail.com';
    $mail->SMTPAuth   = true;
    $mail->Username   = ''; 
    $mail->Password   = '';
    $mail->SMTPSecure = 'tls';
    $mail->Port       = 587;

    // Fix for Localhost (XAMPP/WAMP) SSL verification errors
    $mail->SMTPOptions = array(
        'ssl' => array(
            'verify_peer'       => false,
            'verify_peer_name'  => false,
            'allow_self_signed' => true
        )
    );

    // Sender Details (Matched to Username for Gmail Security Compliance)
    $mail->setFrom('colombomc09@gmail.com', 'FloodMind Kelani Alert System');
    $mail->addReplyTo('colombomc09@gmail.com', 'No Reply');

    $sentCount = 0;
    $failedCount = 0;
    $lastError = '';

    // Dispatch loop across selected target recipients
    foreach ($recipients as $recipient) {
        try {
            $mail->clearAddresses();
            $mail->addAddress($recipient['email'], $recipient['name']);
            
            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body    = $styledEmailTemplate;

            $mail->send();
            $sentCount++;
        } catch (Exception $e) {
            $failedCount++;
            $lastError = $mail->ErrorInfo;
        }
    }

    echo json_encode([
        'success'    => $sentCount > 0, 
        'sent'       => $sentCount, 
        'failed'     => $failedCount,
        'last_error' => $lastError
    ]);

} catch (Exception $e) {
    echo json_encode(['success' => false, 'message' => "SMTP Error: {$mail->ErrorInfo}"]);
}
