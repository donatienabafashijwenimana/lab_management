<?php

declare(strict_types=1);

/**
 * Application configuration.
 *
 * Every value can be overridden with an environment variable so the same code
 * runs on a developer machine and on the production server.
 */

// Load local development secrets without committing them to the repository.
// Real environment variables always take precedence over values in .env.
$localEnvFile = dirname(__DIR__) . '/.env';
if (is_file($localEnvFile)) {
    $localEnv = parse_ini_file($localEnvFile, false, INI_SCANNER_RAW);
    if (is_array($localEnv)) {
        foreach ($localEnv as $key => $value) {
            if (is_string($key) && getenv($key) === false && is_scalar($value)) {
                putenv($key . '=' . (string) $value);
            }
        }
    }
}

return [
    'app' => [
        'name'  => 'RP Karongi - Computer Laboratory Management API',
        'debug' => filter_var(getenv('APP_DEBUG') ?: 'false', FILTER_VALIDATE_BOOLEAN),
        'env'   => getenv('APP_ENV') ?: 'production',
    ],

    'db' => [
        'host'    => getenv('DB_HOST') ?: '127.0.0.1',
        'port'    => (int) (getenv('DB_PORT') ?: 3306),
        'name'    => getenv('DB_NAME') ?: 'lab_management',
        'user'    => getenv('DB_USER') ?: 'lab_user',
        'pass'    => getenv('DB_PASS') !== false ? getenv('DB_PASS') : 'lab_pass_2026',
        'charset' => 'utf8mb4',
    ],

    'session' => [
        'name'     => 'LABSESSID',
        'lifetime' => 60 * 60 * 8, // 8 hours
        'secure'   => filter_var(getenv('SESSION_SECURE') ?: 'false', FILTER_VALIDATE_BOOLEAN),
    ],

    'password_reset' => [
        'app_url' => rtrim(getenv('CLINIC_APP_URL') ?: 'http://localhost:5713', '/'),
        'mail_from' => getenv('CLINIC_MAIL_FROM') ?: 'ishdeveloper001@gmail.com',
        'mail_from_name' => getenv('CLINIC_MAIL_FROM_NAME') ?: 'RP Karongi Lab',
        'mail_host' => getenv('CLINIC_MAIL_HOST') ?: 'smtp.gmail.com',
        'mail_port' => (int) (getenv('CLINIC_MAIL_PORT') ?: '587'),
        'mail_username' => getenv('CLINIC_MAIL_USERNAME') ?: 'ishdeveloper001@gmail.com',
        'mail_password' => getenv('CLINIC_MAIL_PASSWORD') ?: '',
        'mail_encryption' => strtolower(getenv('CLINIC_MAIL_ENCRYPTION') ?: 'tls'),
        'token_lifetime_seconds' => 3600,
    ],

    'cors' => [
        // Only needed when the SPA is served from a different origin than the API.
        'allowed_origins' => array_values(array_filter(array_map(
            'trim',
            explode(',', getenv('CORS_ALLOWED_ORIGINS') ?: 'http://localhost:5173,http://127.0.0.1:5173')
        ))),
    ],

    'uploads' => [
        'dir'        => getenv('UPLOAD_DIR') ?: dirname(__DIR__) . '/storage/uploads/computers',
        'url_prefix' => rtrim(getenv('UPLOAD_URL_PREFIX') ?: '/uploads/computers', '/'),
        'max_bytes'  => 5 * 1024 * 1024,
        'mime_types' => [
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
            'image/gif'  => 'gif',
        ],
    ],
];
