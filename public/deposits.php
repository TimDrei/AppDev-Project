<?php
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store');

if (($_SESSION['role'] ?? '') !== 'shop' || empty($_SESSION['shopID'])) {
    http_response_code(403);
    echo json_encode(["error" => "Unauthorized."]);
    exit;
}

require_once 'db_connect.php';

try {
    $stmt = $conn->prepare("
        SELECT d.DepositID, d.RentalID,
               CONCAT_WS(' ', c.FirstName, NULLIF(c.MiddleName,''), c.LastName) AS Customer,
               GROUP_CONCAT(i.ItemName SEPARATOR ', ') AS Item,
               d.AmountHeld, d.RefundStatus, d.LateDays, d.LateFeeDailyRate, d.LateFeeAmount
        FROM Deposits d
        JOIN Rentals r ON r.RentalID = d.RentalID
        JOIN Customers c ON c.CustomerID = r.CustomerID
        JOIN Rental_Items ri ON ri.RentalID = r.RentalID
        JOIN Inventory i ON i.InventoryID = ri.InventoryID
        WHERE i.ShopID = ?
        GROUP BY d.DepositID, d.RentalID, c.FirstName, c.MiddleName, c.LastName,
                 d.AmountHeld, d.RefundStatus, d.LateDays, d.LateFeeDailyRate, d.LateFeeAmount
        ORDER BY d.DepositID DESC
    ");
    $shopID = (int) $_SESSION['shopID'];
    $stmt->bind_param("i", $shopID);
    $stmt->execute();
    echo json_encode($stmt->get_result()->fetch_all(MYSQLI_ASSOC));
} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(["error" => "Unable to load deposits."]);
}
