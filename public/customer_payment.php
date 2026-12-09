
<?php
session_start();
include 'db_connect.php';

header('Content-Type: application/json');
header('Cache-Control: no-store');

function respond($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

// Only logged-in customers
if (
    ($_SESSION['role'] ?? '') !== 'customer' ||
    empty($_SESSION['customerID'])
) {
    respond(["error" => "Unauthorized"], 403);
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    respond(["error" => "Invalid request method."], 405);
}

$serial = $_GET['serial'] ?? '';

if (!is_string($serial) || trim($serial) === '') {
    respond(["error" => "Equipment is required."], 400);
}

try {
    $stmt = $conn->prepare(
        "SELECT s.ShopID, s.ShopName, s.PaymentQRPath
         FROM Shop s
         JOIN Inventory i ON i.ShopID = s.ShopID
         WHERE i.SerialNumber = ?
         AND i.Archived = 0
         AND i.Status = 'Available'
         AND s.Active = 1"
    );

    $stmt->bind_param("s", $serial);
    $stmt->execute();

    $shop = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$shop) {
        respond([
            "error" => "Equipment or shop unavailable."
        ], 404);
    }

    respond([
        "success" => true,
        "shop" => $shop
    ]);

} catch (Throwable $e) {
    respond([
        "error" => "Unable to load payment settings."
    ], 500);
}
