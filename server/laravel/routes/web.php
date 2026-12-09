<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => [
    'service' => 'brewly-pushee-laravel',
    'routes' => ['POST /webhook (pushee/laravel)', 'POST /identity-hash'],
]);
