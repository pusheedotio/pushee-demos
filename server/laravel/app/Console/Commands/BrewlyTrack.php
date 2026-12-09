<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Support\Brewly;
use Pushee\Laravel\Facades\Pushee;

class BrewlyTrack extends BrewlyCommand
{
    protected $signature = 'brewly:track {external_id : e.g. user_1002}';

    protected $description = 'Record a server-side order_placed event';

    protected function brewly(): void
    {
        $externalId = $this->argument('external_id');
        $products = Brewly::data()['products'];
        $items = [$products[1], $products[5]]; // a flat white and a croissant
        $total = round(array_sum(array_column($items, 'price')), 2);
        $orderId = 'ord_'.now()->format('Ymd_His');

        $result = Pushee::events()->record([[
            'name' => 'order_placed',
            'external_id' => $externalId,
            'properties' => ['order_id' => $orderId, 'total' => $total, 'items' => count($items)],
            'value' => $total,
        ]]);

        $this->info("recorded {$result['recorded']} order_placed event for {$externalId} ({$orderId}, EUR {$total})");
    }
}
