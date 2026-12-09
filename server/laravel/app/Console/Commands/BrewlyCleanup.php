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

        foreach ($users as $user) {
            foreach (Pushee::emailContacts()->list(['email' => $user->email]) as $contact) {
                Pushee::emailContacts()->delete($contact['id']);
            }

            try {
                Pushee::users()->updateAliases($user->external_id, ['email' => null]);
            } catch (NotFoundException) {
                // never seeded
            }

            // Devices and their tags stay: they belong to the apps (a signed-in demo app sets the same tags).
            $this->line("user      {$user->external_id}: email contact and alias removed");
        }
    }
}
