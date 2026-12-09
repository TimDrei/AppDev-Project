<?php
session_start();
include 'db_connect.php';

header('Content-Type: application/json');

function respond($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

$role = $_SESSION['role'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// Only logged-in shops can manage their QR code
if ($role !== 'shop' || empty($_SESSION['shopID'])) {
    respond(["error" => "Unauthorized"], 403);
}

$shopID = (int) $_SESSION['shopID'];

// Check that the shop is active
$stmt = $conn->prepare(
    "SELECT ShopID, ShopName, PaymentQRPath
     FROM Shop
     WHERE ShopID = ? AND Active = 1"
);

$stmt->bind_param("i", $shopID);
$stmt->execute();
$shop = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$shop) {
    respond(["error" => "Shop unavailable."], 403);
}

// Retrieve existing QR code
if ($method === 'GET') {
    respond([
        "success" => true,
        "shop" => $shop
    ]);
}

// Delete existing QR code
if ($method === 'DELETE') {
    try {
        $stmt = $conn->prepare(
            "UPDATE Shop
             SET PaymentQRPath = NULL
             WHERE ShopID = ? AND Active = 1"
        );

        $stmt->bind_param("i", $shopID);

        if (!$stmt->execute()) {
            throw new RuntimeException("Delete failed.");
        }

        $stmt->close();

    } catch (Throwable $e) {
        respond(["error" => "Unable to delete QR code."], 500);
    }

    respond([
        "success" => true,
        "message" => "QR code removed successfully."
    ]);
}


// Upload or replace QR code
if ($method === 'POST') {

    if (!isset($_FILES['qrCode']) ||
        $_FILES['qrCode']['error'] !== UPLOAD_ERR_OK) {
        respond([
            "error" => "Please upload a QR code image."
        ], 400);
    }

    $file = $_FILES['qrCode'];

    // Maximum file size: 5 MB
    if ($file['size'] > 5 * 1024 * 1024) {
        respond(["error" => "Maximum file size is 5 MB."], 400);
    }

    // Validate actual image type
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);

    $allowed = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png'
    ];

    if (!isset($allowed[$mime]) ||
        !getimagesize($file['tmp_name'])) {
        respond(["error" => "Only JPG and PNG images are allowed."], 400);
    }

    $directory = __DIR__ . '/uploads/payment_qr/';

    if (!is_dir($directory) &&
        !mkdir($directory, 0755, true)) {
        respond(["error" => "Unable to create upload folder."], 500);
    }

    $filename = 'shop_' . $shopID . '_' .
                bin2hex(random_bytes(16)) . '.' .
                $allowed[$mime];

    $path = 'uploads/payment_qr/' . $filename;

    if (!move_uploaded_file(
        $file['tmp_name'],
        $directory . $filename
    )) {
        respond(["error" => "Upload failed."], 500);
    }

    // Save QR code path to database
    try {
        $stmt = $conn->prepare(
            "UPDATE Shop
             SET PaymentQRPath = ?
             WHERE ShopID = ? AND Active = 1"
        );

        $stmt->bind_param("si", $path, $shopID);

        if (!$stmt->execute() || $stmt->affected_rows !== 1) {
            throw new RuntimeException("Update failed.");
        }

        $stmt->close();

    } catch (Throwable $e) {
        unlink($directory . $filename);
        respond(["error" => "Unable to save QR code."], 500);
    }

    respond([
        "success" => true,
        "message" => "Payment QR code updated successfully.",
        "PaymentQRPath" => $path
    ]);
}

respond(["error" => "Invalid request method."], 405);