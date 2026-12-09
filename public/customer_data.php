
<?php
session_start();
include 'db_connect.php';

header('Content-Type: application/json');
header('Cache-Control: no-store');

if (
    ($_SESSION['role'] ?? '') !== 'customer' ||
    empty($_SESSION['customerID'])
) {
    http_response_code(403);
    echo json_encode(["error" => "Unauthorized"]);
    exit;
}

$customerID = (int)$_SESSION['customerID'];

// Customer profile
$stmt = $conn->prepare("
    SELECT CustomerID, FirstName, MiddleName, LastName,
           CONCAT_WS(' ', FirstName, NULLIF(MiddleName,''), LastName) AS FullName,
           IDType, ContactNumber, IDImagePath, VerificationStatus
    FROM Customers
    WHERE CustomerID = ?
");

$stmt->bind_param("i", $customerID);
$stmt->execute();
$customer = $stmt->get_result()->fetch_assoc();
$stmt->close();

// Customer rentals and payment details
$stmt = $conn->prepare("
    SELECT r.RentalID,
           GROUP_CONCAT(i.ItemName SEPARATOR ', ') AS Item,
           GROUP_CONCAT(i.SerialNumber SEPARATOR ', ') AS Serials,
           JSON_ARRAYAGG(
               JSON_OBJECT(
                   'ItemName', i.ItemName,
                   'SerialNumber', i.SerialNumber
               )
           ) AS ItemDetails,

           r.DateOut,
           r.ExpectedBack,
           r.ActualReturn,
           r.Status,

           d.DepositID,
           d.AmountHeld,
           d.RefundStatus,
           d.LateDays,
           d.LateFeeDailyRate,
           d.LateFeeAmount,

           p.PaymentID,
           p.RentalAmount,
           p.DepositAmount,
           p.TotalAmount,
           p.ReferenceNumber,
           p.PaymentStatus,
           p.SubmittedAt,
           p.VerifiedAt,
           p.RejectionReason

    FROM Rentals r

    JOIN Rental_Items ri
        ON ri.RentalID = r.RentalID

    JOIN Inventory i
        ON i.InventoryID = ri.InventoryID

    LEFT JOIN Deposits d
        ON d.RentalID = r.RentalID

    LEFT JOIN Payments p
        ON p.RentalID = r.RentalID

    WHERE r.CustomerID = ?

    GROUP BY
        r.RentalID,
        r.DateOut,
        r.ExpectedBack,
        r.ActualReturn,
        r.Status,
        d.DepositID,
        d.AmountHeld,
        d.RefundStatus,
        d.LateDays,
        d.LateFeeDailyRate,
        d.LateFeeAmount,
        p.PaymentID,
        p.RentalAmount,
        p.DepositAmount,
        p.TotalAmount,
        p.ReferenceNumber,
        p.PaymentStatus,
        p.SubmittedAt,
        p.VerifiedAt,
        p.RejectionReason

    ORDER BY r.DateOut DESC
");

$stmt->bind_param("i", $customerID);
$stmt->execute();
$rentals = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

foreach ($rentals as &$rental) {
    $rental['ItemDetails'] = json_decode(
        $rental['ItemDetails'], true
    );
}

unset($rental);

// Available inventory count
$result = $conn->query("
    SELECT COUNT(*) AS cnt
    FROM Inventory i
    JOIN Shop s ON i.ShopID = s.ShopID
    WHERE i.Status = 'Available'
    AND i.Archived = 0 AND s.Active = 1
");

$availableCount = $result->fetch_assoc()['cnt'];

$conn->close();

echo json_encode([
    "customer"       => $customer,
    "rentals"        => $rentals,
    "availableCount" => $availableCount,
]);
