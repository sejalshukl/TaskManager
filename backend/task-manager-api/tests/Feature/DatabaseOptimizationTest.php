<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use App\Services\TaskAnalyticsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseOptimizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_normalized_roles_relationships_and_indexes_exist(): void
    {
        $this->assertTrue(Schema::hasTable('roles'));
        $this->assertTrue(Schema::hasColumns('users', ['id', 'role_id', 'role']));
        $this->assertTrue(Schema::hasColumns('tasks', ['id', 'user_id', 'status', 'priority', 'due_date', 'completed_at']));

        $taskIndexes = collect(Schema::getIndexes('tasks'))->pluck('name');
        $this->assertTrue($taskIndexes->contains('tasks_user_status_created_idx'));
        $this->assertTrue($taskIndexes->contains('tasks_user_priority_due_idx'));
        $this->assertTrue($taskIndexes->contains('tasks_status_due_idx'));
        $this->assertTrue($taskIndexes->contains('tasks_completed_at_idx'));

        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $this->assertNotNull($admin->roleRelation);
        $this->assertEquals(Role::SLUG_ADMIN, $admin->roleRelation->slug);
        $this->assertTrue($user->roleRelation->users->contains($user));

        $task = Task::factory()->create(['user_id' => $user->id]);
        $this->assertTrue($user->tasks->contains($task));
        $this->assertEquals($user->id, $task->user->id);
    }

    public function test_three_optimized_queries_and_explain_analysis_run_cleanly(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Overdue Pending Task',
            'status' => 'pending',
            'priority' => 'high',
            'due_date' => '2026-12-01',
        ]);
        Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Upcoming Pending Task',
            'status' => 'pending',
            'priority' => 'medium',
            'due_date' => '2026-12-28',
        ]);
        Task::factory()->create([
            'user_id' => $admin->id,
            'title' => 'Completed Admin Task',
            'status' => 'completed',
            'priority' => 'low',
            'due_date' => '2026-12-05',
            'completed_at' => now(),
        ]);

        /** @var TaskAnalyticsService $service */
        $service = app(TaskAnalyticsService::class);

        $activeTasks = $service->userActiveTasks($user->id, 'pending', 10);
        $this->assertCount(2, $activeTasks);

        $workload = collect($service->roleWorkloadSummary())->keyBy('role_slug');
        $this->assertEquals(1, (int) $workload['admin']->total_tasks);
        $this->assertEquals(1, (int) $workload['admin']->completed_tasks);
        $this->assertEquals(2, (int) $workload['user']->total_tasks);
        $this->assertEquals(2, (int) $workload['user']->pending_tasks);

        $overdue = $service->overdueActionQueue('2026-12-18', 10);
        $this->assertCount(1, $overdue);
        $this->assertEquals('Overdue Pending Task', $overdue[0]->title);

        $explains = $service->explainQueries($user->id, '2026-12-18');
        $this->assertArrayHasKey('user_active_tasks', $explains);
        $this->assertArrayHasKey('role_workload_summary', $explains);
        $this->assertArrayHasKey('overdue_action_queue', $explains);
        $this->assertNotEmpty($explains['user_active_tasks']['plan']);

        $this->artisan('tasks:explain-queries', ['--user' => $user->id])
            ->assertExitCode(0);
    }

    public function test_admin_analytics_endpoint_returns_workload_and_overdue_queue(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        Task::factory()->create([
            'user_id' => $admin->id,
            'status' => 'in_progress',
            'due_date' => now()->subDays(3)->format('Y-m-d'),
        ]);

        $token = auth('api')->login($admin);

        $this->withToken($token)
            ->getJson('/api/admin/analytics')
            ->assertOk()
            ->assertJsonStructure([
                'role_workload',
                'overdue_queue',
            ]);
    }
}
