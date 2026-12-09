<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Models\User;
use App\Support\Brewly;
use Pushee\Laravel\Facades\Pushee;
use Pushee\Laravel\PusheeMessage;

class BrewlySendTemplate extends BrewlyCommand
{
    protected $signature = 'brewly:send-template {product_id=prod_beans_ethiopia}';

    protected $description = 'Send the "Back in stock" template with variables to the dummy users';

    protected function brewly(): void
    {
        $product = Brewly::find('products', 'id', $this->argument('product_id'));
        $template = Brewly::find('templates', 'name', 'Back in stock');
        $saved = Brewly::template($template['name']);
        $variables = ['product' => $product['name'], 'product_id' => $product['id']];

        // Content from the saved template; the title and link sent here replace its merge-tag defaults.
        $notification = Pushee::send(
            PusheeMessage::create(Brewly::render($template['title'], $variables))
                ->template($saved['id'])
                ->url(Brewly::render($template['url'], $variables), key: 'url')
                ->toExternalIds(User::pluck('external_id')->all())
        );

        $this->info("sent {$notification['id']} ({$notification['status']}) from template \"{$saved['name']}\" for {$product['name']}");
    }
}
