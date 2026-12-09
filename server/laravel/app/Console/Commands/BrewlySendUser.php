<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Models\User;
use App\Notifications\OrderReady;

class BrewlySendUser extends BrewlyCommand
{
    protected $signature = 'brewly:send-user {external_id : e.g. user_1001}';

    protected $description = 'Send an "order ready" push to one user (OrderReady notification, pushee channel)';

    protected function brewly(): void
    {
        $user = User::where('external_id', $this->argument('external_id'))->first()
            ?? throw new \InvalidArgumentException("No user {$this->argument('external_id')}: run `php artisan db:seed` first.");

        $orderId = 'ord_'.now()->format('Ymd_His');
        $user->notify(new OrderReady($orderId));

        $this->info("OrderReady ({$orderId}) sent to {$user->external_id} ({$user->name})");
    }
}
