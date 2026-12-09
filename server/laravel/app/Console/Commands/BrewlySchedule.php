<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Support\Brewly;
use Pushee\Laravel\Facades\Pushee;
use Pushee\Laravel\PusheeMessage;

class BrewlySchedule extends BrewlyCommand
{
    protected $signature = 'brewly:schedule';

    protected $description = 'Schedule the happy-hour campaign for tomorrow 15:00 (each subscriber\'s local time)';

    protected function brewly(): void
    {
        $campaign = Brewly::data()['campaigns'][0]; // Happy hour, for "Gold members"
        $segment = Brewly::segment($campaign['segment']);
        $tomorrow = now('UTC')->addDay()->toDateString();

        $notification = Pushee::send(
            PusheeMessage::create($campaign['title'], $campaign['body'])
                ->url($campaign['url'], key: 'url')
                ->toSegment($segment['id'])
                ->sendAtLocalTime('15:00', $tomorrow),
            idempotencyKey: "happy-hour-{$tomorrow}",
        );

        $this->info("scheduled {$notification['id']} ({$notification['status']}) for {$tomorrow} 15:00 local time to \"{$segment['name']}\"");
    }
}
