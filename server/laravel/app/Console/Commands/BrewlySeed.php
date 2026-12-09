<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Models\User;
use App\Support\Brewly;
use Database\Seeders\DatabaseSeeder;
use Pushee\Laravel\Facades\Pushee;

class BrewlySeed extends BrewlyCommand
{
    protected $signature = 'brewly:seed';

    protected $description = 'Upsert the 5 dummy users with their tags, create the 3 segments and 2 templates';

    protected function brewly(): void
    {
        // The local users first (same as `php artisan db:seed`), then Pushee.
        $this->callSilently('db:seed', ['--class' => DatabaseSeeder::class, '--force' => true]);
        $users = User::orderBy('external_id')->get();

        // Push devices register themselves from the apps (there is no REST call to create one), so
        // upserting a user means: tag its devices, store an alias and an email contact.
        $lookup = Pushee::subscribers()->lookup($users->pluck('external_id')->all());
        $devices = collect($lookup['data'] ?? [])->pluck('subscribers', 'external_id');

        foreach ($users as $user) {
            Pushee::users()->updateAliases($user->external_id, ['brewly_email' => $user->email]);

            Pushee::emailContacts()->create([
                'email' => $user->email,
                'name' => $user->name,
                'external_id' => $user->external_id,
                'language' => $user->language,
                'fields' => $user->tags,
                'consent_source' => 'brewly_demo',
                'confirmed' => true,
            ]);

            foreach ($devices[$user->external_id] ?? [] as $device) {
                Pushee::subscribers()->updateTags($device['id'], $user->tags);
            }

            $this->line(sprintf('user      %s (%s): alias + email contact, tags on %d device(s)', $user->external_id, $user->name, count($devices[$user->external_id] ?? [])));
        }

        if (($lookup['missing'] ?? []) !== []) {
            $this->warn('          no devices yet for '.implode(', ', $lookup['missing']).': sign in as them in a mobile demo, then seed again');
        }

        $segments = collect(Pushee::segments()->list())->keyBy(fn (array $s) => strtolower($s['name']));

        foreach (Brewly::data()['segments'] as $segment) {
            if ($segments->has(strtolower($segment['name']))) {
                $this->line("segment   {$segment['name']}: exists, skipped");

                continue;
            }

            $created = Pushee::segments()->create(['name' => $segment['name'], 'definition' => Brewly::segmentDefinition($segment)]);
            $this->line("segment   {$segment['name']}: created {$created['id']}");
        }

        $templates = collect(Pushee::templates()->list())->keyBy(fn (array $t) => strtolower($t['name']));

        foreach (Brewly::data()['templates'] as $template) {
            if ($templates->has(strtolower($template['name']))) {
                $this->line("template  {$template['name']}: exists, skipped");

                continue;
            }

            // The {{drink}}-style placeholders become merge tags that read the recipient's device tags.
            $created = Pushee::templates()->create([
                'name' => $template['name'],
                'title' => Brewly::toMergeTags($template['title']),
                'body' => Brewly::toMergeTags($template['body']),
                'data' => ['url' => Brewly::toMergeTags($template['url'])],
            ]);
            $this->line("template  {$template['name']}: created {$created['id']}");
        }
    }
}
