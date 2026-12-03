<?php

declare(strict_types=1);

namespace App\Support;

use App\Core\ApiException;
use App\Core\Config;
use finfo;
use RuntimeException;

/**
 * Validates and stores computer images outside the web root.
 *
 * Files are renamed to random hex strings, checked with both finfo and
 * getimagesize(), size-limited, and only ever served through a PHP route so
 * an uploaded file can never be executed.
 */
final class ImageUploader
{
    /**
     * @param  array<string, mixed> $file Entry from $_FILES
     * @return string Public URL path, e.g. /uploads/computers/ab12.jpg
     */
    public static function store(array $file): string
    {
        $uploads = Config::get('uploads');
        $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);

        if ($error !== UPLOAD_ERR_OK) {
            $message = match ($error) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Image must be under 5 MB.',
                UPLOAD_ERR_PARTIAL => 'The image upload was interrupted. Please try again.',
                UPLOAD_ERR_NO_FILE => 'No image file was received.',
                default => 'The image could not be uploaded.',
            };

            throw new ApiException('The uploaded image is invalid.', 422, ['image' => $message]);
        }

        $tmp = (string) ($file['tmp_name'] ?? '');
        if ($tmp === '' || !is_uploaded_file($tmp)) {
            throw new ApiException('The uploaded image is invalid.', 422, ['image' => 'The image could not be uploaded.']);
        }

        $size = (int) ($file['size'] ?? 0);
        if ($size <= 0 || $size > (int) $uploads['max_bytes']) {
            throw new ApiException('The uploaded image is invalid.', 422, ['image' => 'Image must be under 5 MB.']);
        }

        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp) ?: '';
        if (!isset($uploads['mime_types'][$mime])) {
            throw new ApiException('The uploaded image is invalid.', 422, [
                'image' => 'Invalid file type. Use JPEG, PNG, WEBP or GIF.',
            ]);
        }

        // finfo can be fooled by a forged header; make sure it decodes as an image.
        if (@getimagesize($tmp) === false) {
            throw new ApiException('The uploaded image is invalid.', 422, [
                'image' => 'The file is not a readable image.',
            ]);
        }

        $directory = (string) $uploads['dir'];
        if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
            throw new RuntimeException('Upload directory is not writable.');
        }

        $filename = bin2hex(random_bytes(16)) . '.' . $uploads['mime_types'][$mime];

        if (!move_uploaded_file($tmp, $directory . DIRECTORY_SEPARATOR . $filename)) {
            throw new RuntimeException('Could not store the uploaded image.');
        }

        return rtrim((string) $uploads['url_prefix'], '/') . '/' . $filename;
    }

    public static function delete(?string $url): void
    {
        $path = self::absolutePath($url);

        if ($path !== null && is_file($path)) {
            @unlink($path);
        }
    }

    /** Resolve a stored URL to a real path inside the upload directory. */
    public static function absolutePath(?string $url): ?string
    {
        if ($url === null || $url === '') {
            return null;
        }

        $directory = realpath((string) Config::get('uploads.dir'));
        if ($directory === false) {
            return null;
        }

        $name = basename((string) parse_url($url, PHP_URL_PATH));
        if ($name === '' || $name === '.' || $name === '..') {
            return null;
        }

        $candidate = $directory . DIRECTORY_SEPARATOR . $name;
        $real = realpath($candidate);

        if ($real === false || !is_file($real)) {
            return null;
        }

        // Defence in depth against path traversal via symlinks.
        if (!str_starts_with($real, $directory . DIRECTORY_SEPARATOR)) {
            return null;
        }

        return $real;
    }

    public static function mimeType(string $absolutePath): string
    {
        return (new finfo(FILEINFO_MIME_TYPE))->file($absolutePath) ?: 'application/octet-stream';
    }
}
