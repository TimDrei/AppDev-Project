<?php
session_start();
include 'db_connect.php';

header('Content-Type: application/json');
$method = $_SERVER['REQUEST_METHOD'];
$shopID = ($_SESSION['role'] ?? '') === 'shop' ? (int) ($_SESSION['shopID'] ?? 0) : 0;

if ($method === 'GET') {
    $sql = "SELECT ec.CompatibilityID, cam.SerialNumber AS CameraSerial, lens.SerialNumber AS LensSerial,
                   cam.ItemName AS CameraName, lens.ItemName AS LensName, ec.CompatibilityType, ec.Notes
            FROM Equipment_Compatibility ec
            JOIN Inventory cam  ON cam.InventoryID  = ec.EquipmentID_A
            JOIN Inventory lens ON lens.InventoryID = ec.EquipmentID_B";
    if ($shopID > 0) {
        header('Cache-Control: private, no-store');
        $stmt = $conn->prepare($sql . " WHERE cam.ShopID = ? AND lens.ShopID = ?");
        $stmt->bind_param("ii", $shopID, $shopID);
        $stmt->execute();
        $result = $stmt->get_result();
    } else {
        $result = $conn->query($sql);
    }
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    echo json_encode($rows);
    $conn->close();
    exit;
}

if ($method !== 'POST') {
    http_response_code(405);
    header('Allow: GET, POST');
    echo json_encode(["success" => false, "error" => "Invalid method."]);
    exit;
}

if ($shopID <= 0) {
    http_response_code(403);
    echo json_encode(["success" => false, "error" => "Compatibility changes require a shop session."]);
    exit;
}

if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
    http_response_code(415);
    echo json_encode(["success" => false, "error" => "Send compatibility changes as JSON."]);
    exit;
}

$data = json_decode(file_get_contents("php://input"), true);
$action = $data['action'] ?? null;

if ($action === 'add') {
    $cam  = $data['CameraSerial'] ?? null;
    $lens = $data['LensSerial']   ?? null;
    if (!$cam || !$lens) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Missing serials."]);
        exit;
    }
    $notes = $data['Notes'] ?? null;
    $type  = $data['CompatibilityType'] ?? 'Camera-Lens';

    $lookup = $conn->prepare("SELECT InventoryID FROM Inventory WHERE SerialNumber = ? AND ShopID = ?");
    $lookup->bind_param("si", $cam, $shopID);
    $lookup->execute();
    $camId = $lookup->get_result()->fetch_assoc()['InventoryID'] ?? null;
    $lookup->bind_param("si", $lens, $shopID);
    $lookup->execute();
    $lensId = $lookup->get_result()->fetch_assoc()['InventoryID'] ?? null;
    $lookup->close();

    if (!$camId || !$lensId) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "One or both serials were not found."]);
        exit;
    }

    $stmt = $conn->prepare("INSERT INTO Equipment_Compatibility (EquipmentID_A, EquipmentID_B, CompatibilityType, Notes) VALUES (?, ?, ?, ?)");
    $stmt->bind_param("iiss", $camId, $lensId, $type, $notes);
    $stmt->execute() 
        ? print(json_encode(["success" => true]))
        : (http_response_code(500) && print(json_encode(["success" => false, "error" => $stmt->error])));
    $stmt->close();
    $conn->close();
    exit;
}

if ($action === 'delete') {
    $id = (int)($data['CompatibilityID'] ?? 0);
    $stmt = $conn->prepare("
        DELETE ec FROM Equipment_Compatibility ec
        JOIN Inventory cam ON cam.InventoryID = ec.EquipmentID_A
        JOIN Inventory lens ON lens.InventoryID = ec.EquipmentID_B
        WHERE ec.CompatibilityID = ? AND cam.ShopID = ? AND lens.ShopID = ?
    ");
    $stmt->bind_param("iii", $id, $shopID, $shopID);
    $stmt->execute();
    if ($stmt->affected_rows === 1) {
        echo json_encode(["success" => true]);
    } else {
        http_response_code(404);
        echo json_encode(["success" => false, "error" => "Compatibility record not found for this shop."]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

http_response_code(400);
echo json_encode(["success" => false, "error" => "Invalid action."]);
$conn->close();
?>
