<?php

namespace App\Console\Commands;

use App\Services\TaskAnalyticsService;
use Illuminate\Console\Command;

class ExplainTaskQueriesCommand extends Command
{
    protected $signature = 'tasks:explain-queries {--user=1 : Sample user ID for user-scoped query}';

    protected $description = 'Run EXPLAIN analysis on the three optimized task SQL queries';

    public function handle(TaskAnalyticsService $analytics): int
    {
        $userId = (int) $this->option('user');
        $analyses = $analytics->explainQueries($userId);

        foreach ($analyses as $name => $result) {
            $this->info("=== {$name} ({$result['driver']}) ===");
            $this->line($result['sql']);
            $this->newLine();

            $rows = array_map(fn (object $row): array => (array) $row, $result['plan']);
            if ($rows !== []) {
                $this->table(array_keys($rows[0]), $rows);
            } else {
                $this->warn('No EXPLAIN rows returned.');
            }
            $this->newLine();
        }

        return self::SUCCESS;
    }
}
