<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\Brewly;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * The 5 Brewly dummy users, keyed by their external id.
     */
    public function run(): void
    {
        foreach (Brewly::data()['users'] as $user) {
            User::updateOrCreate(['external_id' => $user['external_id']], [
                'name' => $user['name'],
                'email' => $user['email'],
                'phone' => $user['phone'],
                'language' => $user['language'],
                'tags' => $user['tags'],
                'password' => Str::random(32),
            ]);
        }
    }
}
