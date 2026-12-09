<?php
session_start();
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');

$customerID = (int) ($_SESSION['customerID'] ?? 0);
$rentalID = filter_var($_GET['rental'] ?? null, FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1]
]);
$receipt = null;
$equipment = [];
$error = null;

if (($_SESSION['role'] ?? '') !== 'customer' || $customerID <= 0) {
    http_response_code(403);
    $error = 'Sign in as a customer to view your receipts.';
} elseif ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    $error = 'Use the receipt link in your rental history.';
} elseif (!$rentalID) {
    http_response_code(400);
    $error = 'Choose a valid rental from your rental history.';
} else {
    try {
        // Suppress incidental whitespace from the existing database connection file.
        ob_start();
        try {
            require_once __DIR__ . '/db_connect.php';
        } finally {
            ob_end_clean();
        }

        $stmt = $conn->prepare("
            SELECT r.RentalID, r.DateOut, r.ExpectedBack,
                   DATEDIFF(r.ExpectedBack, r.DateOut) AS DurationDays,
                   CONCAT_WS(' ', c.FirstName, NULLIF(c.MiddleName, ''), c.LastName) AS CustomerName,
                   s.ShopName, i.ItemName, i.SerialNumber,
                   p.RentalAmount, p.DepositAmount, p.TotalAmount,
                   p.ReferenceNumber, p.PaymentStatus
            FROM Rentals r
            JOIN Payments p ON p.RentalID = r.RentalID
            JOIN Customers c ON c.CustomerID = r.CustomerID
            JOIN Shop s ON s.ShopID = p.ShopID
            LEFT JOIN Rental_Items ri ON ri.RentalID = r.RentalID
            LEFT JOIN Inventory i ON i.InventoryID = ri.InventoryID
            WHERE r.RentalID = ? AND r.CustomerID = ? AND p.PaymentStatus = 'Verified'
            ORDER BY ri.RentalItemID
        ");
        $stmt->bind_param('ii', $rentalID, $customerID);
        $stmt->execute();
        $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
        $stmt->close();

        if ($rows) {
            $receipt = $rows[0];
            $equipment = array_filter($rows, fn ($row) => $row['ItemName'] !== null);
        } else {
            http_response_code(404);
            $error = 'No verified receipt is available for this rental.';
        }
    } catch (Throwable $e) {
        error_log($e->getMessage());
        http_response_code(500);
        $error = 'The receipt could not be loaded. Please try again.';
    }
}

function receiptText($value): string {
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function receiptDate(?string $value): string {
    return $value ? (new DateTimeImmutable($value))->format('M j, Y, g:i A') : '—';
}

function receiptMoney($value): string {
    return '₱' . number_format((float) $value, 2);
}

$title = $receipt ? 'SnapVault Receipt RNT-' . $receipt['RentalID'] : 'SnapVault Rental Receipt';
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= receiptText($title) ?></title>
    <link rel="stylesheet" href="styles.css">
    <style>
        .receipt { width: min(44rem, calc(100% - 2rem)); margin: 2rem auto; padding: clamp(1rem, 4vw, 2rem); }
        .receipt h1 { margin: .25rem 0 1rem; }
        .receipt h2 { font-size: 1rem; margin: 1.5rem 0 .5rem; }
        .receipt-brand, .receipt-actions a { color: var(--amber); }
        .receipt dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 1rem; }
        .receipt dt { color: var(--muted); font-size: .85rem; }
        .receipt dd { margin: .25rem 0 0; overflow-wrap: anywhere; }
        .receipt li { margin-block: .35rem; overflow-wrap: anywhere; }
        .receipt-status { color: var(--green); }
        .receipt-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; margin-top: 1.5rem; }
        .receipt-print { border: 0; border-radius: 8px; padding: .7rem 1rem; background: var(--amber); color: var(--bg); font: inherit; font-weight: 700; cursor: pointer; }
        .receipt-note { color: var(--muted); margin-bottom: 0; font-size: .85rem; }
        @media print {
            :root { --bg: #fff; --card: #fff; --text: #111; --muted: #444; --amber: #333; --green: #111; --line: #bbb; }
            .receipt { width: 100%; margin: 0; padding: 0; border: 0; }
            .receipt::before, .receipt::after, .receipt-actions { display: none; }
            .receipt dl > div, .receipt li, .receipt tr { break-inside: avoid; }
            .receipt h2 { break-after: avoid; }
        }
    </style>
</head>
<body>
    <main class="frame receipt">
        <div class="receipt-brand mono">SNAPVAULT</div>
        <h1 class="display">Rental payment receipt</h1>
        <?php if ($receipt): ?>
            <dl>
                <div><dt>Rental reference</dt><dd class="mono">RNT-<?= receiptText($receipt['RentalID']) ?></dd></div>
                <div><dt>Customer</dt><dd><?= receiptText($receipt['CustomerName']) ?></dd></div>
                <div><dt>Shop</dt><dd><?= receiptText($receipt['ShopName']) ?></dd></div>
                <div><dt>Rental duration</dt><dd><?= $receipt['DurationDays'] === null ? '—' : receiptText($receipt['DurationDays']) . ((int) $receipt['DurationDays'] === 1 ? ' day' : ' days') ?></dd></div>
                <div><dt>Rental date</dt><dd><?= receiptText(receiptDate($receipt['DateOut'])) ?></dd></div>
                <div><dt>Expected return</dt><dd><?= receiptText(receiptDate($receipt['ExpectedBack'])) ?></dd></div>
                <div><dt>Payment reference</dt><dd class="mono"><?= receiptText($receipt['ReferenceNumber']) ?></dd></div>
                <div><dt>Payment verification status</dt><dd class="receipt-status"><?= receiptText($receipt['PaymentStatus']) ?></dd></div>
            </dl>
            <h2>Rented equipment</h2>
            <?php if ($equipment): ?>
                <ul>
                    <?php foreach ($equipment as $item): ?>
                        <li><?= receiptText($item['ItemName']) ?> <span class="mono-cell"><?= receiptText($item['SerialNumber']) ?></span></li>
                    <?php endforeach; ?>
                </ul>
            <?php else: ?>
                <p>No equipment recorded.</p>
            <?php endif; ?>
            <h2>Payment breakdown</h2>
            <table aria-label="Payment breakdown">
                <tbody>
                    <tr><th scope="row">Rental fee</th><td class="mono"><?= receiptMoney($receipt['RentalAmount']) ?></td></tr>
                    <tr><th scope="row">Refundable security deposit</th><td class="mono"><?= receiptMoney($receipt['DepositAmount']) ?></td></tr>
                    <tr><th scope="row">Total payment amount</th><td class="mono"><strong><?= receiptMoney($receipt['TotalAmount']) ?></strong></td></tr>
                </tbody>
            </table>
            <p class="receipt-note">Simulated payment receipt.</p>
        <?php else: ?>
            <p><?= receiptText($error) ?></p>
        <?php endif; ?>
        <div class="receipt-actions">
            <a href="<?= $customerID > 0 && ($_SESSION['role'] ?? '') === 'customer' ? 'customer.html' : 'index.html' ?>"><?= $customerID > 0 && ($_SESSION['role'] ?? '') === 'customer' ? 'Back to customer portal' : 'Back to sign in' ?></a>
            <?php if ($receipt): ?>
                <button class="receipt-print" type="button" onclick="window.print()">Print or save as PDF</button>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
