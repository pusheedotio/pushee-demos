<?php

namespace App\Console\Commands;

use App\Console\BrewlyCommand;
use Pushee\Laravel\Facades\Pushee;

class BrewlyList extends BrewlyCommand
{
    protected $signature = 'brewly:list {--pages=2 : how many pages of 10 to fetch}';

    protected $description = 'List recent notifications with delivery / open stats, using pagination';

    protected function brewly(): void
    {
        $page = Pushee::notifications()->list(['limit' => 10]);
        $pages = max(1, (int) $this->option('pages'));
        $rows = [];

        for ($n = 1; ; $n++) {
            foreach ($page as $item) {
                $rows[] = [
                    $item['id'], $item['status'], $item['created_at'], $item['recipient_count'] ?? '-',
                    $item['sent_count'] ?? 0, $item['received_count'] ?? 0, $item['opened_count'] ?? 0, $item['clicked_count'] ?? 0,
                    $item['title'] ?? '',
                ];
            }

            if (! $page->hasMore() || $n >= $pages) {
                break;
            }

            $page = $page->next(); // GET /notifications?cursor=<next_cursor>
        }

        $this->table(['ID', 'Status', 'Created', 'Recipients', 'Sent', 'Received', 'Opened', 'Clicked', 'Title'], $rows);
        $this->line($page->hasMore() ? "{$n} page(s) shown; more after cursor {$page->nextCursor} (raise --pages)." : "{$n} page(s) shown, last page reached.");
    }
}
