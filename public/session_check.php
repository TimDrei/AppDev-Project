<?php
session_start();
header('Cache-Control: no-store');
echo json_encode([
  "role" => $_SESSION['role'] ?? null,
  "customerID" => $_SESSION['customerID'] ?? null,
  "superAdminID" => $_SESSION['superAdminID'] ?? null,
]);
