<?php
// GET: all administrative zones (district / local authority / GN zone).
require __DIR__ . '/bootstrap.php';
$stmt = $pdo->query("SELECT district, local_authority, gn_zone FROM administrative_zones ORDER BY district, local_authority, gn_zone");
json_out($stmt->fetchAll());
