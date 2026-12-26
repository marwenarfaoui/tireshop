<?php
declare(strict_types=1);

if (isset($_GET['route'])) {
	$_SERVER['REQUEST_URI'] = '/api/' . ltrim((string) $_GET['route'], '/');
}

require __DIR__ . '/../../backend-php/router.php';
