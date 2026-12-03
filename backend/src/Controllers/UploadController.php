<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Support\ImageUploader;

/**
 * Streams stored computer images. Uploads live outside the document root, so
 * they can never be executed as scripts.
 */
final class UploadController extends Controller
{
    public function computerImage(Request $request): void
    {
        $path = ImageUploader::absolutePath('/uploads/computers/' . $request->param('file'));

        if ($path === null) {
            $this->notFound('Image');
        }

        Response::file($path, ImageUploader::mimeType($path));
    }
}
