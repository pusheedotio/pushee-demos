<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use App\Models\User;
use App\Support\Brewly;
use Pushee\Exceptions\NotFoundException;
use Pushee\Laravel\Facades\Pushee;

class BrewlyCleanup extends BrewlyCommand
{
    protected $signature = 'brewly:cleanup';

    protected $description = 'Delete everything brewly:seed created in Pushee';

    protected function brewly(): void
    {
        $names = fn (string $collection) => array_map('strtolower', array_column(Brewly::data()[$collection], 'name'));

        foreach (Pushee::templates()->list() as $template) {
            if (in_array(strtolower($template['name']), $names('templates'), true)) {
                Pushee::templates()->delete($template['id']);
                $this->line("template  {$template['name']}: deleted");
            }
        }

        foreach (Pushee::segments()->list() as $segment) {
            if (in_array(strtolower($segment['name']), $names('segments'), true)) {
                Pushee::segments()->delete($segment['id']);
                $this->line("segment   {$segment['name']}: deleted");
            }
        }

        $users = User::all();
        $lookup = Pushee::subscribers()->lookup($users->pluck('external_id')->all());
        $devices = collect($lookup['data'] ?? [])->pluck('subscribers', 'external_id');

        foreach ($users as $user) {
            foreach (Pushee::emailContacts()->list(['email' => $user->email]) as $contact) {
                Pushee::emailContacts()->delete($contact['id']);
            }

            try {
                Pushee::users()->updateAliases($user->external_id, ['brewly_email' => null]);
            } catch (NotFoundException) {
                // never seeded
            }

            // The devices stay (they belong to the apps); only the seeded tags are removed.
            foreach ($devices[$user->external_id] ?? [] as $device) {
                Pushee::subscribers()->updateTags($device['id'], array_fill_keys(array_keys($user->tags), null));
            }

            $this->line("user      {$user->external_id}: email contact, alias and seeded tags removed");
        }
    }
}
