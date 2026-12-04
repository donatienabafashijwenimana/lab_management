<?php

declare(strict_types=1);

namespace App\Support;

use App\Core\ApiException;
use App\Core\Config;
use PHPMailer\PHPMailer\PHPMailer;

final class PasswordResetMailer
{
    public function assertConfigured(): void
    {
        $from = (string) Config::get('password_reset.mail_from', '');
        $host = (string) Config::get('password_reset.mail_host', '');
        $username = (string) Config::get('password_reset.mail_username', '');
        $password = (string) Config::get('password_reset.mail_password', '');
        $port = (int) Config::get('password_reset.mail_port', 0);
        $encryption = (string) Config::get('password_reset.mail_encryption', '');
        $appUrl = (string) Config::get('password_reset.app_url', '');
        $url = parse_url($appUrl);

        if (filter_var($from, FILTER_VALIDATE_EMAIL) === false
            || trim($host) === ''
            || strpbrk($host, "\r\n") !== false
            || trim($username) === ''
            || $password === ''
            || $port < 1
            || $port > 65535
            || !in_array($encryption, ['tls', 'ssl'], true)
            || $url === false
            || !in_array($url['scheme'] ?? '', ['http', 'https'], true)
            || empty($url['host'])
            || isset($url['user'])
            || isset($url['pass'])
            || isset($url['query'])
            || isset($url['fragment'])
            || !class_exists(PHPMailer::class)) {
            throw new ApiException('Password reset email is not configured on this server.', 503);
        }
    }

    public function send(string $email, string $name, string $token): bool
    {
        $this->assertConfigured();

        $from = (string) Config::get('password_reset.mail_from');
        $fromName = str_replace(["\r", "\n"], '', (string) Config::get('password_reset.mail_from_name'));
        $appUrl = (string) Config::get('password_reset.app_url');
        $encryption = (string) Config::get('password_reset.mail_encryption');
        $resetUrl = $appUrl . '/reset-password?token=' . rawurlencode($token);
        $subject = 'Reset your RP Karongi Lab password';
        $message = sprintf(
            "Hello %s,\n\nWe received a request to reset the password for your account.\n"
            . "Use this link within one hour to choose a new password:\n%s\n\n"
            . "If you did not request a reset, you can ignore this email.\n",
            $name,
            $resetUrl
        );
        $mailer = new PHPMailer(true);
        $mailer->isSMTP();
        $mailer->Host = (string) Config::get('password_reset.mail_host');
        $mailer->SMTPAuth = true;
        $mailer->Username = (string) Config::get('password_reset.mail_username');
        $mailer->Password = (string) Config::get('password_reset.mail_password');
        $mailer->SMTPSecure = $encryption === 'ssl'
            ? PHPMailer::ENCRYPTION_SMTPS
            : PHPMailer::ENCRYPTION_STARTTLS;
        $mailer->Port = (int) Config::get('password_reset.mail_port');
        $mailer->Timeout = 15;
        $mailer->CharSet = PHPMailer::CHARSET_UTF8;
        $mailer->setFrom($from, $fromName);
        $mailer->addAddress($email, $name);
        $mailer->Subject = $subject;
        $mailer->Body = $message;
        $mailer->isHTML(false);

        return $mailer->send();
    }
}
