<?php
declare(strict_types=1);

session_start();

$publicRoot = realpath(__DIR__ . '/../public');

$dbHost = getenv('TIRESHOP_DB_HOST') ?: '127.0.0.1';
$dbName = getenv('TIRESHOP_DB_NAME') ?: 'tireshop';
$dbUser = getenv('TIRESHOP_DB_USER') ?: 'root';
$dbPass = getenv('TIRESHOP_DB_PASS') ?: '';
$adminEmail = getenv('TIRESHOP_ADMIN_EMAIL') ?: '';
$adminPassword = getenv('TIRESHOP_ADMIN_PASSWORD') ?: '';

$rawRequestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$hasApiQueryRoute = isset($_GET['route']) && $_GET['route'] !== '';
if (!$hasApiQueryRoute && $rawRequestPath !== '/api' && !str_starts_with($rawRequestPath, '/api/')) {
    $decodedRequestPath = rawurldecode($rawRequestPath);
    $staticRoot = str_starts_with($decodedRequestPath, '/assets/')
        ? realpath(__DIR__ . '/..')
        : $publicRoot;
    $relativePath = ltrim($decodedRequestPath, '/\\');
    if ($relativePath === '') {
        $relativePath = 'index.html';
    }

    $staticFile = $staticRoot === false
        ? false
        : realpath($staticRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath));
    $rootPrefix = $staticRoot === false
        ? ''
        : rtrim($staticRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (
        $staticFile === false
        || !str_starts_with($staticFile, $rootPrefix)
        || !is_file($staticFile)
        || strtolower(pathinfo($staticFile, PATHINFO_EXTENSION)) === 'php'
    ) {
        http_response_code(404);
        echo 'Not found';
        exit;
    }

    $mimeTypes = [
        'css' => 'text/css; charset=utf-8',
        'html' => 'text/html; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'svg' => 'image/svg+xml',
    ];
    $extension = strtolower(pathinfo($staticFile, PATHINFO_EXTENSION));
    $mimeType = $mimeTypes[$extension] ?? mime_content_type($staticFile);
    if (is_string($mimeType)) {
        header('Content-Type: ' . $mimeType);
    }
    readfile($staticFile);
    exit;
}

function json_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

if (($adminEmail === '') !== ($adminPassword === '')) {
    json_response(['error' => 'Set both TIRESHOP_ADMIN_EMAIL and TIRESHOP_ADMIN_PASSWORD to seed an admin user'], 500);
}
if ($adminEmail !== '' && filter_var($adminEmail, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['error' => 'TIRESHOP_ADMIN_EMAIL must be a valid email address'], 500);
}

function mysql_server_connection(string $dbHost, string $dbUser, string $dbPass): PDO
{
    $pdo = new PDO('mysql:host=' . $dbHost . ';charset=utf8mb4', $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    return $pdo;
}

function mysql_connection(string $dbHost, string $dbName, string $dbUser, string $dbPass): PDO
{
    $pdo = new PDO('mysql:host=' . $dbHost . ';dbname=' . $dbName . ';charset=utf8mb4', $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    return $pdo;
}

function require_admin_user(): array
{
    $user = $_SESSION['user'] ?? null;
    if (!is_array($user) || ($user['role'] ?? '') !== 'admin') {
        json_response(['error' => 'Admin access required'], 403);
    }

    return $user;
}

function current_user(PDO $pdo): ?array
{
    if (!isset($_SESSION['user_id'])) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT id, name, email, address, role FROM users WHERE id = :id');
    $stmt->execute([':id' => (int) $_SESSION['user_id']]);
    $user = $stmt->fetch();

    return $user ?: null;
}

function initialize_database(PDO $pdo, string $adminEmail, string $adminPassword): void
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(190) NOT NULL UNIQUE,
        address VARCHAR(255) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(30) NOT NULL DEFAULT "user",
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )');
    $pdo->exec('CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(190) NOT NULL,
        brand VARCHAR(120) NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        stock INT NOT NULL,
        specs JSON NOT NULL
    )');

    $pdo->exec('CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        customer_name VARCHAR(120) NOT NULL,
        customer_email VARCHAR(190) NOT NULL,
        customer_address VARCHAR(255) NOT NULL,
        total DECIMAL(10,2) NOT NULL,
        status VARCHAR(30) NOT NULL,
        payment_method VARCHAR(60) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )');

    $pdo->exec('CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL,
        unit_price DECIMAL(10,2) NOT NULL,
        CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    )');

    $count = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
    if ($count === 0) {
        $stmt = $pdo->prepare('INSERT INTO products (name, brand, price, stock, specs) VALUES (:name, :brand, :price, :stock, :specs)');
        $seed = [
            ['All-Season Pro 205/55R16', 'GoodTire', 89.99, 12, ['size' => '205/55R16', 'loadIndex' => 91, 'speedRating' => 'V', 'season' => 'All-Season']],
            ['Winter Grip 205/55R16', 'SnowMaster', 99.50, 8, ['size' => '205/55R16', 'loadIndex' => 91, 'speedRating' => 'T', 'season' => 'Winter']],
            ['SportX 225/45R17', 'SpeedBrand', 129.00, 5, ['size' => '225/45R17', 'loadIndex' => 94, 'speedRating' => 'W', 'season' => 'Sport']],
        ];

        foreach ($seed as [$name, $brand, $price, $stock, $specs]) {
            $stmt->execute([
                ':name' => $name,
                ':brand' => $brand,
                ':price' => $price,
                ':stock' => $stock,
                ':specs' => json_encode($specs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            ]);
        }
    }

    if ($adminEmail !== '') {
        $adminExists = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email = :email');
        $adminExists->execute([':email' => $adminEmail]);
        if ((int) $adminExists->fetchColumn() === 0) {
            $adminInsert = $pdo->prepare('INSERT INTO users (name, email, address, password_hash, role) VALUES (:name, :email, :address, :password_hash, :role)');
            $adminInsert->execute([
                ':name' => 'Admin User',
                ':email' => $adminEmail,
                ':address' => 'Not provided',
                ':password_hash' => password_hash($adminPassword, PASSWORD_DEFAULT),
                ':role' => 'admin',
            ]);
        }
    }
}

function get_request_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

$requestPath = null;
if (isset($_GET['route']) && $_GET['route'] !== '') {
    $requestPath = '/api/' . ltrim((string) $_GET['route'], '/');
} else {
    $apiStart = strpos($rawRequestPath, '/api/');
    if ($apiStart === false) {
        if (preg_match('#/api(?:/|$)#', $rawRequestPath) !== 1) {
            json_response(['error' => 'Invalid API path'], 404);
        }

        $apiStart = strpos($rawRequestPath, '/api');
    }

    $requestPath = substr($rawRequestPath, $apiStart);
}
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if (!str_starts_with($requestPath, '/api/')) {
    json_response(['error' => 'Invalid API path'], 404);
}

try {
    $serverPdo = mysql_server_connection($dbHost, $dbUser, $dbPass);
    $serverPdo->exec('CREATE DATABASE IF NOT EXISTS `' . str_replace('`', '``', $dbName) . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $pdo = mysql_connection($dbHost, $dbName, $dbUser, $dbPass);
    initialize_database($pdo, $adminEmail, $adminPassword);
} catch (Throwable $exception) {
    json_response(['error' => 'Database initialization failed', 'details' => $exception->getMessage()], 500);
}

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($method === 'GET' && $requestPath === '/api/test') {
    json_response(['test' => true, 'timestamp' => time()]);
}

if ($method === 'GET' && $requestPath === '/api/auth/me') {
    $user = current_user($pdo);
    json_response(['user' => $user]);
}

if ($method === 'POST' && $requestPath === '/api/auth/register') {
    $body = get_request_body();
    $name = trim((string) ($body['name'] ?? ''));
    $email = trim((string) ($body['email'] ?? ''));
    $address = trim((string) ($body['address'] ?? ''));
    $password = (string) ($body['password'] ?? '');

    if ($name === '' || $email === '' || $address === '' || strlen($password) < 6) {
        json_response(['error' => 'Please fill all fields and use a password with at least 6 characters'], 400);
    }

    $exists = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email = :email');
    $exists->execute([':email' => $email]);
    if ((int) $exists->fetchColumn() > 0) {
        json_response(['error' => 'This email is already registered'], 409);
    }

    $insert = $pdo->prepare('INSERT INTO users (name, email, address, password_hash, role) VALUES (:name, :email, :address, :password_hash, :role)');
    $insert->execute([
        ':name' => $name,
        ':email' => $email,
        ':address' => $address,
        ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ':role' => 'user',
    ]);

    $userId = (int) $pdo->lastInsertId();
    $_SESSION['user_id'] = (int) $pdo->lastInsertId();
    $_SESSION['user'] = [
        'id' => $userId,
        'name' => $name,
        'email' => $email,
        'address' => $address,
        'role' => 'user',
    ];

    json_response(['ok' => true, 'user' => $_SESSION['user']]);
}

if ($method === 'POST' && $requestPath === '/api/auth/login') {
    $body = get_request_body();
    $email = trim((string) ($body['email'] ?? ''));
    $password = (string) ($body['password'] ?? '');

    if ($email === '' || $password === '') {
        json_response(['error' => 'Email and password are required'], 400);
    }

    $stmt = $pdo->prepare('SELECT id, name, email, address, password_hash, role FROM users WHERE email = :email');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        json_response(['error' => 'Invalid login details'], 401);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['user'] = [
        'id' => (int) $user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
        'address' => $user['address'],
        'role' => $user['role'],
    ];

    json_response(['ok' => true, 'user' => $_SESSION['user']]);
}

if ($method === 'POST' && $requestPath === '/api/auth/logout') {
    $_SESSION = [];
    if (session_id() !== '') {
        session_destroy();
    }
    json_response(['ok' => true]);
}

if ($method === 'GET' && $requestPath === '/api/products') {
    $brand = trim((string) ($_GET['brand'] ?? ''));
    $size = trim((string) ($_GET['size'] ?? ''));
    $q = trim((string) ($_GET['q'] ?? ''));

    $sql = 'SELECT * FROM products WHERE 1=1';
    $params = [];

    if ($brand !== '') {
        $sql .= ' AND brand = :brand';
        $params[':brand'] = $brand;
    }
    if ($size !== '') {
        $sql .= ' AND specs LIKE :size';
        $params[':size'] = '%"size":"' . $size . '"%';
    }
    if ($q !== '') {
        $sql .= ' AND (name LIKE :q OR brand LIKE :q2)';
        $params[':q'] = '%' . $q . '%';
        $params[':q2'] = '%' . $q . '%';
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $rows = array_map(static function (array $row): array {
        $row['specs'] = json_decode($row['specs'], true) ?: [];
        return $row;
    }, $rows);

    json_response($rows);
}

if ($method === 'GET' && preg_match('#^/api/products/(\d+)$#', $requestPath, $matches)) {
    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = :id');
    $stmt->execute([':id' => (int) $matches[1]]);
    $row = $stmt->fetch();

    if (!$row) {
        json_response(['error' => 'Not found'], 404);
    }

    $row['specs'] = json_decode($row['specs'], true) ?: [];
    json_response($row);
}

if ($method === 'GET' && $requestPath === '/api/admin/dashboard') {
    require_admin_user();
    $productCount = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
    $orderCount = (int) $pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn();
    $revenue = (float) $pdo->query('SELECT COALESCE(SUM(total), 0) FROM orders')->fetchColumn();
    $lowStock = (int) $pdo->query('SELECT COUNT(*) FROM products WHERE stock <= 5')->fetchColumn();

    json_response([
        'products' => $productCount,
        'orders' => $orderCount,
        'revenue' => round($revenue, 2),
        'lowStock' => $lowStock,
    ]);
}

if ($method === 'GET' && $requestPath === '/api/admin/products') {
    require_admin_user();
    $stmt = $pdo->query('SELECT * FROM products ORDER BY id DESC');
    $rows = array_map(static function (array $row): array {
        $row['specs'] = json_decode($row['specs'], true) ?: [];
        return $row;
    }, $stmt->fetchAll());

    json_response($rows);
}

if ($method === 'POST' && $requestPath === '/api/admin/products') {
    require_admin_user();
    $body = get_request_body();
    $name = trim((string) ($body['name'] ?? ''));
    $brand = trim((string) ($body['brand'] ?? ''));
    $price = (float) ($body['price'] ?? 0);
    $stock = max(0, (int) ($body['stock'] ?? 0));
    $specs = $body['specs'] ?? [];

    if ($name === '' || $brand === '' || $price <= 0 || !is_array($specs)) {
        json_response(['error' => 'Invalid product payload'], 400);
    }

    $stmt = $pdo->prepare('INSERT INTO products (name, brand, price, stock, specs) VALUES (:name, :brand, :price, :stock, :specs)');
    $stmt->execute([
        ':name' => $name,
        ':brand' => $brand,
        ':price' => $price,
        ':stock' => $stock,
        ':specs' => json_encode($specs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
    ]);

    json_response(['ok' => true, 'id' => (int) $pdo->lastInsertId()], 201);
}

if ($method === 'PUT' && preg_match('#^/api/admin/products/(\d+)$#', $requestPath, $matches)) {
    require_admin_user();
    $body = get_request_body();
    $id = (int) $matches[1];
    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $existing = $stmt->fetch();

    if (!$existing) {
        json_response(['error' => 'Not found'], 404);
    }

    $name = trim((string) ($body['name'] ?? $existing['name']));
    $brand = trim((string) ($body['brand'] ?? $existing['brand']));
    $price = (float) ($body['price'] ?? $existing['price']);
    $stock = max(0, (int) ($body['stock'] ?? $existing['stock']));
    $specs = $body['specs'] ?? (json_decode($existing['specs'], true) ?: []);

    $update = $pdo->prepare('UPDATE products SET name = :name, brand = :brand, price = :price, stock = :stock, specs = :specs WHERE id = :id');
    $update->execute([
        ':name' => $name,
        ':brand' => $brand,
        ':price' => $price,
        ':stock' => $stock,
        ':specs' => json_encode($specs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ':id' => $id,
    ]);

    json_response(['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/admin/products/(\d+)$#', $requestPath, $matches)) {
    require_admin_user();
    $stmt = $pdo->prepare('DELETE FROM products WHERE id = :id');
    $stmt->execute([':id' => (int) $matches[1]]);
    json_response(['ok' => true]);
}

if ($method === 'GET' && $requestPath === '/api/admin/orders') {
    require_admin_user();
    $orders = $pdo->query('SELECT * FROM orders ORDER BY id DESC')->fetchAll();
    $itemsStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = :order_id ORDER BY id ASC');

    $result = [];
    foreach ($orders as $order) {
        $itemsStmt->execute([':order_id' => $order['id']]);
        $items = $itemsStmt->fetchAll();
        $result[] = [
            'id' => (int) $order['id'],
            'customer_name' => $order['customer_name'],
            'customer_email' => $order['customer_email'],
            'customer_address' => $order['customer_address'],
            'total' => (float) $order['total'],
            'status' => $order['status'],
            'payment_method' => $order['payment_method'],
            'created_at' => $order['created_at'],
            'items' => array_map(static fn (array $item): array => [
                'product_id' => (int) $item['product_id'],
                'quantity' => (int) $item['quantity'],
                'unit_price' => (float) $item['unit_price'],
            ], $items),
        ];
    }

    json_response($result);
}

if ($method === 'PUT' && preg_match('#^/api/admin/orders/(\d+)$#', $requestPath, $matches)) {
    require_admin_user();
    $body = get_request_body();
    $status = trim((string) ($body['status'] ?? ''));
    $allowed = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!in_array($status, $allowed, true)) {
        json_response(['error' => 'Invalid status'], 400);
    }

    $stmt = $pdo->prepare('UPDATE orders SET status = :status WHERE id = :id');
    $stmt->execute([':status' => $status, ':id' => (int) $matches[1]]);
    json_response(['ok' => true]);
}

if ($method === 'POST' && $requestPath === '/api/orders') {
    $body = get_request_body();
    $customer = $body['customer'] ?? null;
    $items = $body['items'] ?? null;
    $paymentMethod = (string) ($body['payment_method'] ?? 'unset');

    if (!is_array($customer) || !is_array($items) || count($items) === 0) {
        json_response(['error' => 'Invalid order payload'], 400);
    }

    $name = trim((string) ($customer['name'] ?? ''));
    $email = trim((string) ($customer['email'] ?? ''));
    $address = trim((string) ($customer['address'] ?? ''));

    if ($name === '' || $email === '' || $address === '') {
        json_response(['error' => 'Customer information is incomplete'], 400);
    }

    $ids = array_map(static fn ($item) => (int) ($item['product_id'] ?? 0), $items);
    $ids = array_values(array_filter($ids, static fn (int $id) => $id > 0));

    if (count($ids) === 0) {
        json_response(['error' => 'No valid products in order'], 400);
    }

    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $pdo->prepare('SELECT id, price, stock, name FROM products WHERE id IN (' . $placeholders . ')');
    $stmt->execute($ids);
    $products = [];
    foreach ($stmt->fetchAll() as $row) {
        $products[(int) $row['id']] = $row;
    }

    $pdo->beginTransaction();
    try {
        $total = 0.0;
        foreach ($items as $item) {
            $productId = (int) ($item['product_id'] ?? 0);
            $quantity = max(1, (int) ($item['quantity'] ?? 1));

            if (!isset($products[$productId])) {
                throw new RuntimeException('Product not found: ' . $productId);
            }

            $product = $products[$productId];
            if ((int) $product['stock'] < $quantity) {
                throw new RuntimeException('Out of stock: ' . $productId);
            }

            $total += ((float) $product['price']) * $quantity;
        }

        $insertOrder = $pdo->prepare('INSERT INTO orders (customer_name, customer_email, customer_address, total, status, payment_method) VALUES (:name, :email, :address, :total, :status, :payment_method)');
        $insertOrder->execute([
            ':name' => $name,
            ':email' => $email,
            ':address' => $address,
            ':total' => $total,
            ':status' => 'pending',
            ':payment_method' => $paymentMethod,
        ]);

        $orderId = (int) $pdo->lastInsertId();

        $insertItem = $pdo->prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (:order_id, :product_id, :quantity, :unit_price)');
        $updateStock = $pdo->prepare('UPDATE products SET stock = stock - :quantity WHERE id = :id');

        foreach ($items as $item) {
            $productId = (int) ($item['product_id'] ?? 0);
            $quantity = max(1, (int) ($item['quantity'] ?? 1));
            $product = $products[$productId];

            $insertItem->execute([
                ':order_id' => $orderId,
                ':product_id' => $productId,
                ':quantity' => $quantity,
                ':unit_price' => (float) $product['price'],
            ]);

            $updateStock->execute([
                ':quantity' => $quantity,
                ':id' => $productId,
            ]);
        }

        $pdo->commit();
        json_response(['orderId' => $orderId, 'total' => round($total, 2)]);
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(['error' => $exception->getMessage()], 400);
    }
}

json_response(['error' => 'Not found'], 404);
