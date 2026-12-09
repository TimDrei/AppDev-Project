<?php
session_start();
require_once 'db_connect.php';

header('Content-Type: application/json');
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

function respond($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (
    ($_SESSION['role'] ?? '') !== 'shop' ||
    empty($_SESSION['shopID'])
) {
    respond(["error" => "Unauthorized."], 403);
}

$shopID = (int) $_SESSION['shopID'];
$method = $_SERVER['REQUEST_METHOD'];
$dailyPenalty = filter_var(getenv('SNAPVAULT_LATE_FEE_PHP'), FILTER_VALIDATE_INT, [
    'options' => ['default' => 100, 'min_range' => 0, 'max_range' => 1000000]
]);

if ($method === 'GET') {
    $stmt = $conn->prepare("
        SELECT r.RentalID, r.CustomerID,
            CONCAT_WS(' ', c.FirstName,
                NULLIF(c.MiddleName,''), c.LastName) AS Customer,
            GROUP_CONCAT(i.ItemName SEPARATOR ', ') AS Item,
            JSON_ARRAYAGG(JSON_OBJECT(
                'ItemName', i.ItemName,
                'SerialNumber', i.SerialNumber
            )) AS ItemDetails,
            r.DateOut, r.ExpectedBack,
            r.ActualReturn, r.Status,
            COALESCE(CEIL(GREATEST(0, TIMESTAMPDIFF(SECOND, r.ExpectedBack,
                COALESCE(r.ActualReturn, NOW()))) / 86400), 0) AS LateDays,
            (SELECT MAX(d.AmountHeld) FROM Deposits d
             WHERE d.RentalID = r.RentalID AND d.RefundStatus = 'Held') AS HeldDeposit
        FROM Rentals r
        JOIN Customers c ON r.CustomerID = c.CustomerID
        JOIN Rental_Items ri ON ri.RentalID = r.RentalID
        JOIN Inventory i ON i.InventoryID = ri.InventoryID
        WHERE i.ShopID = ?
        GROUP BY r.RentalID, r.CustomerID,
            c.FirstName, c.MiddleName, c.LastName,
            r.DateOut, r.ExpectedBack,
            r.ActualReturn, r.Status
        ORDER BY r.RentalID DESC
    ");

    $stmt->bind_param("i", $shopID);
    $stmt->execute();

    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    foreach ($rows as &$row) {
        $row['ItemDetails'] = json_decode(
            $row['ItemDetails'], true
        );
        $row['LateFeeDailyRate'] = $dailyPenalty;
    }

    unset($row);
    respond($rows);
}

if ($method !== 'POST') {
    respond(["error" => "Invalid method."], 405);
}

$data = json_decode(file_get_contents("php://input"), true);
$action = $data['action'] ?? '';

if ($action === 'create') {
    respond([
        "success" => false,
        "error" => "Please use the payment checkout process."
    ], 400);
}

if ($action === 'return') {

    $rentalID = (int) ($data['RentalID'] ?? 0);
    $refundStatus = $data['RefundStatus'] ?? '';

    if (
        $rentalID <= 0 ||
        !in_array($refundStatus, [
            'Full Refund',
            'Partial Refund',
            'Forfeited'
        ], true)
    ) {
        respond(["error" => "Invalid return details."], 400);
    }

    $conn->begin_transaction();

    try {
        $stmt = $conn->prepare("
            SELECT Status, ActualReturn, ExpectedBack
            FROM Rentals
            WHERE RentalID = ?
            FOR UPDATE
        ");

        $stmt->bind_param("i", $rentalID);
        $stmt->execute();
        $rental = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (
            !$rental ||
            $rental['Status'] !== 'Active' ||
            $rental['ActualReturn']
        ) {
            throw new RuntimeException(
                "Only active rentals can be returned."
            );
        }

        $stmt = $conn->prepare("
            SELECT i.InventoryID, i.ShopID, i.Status
            FROM Rental_Items ri
            JOIN Inventory i
                ON i.InventoryID = ri.InventoryID
            WHERE ri.RentalID = ?
            FOR UPDATE
        ");

        $stmt->bind_param("i", $rentalID);
        $stmt->execute();

        $items = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
        $stmt->close();

        if (!$items) {
            throw new RuntimeException("Rental not found.");
        }

        foreach ($items as $item) {
            if (
                (int)$item['ShopID'] !== $shopID ||
                $item['Status'] !== 'Rented'
            ) {
                throw new RuntimeException(
                    "Invalid rental or equipment status."
                );
            }
        }

        $stmt = $conn->prepare("
            SELECT PaymentStatus
            FROM Payments
            WHERE RentalID = ?
            FOR UPDATE
        ");

        $stmt->bind_param("i", $rentalID);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if ($payment && $payment['PaymentStatus'] !== 'Verified') {
            throw new RuntimeException(
                "Payment must be verified first."
            );
        }

        // Use the same database timestamp to price the fee and record the return.
        $stmt = $conn->prepare("
            SELECT NOW() AS ReturnedAt,
                   COALESCE(CEIL(GREATEST(0, TIMESTAMPDIFF(SECOND, ?, NOW())) / 86400), 0) AS LateDays
        ");
        $stmt->bind_param("s", $rental['ExpectedBack']);
        $stmt->execute();
        $return = $stmt->get_result()->fetch_assoc();
        $stmt->close();
        $lateDays = (int) $return['LateDays'];

        foreach ($items as $item) {
            $inventoryID = (int)$item['InventoryID'];

            $stmt = $conn->prepare("
                UPDATE Inventory
                SET Status = 'Available'
                WHERE InventoryID = ?
                AND ShopID = ?
                AND Status = 'Rented'
            ");

            $stmt->bind_param("ii", $inventoryID, $shopID);
            $stmt->execute();
            $stmt->close();
        }

        $stmt = $conn->prepare("
            SELECT DepositID, AmountHeld FROM Deposits
            WHERE RentalID = ? AND RefundStatus = 'Held'
            FOR UPDATE
        ");
        $stmt->bind_param("i", $rentalID);
        $stmt->execute();
        $heldDeposits = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
        $stmt->close();

        if (count($heldDeposits) > 1 || ($payment && !$heldDeposits)) {
            throw new RuntimeException("Expected one held deposit.");
        }

        $lateFee = 0;
        $remainingDeposit = 0;
        if ($heldDeposits) {
            $deposit = $heldDeposits[0];
            $heldCents = max(0, (int) round((float) $deposit['AmountHeld'] * 100));
            $feeCents = min($heldCents, $lateDays * $dailyPenalty * 100);
            $lateFee = $feeCents / 100;
            $remainingDeposit = ($heldCents - $feeCents) / 100;

            if ($feeCents > 0 && $feeCents === $heldCents) {
                $refundStatus = 'Forfeited';
            } elseif ($feeCents > 0 && $refundStatus === 'Full Refund') {
                $refundStatus = 'Partial Refund';
            }

            $stmt = $conn->prepare("
                UPDATE Deposits
                SET RefundStatus = ?, LateDays = ?, LateFeeDailyRate = ?, LateFeeAmount = ?
                WHERE DepositID = ?
            ");
            $stmt->bind_param("siddi", $refundStatus, $lateDays, $dailyPenalty, $lateFee, $deposit['DepositID']);
            $stmt->execute();
            $stmt->close();
        }

        $stmt = $conn->prepare("
            UPDATE Rentals
            SET ActualReturn = ?,
                Status = 'Completed'
            WHERE RentalID = ?
        ");

        $stmt->bind_param("si", $return['ReturnedAt'], $rentalID);
        $stmt->execute();
        $stmt->close();

        $conn->commit();

        respond([
            "success" => true,
            "message" => "Rental returned successfully.",
            "LateDays" => $lateDays,
            "LateFeeAmount" => $lateFee,
            "RemainingDeposit" => $remainingDeposit,
            "RefundStatus" => $heldDeposits ? $refundStatus : null
        ]);

    } catch (Throwable $e) {
        $conn->rollback();
        error_log($e->getMessage());

        respond([
            "success" => false,
            "error" => "Unable to return this rental. Check its status."
        ], 400);
    }
}

respond(["error" => "Invalid action."], 400);
