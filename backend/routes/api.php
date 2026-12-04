<?php

declare(strict_types=1);

/**
 * REST API routes.
 *
 * Middleware annotations:
 *   auth             – must be signed in
 *   auth:staff,admin – role based access control
 *   csrf             – X-CSRF-Token required (all state-changing requests)
 */

use App\Controllers\AuthController;
use App\Controllers\ComputerController;
use App\Controllers\MaintenanceController;
use App\Controllers\ReservationController;
use App\Controllers\UploadController;
use App\Controllers\UsageLogController;
use App\Controllers\LabController;
use App\Controllers\LabReservationController;
use App\Controllers\SoftwareController;
use App\Controllers\IncidentController;
use App\Controllers\UserController;
use App\Controllers\AnalyticsController;
use App\Core\Router;

return static function (Router $router): void {
    // ── Authentication ───────────────────────────────────────────────────────
    $router->get('/api/auth/csrf', [AuthController::class, 'csrf']);
    $router->post('/api/auth/login', [AuthController::class, 'login'], ['csrf']);
    $router->post('/api/auth/forgot-password', [AuthController::class, 'forgotPassword'], ['csrf']);
    $router->post('/api/auth/reset-password', [AuthController::class, 'resetPassword'], ['csrf']);
    $router->post('/api/auth/logout', [AuthController::class, 'logout'], ['csrf']);
    $router->get('/api/auth/me', [AuthController::class, 'me']);
    $router->post('/api/auth/register', [AuthController::class, 'register'], ['csrf']);

    // ── Laboratories ─────────────────────────────────────────────────────────
    $router->get('/api/laboratories', [LabController::class, 'index'], ['auth:admin,staff,student']);
    $router->post('/api/laboratories', [LabController::class, 'store'], ['auth:admin', 'csrf']);
    $router->put('/api/laboratories/{id}', [LabController::class, 'update'], ['auth:admin', 'csrf']);
    $router->put('/api/laboratories/{id}/lock', [LabController::class, 'setLock'], ['auth:admin', 'csrf']);
    $router->delete('/api/laboratories/{id}', [LabController::class, 'destroy'], ['auth:admin', 'csrf']);

    // ── Software installations ───────────────────────────────────────────────
    $router->get('/api/software', [SoftwareController::class, 'index'], ['auth:admin']);
    $router->post('/api/software', [SoftwareController::class, 'store'], ['auth:staff,admin', 'csrf']);
    $router->put('/api/software/{id}', [SoftwareController::class, 'update'], ['auth:staff,admin', 'csrf']);
    $router->delete('/api/software/{id}', [SoftwareController::class, 'destroy'], ['auth:staff,admin', 'csrf']);

    // ── Malfunction incidents ───────────────────────────────────────────────
    $router->get('/api/incidents', [IncidentController::class, 'index'], ['auth:admin,student']);
    $router->post('/api/incidents', [IncidentController::class, 'store'], ['auth', 'csrf']);
    $router->put('/api/incidents/{id}', [IncidentController::class, 'update'], ['auth:staff,admin', 'csrf']);
    $router->delete('/api/incidents/{id}', [IncidentController::class, 'destroy'], ['auth:staff,admin', 'csrf']);

    // ── User administration ──────────────────────────────────────────────────
    $router->get('/api/users', [UserController::class, 'index'], ['auth:admin']);
    $router->post('/api/users', [UserController::class, 'store'], ['auth:admin', 'csrf']);
    $router->put('/api/users/{id}', [UserController::class, 'update'], ['auth:admin', 'csrf']);
    $router->delete('/api/users/{id}', [UserController::class, 'destroy'], ['auth:admin', 'csrf']);

    // ── Dynamic analytics ───────────────────────────────────────────────────
    $router->get('/api/analytics', [AnalyticsController::class, 'index'], ['auth:admin,student']);

    // ── Computers ────────────────────────────────────────────────────────────
    $router->get('/api/computers', [ComputerController::class, 'index'], ['auth']);
    $router->get('/api/computers/{id}', [ComputerController::class, 'show'], ['auth']);
    $router->post('/api/computers', [ComputerController::class, 'store'], ['auth:admin', 'csrf']);
    $router->put('/api/computers/{id}', [ComputerController::class, 'update'], ['auth:admin', 'csrf']);
    $router->delete('/api/computers/{id}', [ComputerController::class, 'destroy'], ['auth:admin', 'csrf']);

    // ── Reservations ─────────────────────────────────────────────────────────
    $router->get('/api/reservations', [ReservationController::class, 'index'], ['auth']);
    $router->get('/api/reservations/availability', [ReservationController::class, 'availability'], ['auth:student']);
    $router->get('/api/reservations/{id}', [ReservationController::class, 'show'], ['auth']);
    $router->post('/api/reservations', [ReservationController::class, 'store'], ['auth:staff,student,admin', 'csrf']);
    $router->put('/api/reservations/{id}', [ReservationController::class, 'update'], ['auth', 'csrf']);
    $router->delete('/api/reservations/{id}', [ReservationController::class, 'destroy'], ['auth', 'csrf']);

    // ── Lab room reservations ─────────────────────────────────────────────────
    $router->get('/api/lab-reservations', [LabReservationController::class, 'index'], ['auth:staff,student,admin']);
    $router->get('/api/lab-reservations/availability', [LabReservationController::class, 'availability'], ['auth:staff']);
    $router->post('/api/lab-reservations', [LabReservationController::class, 'store'], ['auth:staff', 'csrf']);
    $router->put('/api/lab-reservations/{id}', [LabReservationController::class, 'update'], ['auth:staff,student,admin', 'csrf']);

    // ── Maintenance ──────────────────────────────────────────────────────────
    $router->get('/api/maintenance', [MaintenanceController::class, 'index'], ['auth:admin,student']);
    $router->get('/api/maintenance/{id}', [MaintenanceController::class, 'show'], ['auth:admin,student']);
    $router->post('/api/maintenance', [MaintenanceController::class, 'store'], ['auth:staff,admin', 'csrf']);
    $router->put('/api/maintenance/{id}', [MaintenanceController::class, 'update'], ['auth:staff,admin', 'csrf']);
    $router->delete('/api/maintenance/{id}', [MaintenanceController::class, 'destroy'], ['auth:staff,admin', 'csrf']);

    // ── Usage logs ───────────────────────────────────────────────────────────
    $router->get('/api/usage-logs', [UsageLogController::class, 'index'], ['auth:admin,student']);
    $router->get('/api/usage-logs/{id}', [UsageLogController::class, 'show'], ['auth:admin,student']);
    $router->post('/api/usage-logs', [UsageLogController::class, 'store'], ['auth:staff,admin', 'csrf']);
    $router->put('/api/usage-logs/{id}', [UsageLogController::class, 'update'], ['auth:staff,admin', 'csrf']);
    $router->delete('/api/usage-logs/{id}', [UsageLogController::class, 'destroy'], ['auth:staff,admin', 'csrf']);

    // ── Stored computer images (served by PHP, never executed) ───────────────
    $router->get('/uploads/computers/{file}', [UploadController::class, 'computerImage']);
};
