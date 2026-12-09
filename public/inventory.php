<?php
session_start();
header('Content-Type: application/json');
require_once 'db_connect.php';

$method = $_SERVER['REQUEST_METHOD'];
$role = $_SESSION['role'] ?? '';
$shopID = (int) ($_SESSION['shopID'] ?? 0);

if ($method === 'GET') {
    $sql = "SELECT i.InventoryID, i.SerialNumber, i.ItemName, i.Description, i.RentalRate, i.ImagePath, i.ConditionStatus, i.Status, i.Archived, c.CategoryName
        FROM Inventory i
        JOIN Equipment_Categories c ON i.CategoryID = c.CategoryID
        JOIN Shop s ON s.ShopID = i.ShopID";
    if ($role === 'shop') {
        $sql .= " WHERE i.ShopID = ?";
        $stmt = $conn->prepare($sql);
        $stmt->bind_param("i", $shopID);
        $stmt->execute();
        $result = $stmt->get_result();
    } else {
        $result = $conn->query($sql . " WHERE s.Active = 1");
    }
    $rows = [];
    while ($row = $result->fetch_assoc()) {
        $rows[] = $row;
    }
    echo json_encode($rows);
    $conn->close();
    exit;
}

if ($method !== 'POST' || $role !== 'shop' || $shopID <= 0) {
    http_response_code($method === 'POST' ? 403 : 405);
    echo json_encode(["success" => false, "error" => "Inventory changes require a shop session."]);
    exit;
}

// POST: "add" comes in as multipart form data (file upload),
// "delete" and "restore" come in as JSON.
$data = null;
$action = $_POST['action'] ?? null;
if (!$action) {
    $data = json_decode(file_get_contents("php://input"), true);
    $action = $data['action'] ?? null;
}

if ($action === 'add') {
    $serial = $_POST['SerialNumber'] ?? null;
    $categoryId = isset($_POST['CategoryID']) ? (int)$_POST['CategoryID'] : null;
    $itemName = $_POST['ItemName'] ?? null;
    $description = trim($_POST['Description'] ?? '') ?: null;
    $rentalRate = isset($_POST['RentalRate']) ? (float)$_POST['RentalRate'] : 0.00;
    $condition = $_POST['ConditionStatus'] ?? 'Good';
    $status = $_POST['Status'] ?? 'Available';
    if (!in_array($status, ['Available', 'Rented', 'Maintenance'], true)) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Invalid equipment status."]);
        exit;
    }

    if (!$serial || !$categoryId || !$itemName) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Missing required fields."]);
        exit;
    }

    $imagePath = null;

    if (isset($_FILES['Image']) && $_FILES['Image']['error'] === UPLOAD_ERR_OK) {
        $allowed = ['jpg', 'jpeg', 'png', 'webp'];
        $ext = strtolower(pathinfo($_FILES['Image']['name'], PATHINFO_EXTENSION));

        if (!in_array($ext, $allowed)) {
            http_response_code(400);
            echo json_encode(["success" => false, "error" => "Only JPG, PNG, or WEBP images are allowed."]);
            exit;
        }

        $uploadDir = __DIR__ . '/uploads/inventory/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $filename = preg_replace('/[^A-Za-z0-9_-]/', '_', $serial) . '_' . time() . '.' . $ext;
        $destination = $uploadDir . $filename;

        if (move_uploaded_file($_FILES['Image']['tmp_name'], $destination)) {
            $imagePath = 'uploads/inventory/' . $filename;
        } else {
            http_response_code(500);
            echo json_encode(["success" => false, "error" => "Failed to save uploaded image."]);
            exit;
        }
    }

    $stmt = $conn->prepare("INSERT INTO Inventory (ShopID, SerialNumber, CategoryID, ItemName, Description, RentalRate, ImagePath, ConditionStatus, Status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("isissdsss", $shopID, $serial, $categoryId, $itemName, $description, $rentalRate, $imagePath, $condition, $status);

    if ($stmt->execute()) {
        echo json_encode(["success" => true]);
    } else {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

if ($action === 'delete') {
    if (!$data || !isset($data['SerialNumber'])) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Missing required fields."]);
        exit;
    }
    $serial = $data['SerialNumber'];

    $stmt = $conn->prepare("
        UPDATE Inventory i SET Archived = 1
        WHERE i.SerialNumber = ? AND i.ShopID = ? AND i.Archived = 0
          AND i.Status NOT IN ('Reserved', 'Rented')
          AND NOT EXISTS (
              SELECT 1 FROM Rental_Items ri JOIN Rentals r ON r.RentalID = ri.RentalID
              WHERE ri.InventoryID = i.InventoryID AND r.ActualReturn IS NULL
                AND r.Status IN ('Active', 'Pending Payment')
          )
    ");
    $stmt->bind_param("si", $serial, $shopID);
    $stmt->execute();
    if ($stmt->affected_rows === 1) {
        echo json_encode(["success" => true]);
    } else {
        http_response_code(409);
        echo json_encode(["success" => false, "error" => "Only unreserved equipment that is not on loan can be archived."]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

if ($action === 'restore') {
    if (!$data || !isset($data['SerialNumber'])) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Missing required fields."]);
        exit;
    }
    $serial = $data['SerialNumber'];

    $stmt = $conn->prepare("UPDATE Inventory SET Archived = 0 WHERE SerialNumber = ? AND ShopID = ?");
    $stmt->bind_param("si", $serial, $shopID);

    if ($stmt->execute()) {
        echo json_encode(["success" => true]);
    } else {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

if ($action === 'edit') {
    // Edit now arrives as multipart (FormData) so it can carry an optional image,
    // same shape as 'add'. Fall back to $data (JSON) if it's ever sent that way.
    $serial      = $_POST['SerialNumber']      ?? ($data['SerialNumber']      ?? null);
    $itemName    = $_POST['ItemName']          ?? ($data['ItemName']          ?? null);
    $description = isset($_POST['Description']) ? trim($_POST['Description'])
                   : (isset($data['Description']) ? trim($data['Description']) : null);
    $rentalRate = isset($_POST['RentalRate']) ? (float)$_POST['RentalRate']
                 : (isset($data['RentalRate']) ? (float)$data['RentalRate'] : null);
    $condition  = $_POST['ConditionStatus']   ?? ($data['ConditionStatus']   ?? null);
    $status     = $_POST['Status']            ?? ($data['Status']            ?? null);
    $categoryId = isset($_POST['CategoryID']) ? (int)$_POST['CategoryID']
                 : (isset($data['CategoryID']) ? (int)$data['CategoryID'] : null);

    if (!$serial) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Missing SerialNumber."]);
        exit;
    }

    $fields = [];
    $types  = "";
    $vals   = [];

    if ($itemName   !== null) { $fields[] = "ItemName = ?";        $types .= "s"; $vals[] = $itemName; }
    if ($description !== null) { $fields[] = "Description = ?";    $types .= "s"; $vals[] = ($description === '' ? null : $description); }
    if ($rentalRate !== null) { $fields[] = "RentalRate = ?";      $types .= "d"; $vals[] = $rentalRate; }
    if ($condition  !== null) { $fields[] = "ConditionStatus = ?"; $types .= "s"; $vals[] = $condition; }
    if (in_array($status, ['Available', 'Rented', 'Maintenance'], true)) {
        $fields[] = "Status = CASE WHEN Status = 'Reserved' OR EXISTS (
            SELECT 1 FROM Rental_Items ri JOIN Rentals r ON r.RentalID = ri.RentalID
            WHERE ri.InventoryID = Inventory.InventoryID AND r.ActualReturn IS NULL
              AND r.Status IN ('Active', 'Pending Payment')
        ) THEN Status ELSE ? END";
        $types .= "s";
        $vals[] = $status;
    }
    if ($categoryId !== null) { $fields[] = "CategoryID = ?";      $types .= "i"; $vals[] = $categoryId; }

    // Optional new image
    if (isset($_FILES['Image']) && $_FILES['Image']['error'] === UPLOAD_ERR_OK) {
        $allowed = ['jpg', 'jpeg', 'png', 'webp'];
        $ext = strtolower(pathinfo($_FILES['Image']['name'], PATHINFO_EXTENSION));

        if (!in_array($ext, $allowed)) {
            http_response_code(400);
            echo json_encode(["success" => false, "error" => "Only JPG, PNG, or WEBP images are allowed."]);
            exit;
        }

        $uploadDir = __DIR__ . '/uploads/inventory/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $filename = preg_replace('/[^A-Za-z0-9_-]/', '_', $serial) . '_' . time() . '.' . $ext;
        $destination = $uploadDir . $filename;

        if (move_uploaded_file($_FILES['Image']['tmp_name'], $destination)) {
            $fields[] = "ImagePath = ?";
            $types .= "s";
            $vals[] = 'uploads/inventory/' . $filename;
        } else {
            http_response_code(500);
            echo json_encode(["success" => false, "error" => "Failed to save uploaded image."]);
            exit;
        }
    }

    if (empty($fields)) {
        echo json_encode(["success" => true]);
        $conn->close(); exit;
    }

    $types .= "si";
    $vals[] = $serial;
    $vals[] = $shopID;
    $stmt = $conn->prepare("UPDATE Inventory SET " . implode(", ", $fields) . " WHERE SerialNumber = ? AND ShopID = ?");
    $stmt->bind_param($types, ...$vals);
    $stmt->execute()
        ? print(json_encode(["success" => true]))
        : (http_response_code(500) && print(json_encode(["success" => false, "error" => $stmt->error])));
    $stmt->close();
    $conn->close();
    exit;
}

http_response_code(400);
echo json_encode(["success" => false, "error" => "Invalid or missing action."]);
$conn->close();
?>