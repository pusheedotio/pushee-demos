<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use Pushee\Laravel\Facades\Pushee;

class BrewlyIdentityHash extends BrewlyCommand
{
    protected $signature = 'brewly:identity-hash {external_id : e.g. user_1001}';

    protected $description = 'Print the identity-verification hash (needs PUSHEE_IDENTITY_SECRET)';

    protected function brewly(): void
    {
        $this->line(Pushee::identityHash($this->argument('external_id')));
    }
}
