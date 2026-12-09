<?php

declare(strict_types=1);

/*
 * Brewly webhook receiver, a router script for PHP's built-in server:
 *
 *   php -S 0.0.0.0:8787 webhook.php      (or: php brewly.php webhooks)
 *
 *   POST /webhook        verifies Pushee-Signature with the SDK and logs the event
 *   POST /identity-hash  {"external_id": "user_1001"} -> {"hash": "..."} for the mobile demos
 */

require __DIR__.'/bootstrap.php';

use Pushee\Exceptions\WebhookSignatureException;
use Pushee\Identity;
use Pushee\Webhook;

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = rtrim(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/', '/') ?: '/';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');

if ($method === 'OPTIONS') {
    http_response_code(204);

    return;
}

match ([$method, $path]) {
    ['POST', '/webhook'], ['POST', '/'] => handle_webhook(),
    ['POST', '/identity-hash'] => handle_identity_hash(),
    ['GET', '/'] => respond(200, ['service' => 'brewly-webhooks', 'routes' => ['POST /webhook', 'POST /identity-hash']]),
    default => respond(404, ['message' => 'Not found.']),
};

function handle_webhook(): void
{
    $secret = env('PUSHEE_WEBHOOK_SECRET');

    if ($secret === null) {
        log_line('refused: PUSHEE_WEBHOOK_SECRET is not set');
        respond(500, ['message' => 'PUSHEE_WEBHOOK_SECRET is not set.']);

        return;
    }

    // The raw body, exactly as sent: the signature covers these bytes.
    $body = (string) file_get_contents('php://input');

    try {
        $event = Webhook::constructEvent($body, $_SERVER['HTTP_PUSHEE_SIGNATURE'] ?? null, $secret);
    } catch (WebhookSignatureException $e) {
        log_line('refused: '.$e->getMessage());
        respond(400, ['message' => 'Invalid signature.']);

        return;
    }

    // A real app would skip event ids it has seen and queue the work; Pushee waits 10 s at most.
    log_line(sprintf('%s %s %s', $event['type'], $event['id'] ?? '-', json_encode($event['data'] ?? new stdClass, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)));
    http_response_code(204);
}

function handle_identity_hash(): void
{
    $input = json_decode((string) file_get_contents('php://input'), true);
    $externalId = is_array($input) && is_string($input['external_id'] ?? null) ? $input['external_id'] : '';

    if ($externalId === '') {
        respond(422, ['message' => 'Send {"external_id": "..."}.']);

        return;
    }

    $secret = env('PUSHEE_IDENTITY_SECRET');

    if ($secret === null) {
        respond(500, ['message' => 'PUSHEE_IDENTITY_SECRET is not set.']);

        return;
    }

    // Demo only: a real server hands out the hash for the signed-in user alone.
    log_line("identity hash for {$externalId}");
    respond(200, ['hash' => Identity::hash($externalId, $secret)]);
}

/**
 * @param  array<string, mixed>  $body
 */
function respond(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
}

function log_line(string $text): void
{
    file_put_contents('php://stderr', '['.date('H:i:s')."] {$text}\n");
}
