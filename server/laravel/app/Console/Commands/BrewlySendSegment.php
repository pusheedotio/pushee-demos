<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Support\Brewly;
use Pushee\Laravel\Facades\Pushee;
use Pushee\Laravel\PusheeMessage;

class BrewlySendSegment extends BrewlyCommand
{
    protected $signature = 'brewly:send-segment {segment* : segment name, e.g. "Gold members"}';

    protected $description = 'Send the matching campaign from the dummy data to a segment';

    protected function brewly(): void
    {
        $campaign = Brewly::find('campaigns', 'segment', implode(' ', $this->argument('segment')));
        $segment = Brewly::segment($campaign['segment']);

        $notification = Pushee::send(
            PusheeMessage::create($campaign['title'], $campaign['body'])
                ->url($campaign['url'], key: 'url')
                ->toSegment($segment['id'])
        );

        $this->info("sent {$notification['id']} ({$notification['status']}) to segment \"{$segment['name']}\": \"{$campaign['title']}\"");
    }
}
