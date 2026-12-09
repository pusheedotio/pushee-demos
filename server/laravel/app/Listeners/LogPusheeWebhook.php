<?php

namespace App\Listeners;

use Illuminate\Support\Facades\Log;
use Pushee\Laravel\Events\PusheeWebhookReceived;

/**
 * Logs every verified webhook event the package's route dispatches (storage/logs/laravel.log).
 * Discovered automatically from the type hint. Queue slow work: Pushee waits 10 seconds at most.
 */
class LogPusheeWebhook
{
    public function handle(PusheeWebhookReceived $received): void
    {
        $event = $received->event;

        Log::info("Pushee webhook {$event['type']} {$event['id']}", ['data' => $event['data'] ?? []]);
    }
}
