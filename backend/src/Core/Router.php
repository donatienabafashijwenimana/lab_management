<?php

declare(strict_types=1);

namespace App\Core;

use App\Middleware\AuthMiddleware;
use App\Middleware\CsrfMiddleware;

/**
 * Minimal regex router with per-route middleware.
 *
 * Route definitions look like:
 *   $router->post('/api/computers', [ComputerController::class, 'store'], ['auth:staff,admin', 'csrf']);
 */
final class Router
{
    /** @var list<array{method: string, regex: string, handler: array{0: class-string, 1: string}, middleware: list<string>}> */
    private array $routes = [];

    /**
     * @param array{0: class-string, 1: string} $handler
     * @param list<string> $middleware
     */
    public function get(string $path, array $handler, array $middleware = []): self
    {
        return $this->add('GET', $path, $handler, $middleware);
    }

    /**
     * @param array{0: class-string, 1: string} $handler
     * @param list<string> $middleware
     */
    public function post(string $path, array $handler, array $middleware = []): self
    {
        return $this->add('POST', $path, $handler, $middleware);
    }

    /**
     * @param array{0: class-string, 1: string} $handler
     * @param list<string> $middleware
     */
    public function put(string $path, array $handler, array $middleware = []): self
    {
        return $this->add('PUT', $path, $handler, $middleware);
    }

    /**
     * @param array{0: class-string, 1: string} $handler
     * @param list<string> $middleware
     */
    public function delete(string $path, array $handler, array $middleware = []): self
    {
        return $this->add('DELETE', $path, $handler, $middleware);
    }

    /**
     * @param array{0: class-string, 1: string} $handler
     * @param list<string> $middleware
     */
    private function add(string $method, string $path, array $handler, array $middleware): self
    {
        $pattern = preg_replace('#\{([a-zA-Z_][a-zA-Z0-9_]*)\}#', '(?P<$1>[^/]+)', $path);

        $this->routes[] = [
            'method'     => $method,
            'regex'      => '#^' . $pattern . '$#',
            'handler'    => $handler,
            'middleware' => $middleware,
        ];

        return $this;
    }

    public function dispatch(Request $request): void
    {
        $allowed = [];

        foreach ($this->routes as $route) {
            if (preg_match($route['regex'], $request->path(), $matches) !== 1) {
                continue;
            }

            $allowed[] = $route['method'];

            if ($route['method'] !== $request->method()) {
                continue;
            }

            $params = array_filter(
                $matches,
                static fn ($key): bool => is_string($key),
                ARRAY_FILTER_USE_KEY
            );
            $request->setParams($params);

            foreach ($route['middleware'] as $spec) {
                $this->runMiddleware($spec, $request);
            }

            [$controller, $action] = $route['handler'];
            (new $controller())->{$action}($request);

            return;
        }

        if ($allowed !== []) {
            header('Allow: ' . implode(', ', array_unique($allowed)));
            throw new ApiException(
                sprintf('Method %s is not allowed for %s.', $request->method(), $request->path()),
                405
            );
        }

        throw new ApiException('Endpoint not found: ' . $request->path(), 404);
    }

    private function runMiddleware(string $spec, Request $request): void
    {
        $parts = explode(':', $spec, 2);
        $name = $parts[0];

        match ($name) {
            'auth' => AuthMiddleware::requireAuth(
                isset($parts[1]) ? array_map('trim', explode(',', $parts[1])) : []
            ),
            'csrf' => CsrfMiddleware::verify($request),
            default => throw new ApiException('Unknown middleware: ' . $name, 500),
        };
    }
}
