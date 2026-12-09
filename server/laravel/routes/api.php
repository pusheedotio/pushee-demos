<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Pushee\Laravel\Facades\Pushee;

/*
 * The identity-verification hash for the mobile demos: {"external_id": "user_1001"} -> {"hash": "..."}.
 * Demo only: a real server hands out the hash for the signed-in user alone, behind its auth.
 */
Route::post('/identity-hash', function (Request $request) {
    $data = $request->validate(['external_id' => ['required', 'string', 'max:255']]);

    return ['hash' => Pushee::identityHash($data['external_id'])];
});
