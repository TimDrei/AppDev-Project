<?php
session_start();
// Keep whitespace from the local connection file out of receipt image responses.
ob_start();
require_once 'db_connect.php';
ob_end_clean();

header('Content-Type: application/json');
header('Cache-Control: no-store');

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

function respond($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

$role = $_SESSION['role'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

$customerID = (int) ($_SESSION['customerID'] ?? 0);
$shopID = (int) ($_SESSION['shopID'] ?? 0);

if (
    !($role === 'customer' && $customerID > 0) &&
    !($role === 'shop' && $shopID > 0)
) {
    respond(["error" => "Unauthorized"], 403);
}

// Security token
if (empty($_SESSION['payment_csrf'])) {
    $_SESSION['payment_csrf'] = bin2hex(random_bytes(32));
}

if ($method === 'GET' && ($_GET['action'] ?? '') === 'token') {
    respond([
        "success" => true,
        "token" => $_SESSION['payment_csrf']
    ]);
}

if ($method === 'POST') {
    $token = $_POST['csrf_token'] ?? '';

    if (!is_string($token) ||
        !hash_equals($_SESSION['payment_csrf'], $token)) {
        respond(["error" => "Invalid security token."], 403);
    }
}

// Customer payment submission
if ($method === 'POST' && ($_POST['action'] ?? '') === 'submit') {

    if ($role !== 'customer') {
        respond(["error" => "Unauthorized."], 403);
    }

    $reference = $_POST['reference'] ?? '';
    $duration = $_POST['days'] ?? '';
    $serialInput = $_POST['serials'] ?? '';

    if (!is_string($reference) ||
        !is_string($duration) ||
        !is_string($serialInput)) {
        respond(["error" => "Invalid payment data."], 400);
    }

    $reference = trim($reference);
    $days = filter_var($duration, FILTER_VALIDATE_INT);
    $serials = json_decode($serialInput, true);

    if ($reference === '' || strlen($reference) > 100) {
        respond(["error" => "Invalid payment reference number."], 400);
    }

    if (!in_array($days, [1, 3, 5, 7, 14, 30], true)) {
        respond(["error" => "Invalid rental duration."], 400);
    }

    if (!is_array($serials) ||
        !array_is_list($serials) ||
        count($serials) === 0) {
        respond(["error" => "No equipment selected."], 400);
    }

    foreach ($serials as $serial) {
        if (!is_string($serial) ||
            trim($serial) === '' ||
            strlen($serial) > 100) {
            respond(["error" => "Invalid equipment serial number."], 400);
        }
    }

    $serials = array_map('trim', $serials);

    if (count($serials) !== count(array_unique($serials))) {
        respond(["error" => "Duplicate equipment selected."], 400);
    }

    // Validate proof of payment
    if (!isset($_FILES['proof']) ||
        $_FILES['proof']['error'] !== UPLOAD_ERR_OK) {
        respond(["error" => "Please upload proof of payment."], 400);
    }

    $file = $_FILES['proof'];

    if ($file['size'] > 5 * 1024 * 1024) {
        respond(["error" => "Maximum file size is 5 MB."], 400);
    }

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

    $totalRate = 0;
    $selectedShop = null;
    $equipment = [];
    $categoryCounts = [];
    $selectedIDs = [];
    $proofPath = null;
    $transactionStarted = false;

    try {

        $conn->begin_transaction();
        $transactionStarted = true;

        sort($serials, SORT_STRING);

        // Retrieve and lock equipment records
        $stmt = $conn->prepare("
            SELECT i.InventoryID,
                   i.ShopID,
                   i.CategoryID,
                   i.ItemName,
                   i.RentalRate,
                   i.Status,
                   i.Archived,
                   s.PaymentQRPath,
                   s.Active
            FROM Inventory i
            JOIN Shop s ON i.ShopID = s.ShopID
            WHERE i.SerialNumber = ?
            FOR UPDATE
        ");

        foreach ($serials as $serial) {

            $stmt->bind_param("s", $serial);
            $stmt->execute();

            $item = $stmt->get_result()->fetch_assoc();

            if (!$item ||
                $item['Status'] !== 'Available' ||
                (int)$item['Archived'] !== 0 ||
                (int)$item['Active'] !== 1) {

                $conn->rollback();

                respond([
                    "error" => "Equipment unavailable."
                ], 400);
            }

            if (empty($item['PaymentQRPath'])) {

                $conn->rollback();

                respond([
                    "error" => "Shop has no payment QR code."
                ], 400);
            }

            $itemShop = (int)$item['ShopID'];
            $inventoryID = (int)$item['InventoryID'];

            if (isset($selectedIDs[$inventoryID])) {
                $conn->rollback();
                respond([
                    "error" => "Duplicate equipment selected."
                ], 400);
            }

            $selectedIDs[$inventoryID] = true;

            if ($selectedShop === null) {
                $selectedShop = $itemShop;
            }

            if ($selectedShop !== $itemShop) {

                $conn->rollback();

                respond([
                    "error" => "Select equipment from only one shop."
                ], 400);
            }

            $category = $item['CategoryID'];

            $categoryCounts[$category] =
                ($categoryCounts[$category] ?? 0) + 1;

            if ($categoryCounts[$category] > 3) {

                $conn->rollback();

                respond([
                    "error" => "Maximum of 3 items per category."
                ], 400);
            }

            if ((float)$item['RentalRate'] < 0) {
                $conn->rollback();
                respond([
                    "error" => "Invalid equipment rental rate."
                ], 400);
            }

            $totalRate += (float)$item['RentalRate'];
            $equipment[] = $item;
        }

        $stmt->close();

        // Calculate rental fee and deposit
        $rentalAmount = round($totalRate * $days, 2);

        $depositAmount = round(
            min(
                max($rentalAmount * 0.5, $totalRate),
                $totalRate * 10
            ), 2
        );

        $totalAmount = round(
            $rentalAmount + $depositAmount, 2
        );

        // Check duplicate payment reference
        $stmt = $conn->prepare("
            SELECT PaymentID
            FROM Payments
            WHERE ShopID = ?
            AND ReferenceNumber = ?
        ");

        $stmt->bind_param("is", $selectedShop, $reference);
        $stmt->execute();

        $duplicate = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if ($duplicate) {
            $conn->rollback();

            respond([
                "error" => "Payment reference already used."
            ], 400);
        }

        // Private receipt storage
        $directory = dirname(__DIR__, 3)
            . '/snapvault_private/payment_proofs/';

        if (!is_dir($directory) ||
            !is_writable($directory)) {
            throw new RuntimeException(
                "Receipt folder unavailable."
            );
        }

        $filename = bin2hex(random_bytes(16))
            . '.' . $allowed[$mime];

        $proofPath = $directory . $filename;

        if (!move_uploaded_file(
            $file['tmp_name'],
            $proofPath
        )) {
            throw new RuntimeException(
                "Receipt upload failed."
            );
        }

        // Create pending rental
        $stmt = $conn->prepare("
            INSERT INTO Rentals
            (
                CustomerID,
                DateOut,
                ExpectedBack,
                Status
            )
            VALUES (
                ?,
                NOW(),
                DATE_ADD(NOW(), INTERVAL ? DAY),
                'Pending Payment'
            )
        ");

        $stmt->bind_param("ii", $customerID, $days);
        $stmt->execute();

        $rentalID = $conn->insert_id;
        $stmt->close();

        // Save rental items
        foreach ($equipment as $item) {

            $inventoryID = (int)$item['InventoryID'];
            $rate = (float)$item['RentalRate'];

            $stmt = $conn->prepare("
                INSERT INTO Rental_Items
                (
                    RentalID,
                    InventoryID,
                    AgreedRate
                )
                VALUES (?, ?, ?)
            ");

            $stmt->bind_param(
                "iid",
                $rentalID,
                $inventoryID,
                $rate
            );

            $stmt->execute();
            $stmt->close();

            // Reserve equipment
            $stmt = $conn->prepare("
                UPDATE Inventory
                SET Status = 'Reserved'
                WHERE InventoryID = ?
                AND Status = 'Available'
            ");

            $stmt->bind_param("i", $inventoryID);
            $stmt->execute();

            if ($stmt->affected_rows !== 1) {
                throw new RuntimeException(
                    "Equipment unavailable."
                );
            }

            $stmt->close();
        }

        // Create pending deposit
        $stmt = $conn->prepare("
            INSERT INTO Deposits
            (
                RentalID,
                AmountHeld,
                RefundStatus
            )
            VALUES (?, ?, 'Pending')
        ");

        $stmt->bind_param(
            "id",
            $rentalID,
            $depositAmount
        );

        $stmt->execute();
        $stmt->close();

        // Create pending payment
        $stmt = $conn->prepare("
            INSERT INTO Payments
            (
                RentalID,
                ShopID,
                RentalAmount,
                DepositAmount,
                ReferenceNumber,
                ProofOfPayment,
                PaymentStatus
            )
            VALUES (?, ?, ?, ?, ?, ?, 'Pending')
        ");

        $stmt->bind_param(
            "iiddss",
            $rentalID,
            $selectedShop,
            $rentalAmount,
            $depositAmount,
            $reference,
            $filename
        );

        $stmt->execute();

        $paymentID = $conn->insert_id;
        $stmt->close();

        // Save all database changes
        $conn->commit();
        $transactionStarted = false;

        respond([
            "success" => true,
            "message" => "Payment submitted for verification.",
            "PaymentID" => $paymentID,
            "RentalID" => $rentalID,
            "RentalAmount" => $rentalAmount,
            "DepositAmount" => $depositAmount,
            "TotalAmount" => $totalAmount,
            "PaymentStatus" => "Pending"
        ]);

    } catch (Throwable $e) {

        if ($transactionStarted) {
            $conn->rollback();
        }

        if ($proofPath && is_file($proofPath)) {
            unlink($proofPath);
        }

        error_log($e->getMessage());

        respond([
            "error" => "Unable to submit payment."
        ], 500);
    }
}

if ($method === 'GET' && ($_GET['action'] ?? '') === 'list') {

    if ($role !== 'shop') {
        respond(["error" => "Unauthorized."], 403);
    }

    try {
        $stmt = $conn->prepare("
            SELECT p.PaymentID,p.RentalID,p.ShopID,p.RentalAmount,p.DepositAmount,p.TotalAmount,p.ReferenceNumber,p.PaymentStatus,p.SubmittedAt,p.VerifiedAt,p.RejectionReason,
                CONCAT_WS(' ', c.FirstName, c.LastName) AS Customer
            FROM Payments p
            JOIN Rentals r ON p.RentalID = r.RentalID
            JOIN Customers c ON r.CustomerID = c.CustomerID
            WHERE p.ShopID = ?
            ORDER BY p.PaymentID DESC
        ");

        $stmt->bind_param("i", $shopID);
        $stmt->execute();

        respond([
            "success" => true,
            "payments" => $stmt->get_result()->fetch_all(MYSQLI_ASSOC)
        ]);

    } catch (Throwable $e) {
        error_log($e->getMessage());
        respond(["error" => "Unable to load payments."], 500);
    }
}


// View payment receipt
if ($method === 'GET' && ($_GET['action'] ?? '') === 'proof') {
    if ($role !== 'shop') {
        respond(["error"=>"Unauthorized."],403);
    }

    $id = (int)($_GET['id'] ?? 0);

    $stmt = $conn->prepare("
        SELECT ProofOfPayment
        FROM Payments
        WHERE PaymentID=? AND ShopID=?
    ");

    $stmt->bind_param("ii",$id,$shopID);
    $stmt->execute();
    $payment = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$payment) {
        respond(["error"=>"Receipt not found."],404);
    }

    $filename = basename($payment['ProofOfPayment']);
    $path = dirname(__DIR__,3)
        . '/snapvault_private/payment_proofs/'
        . $filename;

    if (!is_file($path)) {
        respond(["error"=>"Receipt not found."],404);
    }

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);

    if (!in_array($mime,['image/jpeg','image/png'],true)) {
        respond(["error"=>"Invalid receipt."],400);
    }

    header('Content-Type: '.$mime);
    header('X-Content-Type-Options: nosniff');
    header('Content-Length: '.filesize($path));
    readfile($path);
    exit;
}

// Approve or reject payment
if (
    $method === 'POST' &&
    in_array($_POST['action'] ?? '', ['verify','reject'], true)
) {
    if ($role !== 'shop') {
        respond(["error"=>"Unauthorized."],403);
    }

    $action = $_POST['action'];
    $id = (int)($_POST['payment_id'] ?? 0);
    $reason = $_POST['reason'] ?? '';
    $reason = is_string($reason) ? trim($reason) : '';

    if ($id <= 0) {
        respond(["error"=>"Invalid payment."],400);
    }

    if ($action === 'reject' &&
        ($reason === '' || strlen($reason)>255)) {
        respond(["error"=>"Enter a valid rejection reason."],400);
    }

    try {
        $conn->begin_transaction();

        $stmt = $conn->prepare("
            SELECT p.RentalID,p.PaymentStatus,r.Status,
            TIMESTAMPDIFF(DAY,r.DateOut,r.ExpectedBack) AS Days
            FROM Payments p
            JOIN Rentals r ON p.RentalID=r.RentalID
            JOIN Shop s ON p.ShopID=s.ShopID
            WHERE p.PaymentID=? AND p.ShopID=?
            AND s.Active=1
            FOR UPDATE
        ");

        $stmt->bind_param("ii",$id,$shopID);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$payment ||
            $payment['PaymentStatus'] !== 'Pending' ||
            $payment['Status'] !== 'Pending Payment') {
            throw new RuntimeException("Payment is not pending.");
        }

        $rentalID = (int)$payment['RentalID'];
        $days = (int)$payment['Days'];

        $stmt = $conn->prepare("
            SELECT i.InventoryID,i.ShopID,i.Status,i.Archived
            FROM Rental_Items ri
            JOIN Inventory i ON ri.InventoryID=i.InventoryID
            WHERE ri.RentalID=?
            FOR UPDATE
        ");

        $stmt->bind_param("i",$rentalID);
        $stmt->execute();
        $items = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
        $stmt->close();

        if (!$items) {
            throw new RuntimeException("No rental items.");
        }

        $approved = $action === 'verify';
        $inventoryStatus = $approved ? 'Rented' : 'Available';
        $depositStatus = $approved ? 'Held' : 'Not Collected';

        foreach ($items as $item) {
            if ((int)$item['ShopID'] !== $shopID ||
                $item['Status'] !== 'Reserved' ||
                (int)$item['Archived'] !== 0) {
                throw new RuntimeException("Equipment status changed.");
            }

            $inventoryID = (int)$item['InventoryID'];

            $stmt = $conn->prepare("
                UPDATE Inventory SET Status=?
                WHERE InventoryID=? AND ShopID=?
                AND Status='Reserved'
            ");

            $stmt->bind_param(
                "sii",$inventoryStatus,$inventoryID,$shopID
            );

            $stmt->execute();

            if ($stmt->affected_rows !== 1) {
                throw new RuntimeException("Inventory update failed.");
            }

            $stmt->close();
        }

        if ($approved) {
            if (!in_array($days,[1,3,5,7,14,30],true)) {
                throw new RuntimeException("Invalid duration.");
            }

            $stmt = $conn->prepare("
                UPDATE Rentals
                SET DateOut=NOW(),
                    ExpectedBack=DATE_ADD(NOW(),INTERVAL ? DAY),
                    Status='Active'
                WHERE RentalID=?
            ");

            $stmt->bind_param("ii",$days,$rentalID);
        } else {
            $stmt = $conn->prepare("
                UPDATE Rentals SET Status='Rejected'
                WHERE RentalID=?
            ");

            $stmt->bind_param("i",$rentalID);
        }

        $stmt->execute();
        $stmt->close();

        $stmt = $conn->prepare("
            UPDATE Deposits SET RefundStatus=?
            WHERE RentalID=? AND RefundStatus='Pending'
        ");

        $stmt->bind_param("si",$depositStatus,$rentalID);
        $stmt->execute();

        if ($stmt->affected_rows !== 1) {
            throw new RuntimeException("Deposit update failed.");
        }

        $stmt->close();

        if ($approved) {
            $stmt = $conn->prepare("
                UPDATE Payments
                SET PaymentStatus='Verified',
                    VerifiedAt=NOW(),
                    RejectionReason=NULL
                WHERE PaymentID=? AND ShopID=?
            ");

            $stmt->bind_param("ii",$id,$shopID);
        } else {
            $stmt = $conn->prepare("
                UPDATE Payments
                SET PaymentStatus='Rejected',
                    VerifiedAt=NULL,
                    RejectionReason=?
                WHERE PaymentID=? AND ShopID=?
            ");

            $stmt->bind_param("sii",$reason,$id,$shopID);
        }

        $stmt->execute();
        $stmt->close();

        $conn->commit();

        respond([
            "success"=>true,
            "message"=>$approved
                ? "Payment verified successfully."
                : "Payment rejected successfully."
        ]);

    } catch (Throwable $e) {
        $conn->rollback();
        error_log($e->getMessage());

        respond([
            "error"=>"Unable to process payment."
        ],400);
    }
}

respond(["error" => "Invalid request."], 400);