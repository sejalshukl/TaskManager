<?php

namespace Database\Seeders;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;

class TaskSeeder extends Seeder
{
    /**
     * Seed realistic sample tasks assigned across Admin and Standard users.
     */
    public function run(): void
    {
        $admin = User::query()->where('role', User::ROLE_ADMIN)->first()
            ?? User::factory()->create(['role' => User::ROLE_ADMIN]);

        $regularUser = User::query()->where('role', User::ROLE_USER)->first()
            ?? User::factory()->create(['role' => User::ROLE_USER]);

        $samples = [
            [
                'user_id' => $admin->id,
                'title' => 'Set up Laravel MySQL schema',
                'description' => 'Configure task_manager database credentials and verify initial migrations.',
                'status' => 'completed',
                'priority' => 'high',
                'due_date' => now()->subDays(2)->format('Y-m-d'),
                'completed_at' => now()->subDay(),
            ],
            [
                'user_id' => $regularUser->id,
                'title' => 'Build RESTful Task CRUD endpoints',
                'description' => 'Implement index, store, show, update, and destroy routes with validation.',
                'status' => 'in_progress',
                'priority' => 'high',
                'due_date' => now()->addDay()->format('Y-m-d'),
                'completed_at' => null,
            ],
            [
                'user_id' => $regularUser->id,
                'title' => 'Add filtering and pagination in React',
                'description' => 'Support search, status, priority filters, and page navigation controls.',
                'status' => 'pending',
                'priority' => 'medium',
                'due_date' => now()->addDays(3)->format('Y-m-d'),
                'completed_at' => null,
            ],
            [
                'user_id' => $admin->id,
                'title' => 'Audit JWT role protection rules',
                'description' => 'Ensure admin endpoints enforce role middleware and standard users only view owned tasks.',
                'status' => 'pending',
                'priority' => 'high',
                'due_date' => now()->addDays(4)->format('Y-m-d'),
                'completed_at' => null,
            ],
        ];

        foreach ($samples as $sample) {
            Task::query()->firstOrCreate(['title' => $sample['title']], $sample);
        }

        if (Task::query()->count() < 18) {
            $missing = 18 - Task::query()->count();
            Task::factory()
                ->count($missing)
                ->sequence(
                    ['user_id' => $regularUser->id],
                    ['user_id' => $admin->id]
                )
                ->create();
        }
    }
}
