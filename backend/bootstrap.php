<?php

declare(strict_types=1);

/**
 * Application bootstrap: autoloading, configuration, error handling, CORS,
 * hardened sessions and routing.
 */

use App\Core\ApiException;
use App\Core\Config;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;

$root = __DIR__;

if (is_file($root . '/vendor/autoload.php')) {
    require_once $root . '/vendor/autoload.php';
}

// ── PSR-4 style autoloader for the App\ namespace ────────────────────────────
spl_autoload_register(static function (string $class) use ($root): void {
    $prefix = 'App\\';

    if (!str_starts_with($class, $prefix)) {
        return;
    }

    $relative = str_replace('\\', '/', substr($class, strlen($prefix)));
    $file = $root . '/src/' . $relative . '.php';

    if (is_file($file)) {
        require $file;
    }
});

$config = require $root . '/config/config.php';

Config::load($config);
Database::configure($config['db']);

date_default_timezone_set('Africa/Kigali');

$logDirectory = $root . '/storage/logs';
if (!is_dir($logDirectory)) {
    @mkdir($logDirectory, 0750, true);
}

ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', $logDirectory . '/php-error.log');
error_reporting(E_ALL);

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if ((error_reporting() & $severity) === 0) {
        return false;
    }

    throw new ErrorException($message, 0, $severity, $file, $line);
});

set_exception_handler(static function (Throwable $e) use ($config): void {
    if ($e instanceof ApiException) {
        Response::error($e->getMessage(), $e->statusCode(), $e->errors());
    }

    error_log(sprintf(
        '[%s] %s in %s:%d',
        $e::class,
        $e->getMessage(),
        $e->getFile(),
        $e->getLine()
    ));

    Response::error(
        $config['app']['debug'] ? $e->getMessage() : 'An unexpected server error occurred. Please try again.',
        500
    );
});

// ── CORS (only relevant when the SPA is hosted on a different origin) ────────
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if ($origin !== '' && in_array($origin, $config['cors']['allowed_origins'], true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, X-Requested-With');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
}

if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ── Session hardening ────────────────────────────────────────────────────────
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
ini_set('session.gc_maxlifetime', (string) $config['session']['lifetime']);

session_name((string) $config['session']['name']);
session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'secure'   => (bool) $config['session']['secure'],
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

// ── Routing ──────────────────────────────────────────────────────────────────
$router = new Router();
(require $root . '/routes/api.php')($router);

$router->dispatch(Request::capture());
