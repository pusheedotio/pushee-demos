<?php

namespace App\Console;

use Illuminate\Console\Command;
use Pushee\Exceptions\ApiException;
use Pushee\Exceptions\PusheeException;

/**
 * Runs a brewly:* command and turns Pushee and config errors into a readable message.
 */
abstract class BrewlyCommand extends Command
{
    abstract protected function brewly(): void;

    public function handle(): int
    {
        try {
            $this->brewly();

            return self::SUCCESS;
        } catch (ApiException $e) {
            $this->error(sprintf('Pushee answered %d (%s): %s', $e->status, class_basename($e), $e->getMessage()));

            if ($e->errors !== []) {
                $this->line(json_encode($e->errors, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            }
        } catch (PusheeException|\InvalidArgumentException|\RuntimeException $e) {
            $this->error($e->getMessage());
        }

        return self::FAILURE;
    }
}
