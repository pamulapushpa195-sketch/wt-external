<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        $search = trim($_GET['search'] ?? '');
        $status = trim($_GET['status'] ?? '');

        $sql = 'SELECT * FROM bookings WHERE 1=1';
        $params = [];

        if ($search !== '') {
            $sql .= ' AND (booking_code LIKE :search OR traveler_name LIKE :search OR destination LIKE :search)';
            $params[':search'] = '%' . $search . '%';
        }

        if ($status !== '' && in_array($status, ['Confirmed', 'Pending', 'Cancelled'], true)) {
            $sql .= ' AND status = :status';
            $params[':status'] = $status;
        }

        $sql .= ' ORDER BY created_at DESC, id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $bookings = $stmt->fetchAll();

        echo json_encode(['bookings' => $bookings]);
        exit;
    }

    if ($method === 'POST') {
        $rawInput = file_get_contents('php://input');
        $data = json_decode($rawInput, true);
        if (!is_array($data)) {
            $data = $_POST;
        }

        $travelerName = trim($data['traveler_name'] ?? '');
        $email = trim($data['email'] ?? '');
        $destination = trim($data['destination'] ?? '');
        $travelDate = trim($data['travel_date'] ?? '');
        $guests = filter_var($data['guests'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $totalAmount = filter_var($data['total_amount'] ?? -1, FILTER_VALIDATE_FLOAT);
        $status = trim($data['status'] ?? 'Confirmed');

        if ($travelerName === '' || $email === '' || $destination === '' || $travelDate === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Traveler name, email, destination, and travel date are required.']);
            exit;
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            http_response_code(400);
            echo json_encode(['error' => 'Please enter a valid email address.']);
            exit;
        }

        if ($guests === false) {
            http_response_code(400);
            echo json_encode(['error' => 'Guests must be at least 1.']);
            exit;
        }

        if ($totalAmount === false || $totalAmount < 0) {
            http_response_code(400);
            echo json_encode(['error' => 'Total amount must be 0 or greater.']);
            exit;
        }

        if (!in_array($status, ['Confirmed', 'Pending', 'Cancelled'], true)) {
            $status = 'Confirmed';
        }

        // Generate a unique booking code such as TRV-4829
        do {
            $bookingCode = 'TRV-' . random_int(1000, 9999);
            $checkStmt = $pdo->prepare('SELECT id FROM bookings WHERE booking_code = :code LIMIT 1');
            $checkStmt->execute([':code' => $bookingCode]);
        } while ($checkStmt->fetch());

        $insertSql = 'INSERT INTO bookings
            (booking_code, traveler_name, email, destination, travel_date, guests, total_amount, status)
            VALUES
            (:booking_code, :traveler_name, :email, :destination, :travel_date, :guests, :total_amount, :status)';

        $stmt = $pdo->prepare($insertSql);
        $stmt->execute([
            ':booking_code'  => $bookingCode,
            ':traveler_name' => $travelerName,
            ':email'         => $email,
            ':destination'   => $destination,
            ':travel_date'   => $travelDate,
            ':guests'        => $guests,
            ':total_amount'  => number_format((float)$totalAmount, 2, '.', ''),
            ':status'        => $status,
        ]);

        $newId = (int)$pdo->lastInsertId();
        $fetchStmt = $pdo->prepare('SELECT * FROM bookings WHERE id = :id');
        $fetchStmt->execute([':id' => $newId]);
        $created = $fetchStmt->fetch();

        http_response_code(201);
        echo json_encode([
            'message' => 'Booking added successfully.',
            'booking' => $created,
        ]);
        exit;
    }

    if ($method === 'DELETE') {
        $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        if ($id === false) {
            $rawInput = file_get_contents('php://input');
            $data = json_decode($rawInput, true);
            $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        }

        if ($id === false || $id === null) {
            http_response_code(400);
            echo json_encode(['error' => 'Valid booking ID is required for deletion.']);
            exit;
        }

        $stmt = $pdo->prepare('DELETE FROM bookings WHERE id = :id');
        $stmt->execute([':id' => $id]);

        if ($stmt->rowCount() === 0) {
            http_response_code(404);
            echo json_encode(['error' => 'Booking not found.']);
            exit;
        }

        echo json_encode(['message' => 'Booking deleted successfully.', 'id' => $id]);
        exit;
    }

    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed.']);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Server error: ' . $e->getMessage()]);
}v