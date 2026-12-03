<?php

declare(strict_types=1);

/**
 * Router for PHP's built-in development server:
 *   php -S 127.0.0.1:8000 -t backend/public backend/public/router.php
 */

$path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$file = __DIR__ . $path;

// Let the built-in server deliver real static files; route everything else.
if ($path !== '/' && is_file($file)) {
    return false;
}

require __DIR__ . '/index.php';
