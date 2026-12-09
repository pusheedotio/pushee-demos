<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Foundation\Console\ServeCommand;

class BrewlyWebhooks extends Command
{
    protected $signature = 'brewly:webhooks {--host=0.0.0.0} {--port=8787}';

    protected $description = 'Serve the app on :8787: POST /webhook (verified by pushee/laravel) and POST /identity-hash';

    public function handle(): int
    {
        if (! config('pushee.webhooks.path')) {
            $this->warn('PUSHEE_WEBHOOK_PATH is empty: the package registers no webhook route.');
        }

        // `serve` starts a child PHP server that only inherits allow-listed variables, so keys set in the
        // environment (instead of .env) would be lost: pass every PUSHEE_* variable through.
        ServeCommand::$passthroughVariables = array_values(array_unique([
            ...ServeCommand::$passthroughVariables,
            ...array_filter(array_keys(getenv()), fn (string $key): bool => str_starts_with($key, 'PUSHEE_')),
        ]));

        $this->info('Events are logged to storage/logs/laravel.log (tail -f it, or `php artisan pail`).');

        return $this->call('serve', ['--host' => $this->option('host'), '--port' => $this->option('port')]);
    }
}
