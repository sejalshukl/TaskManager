<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskApiTest extends TestCase
{
    use RefreshDatabase;

    private function authHeadersFor(User $user): array
    {
        $token = auth('api')->login($user);

        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_health_endpoint_returns_ok_without_authentication(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJson([
                'status' => 'ok',
                'service' => 'task-manager-api',
            ]);
    }

    public function test_unauthenticated_requests_to_tasks_are_rejected(): void
    {
        $this->getJson('/api/tasks')->assertUnauthorized();
        $this->postJson('/api/tasks', ['title' => 'Blocked'])->assertUnauthorized();
    }

    public function test_lists_tasks_with_pagination_and_status_counts(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        Task::factory()->count(6)->create(['user_id' => $user->id, 'status' => 'pending']);
        Task::factory()->count(4)->create(['user_id' => $user->id, 'status' => 'in_progress']);
        Task::factory()->count(3)->create(['user_id' => $user->id, 'status' => 'completed']);
        Task::factory()->count(5)->create(['user_id' => $otherUser->id, 'status' => 'pending']);

        $response = $this->withHeaders($this->authHeadersFor($user))
            ->getJson('/api/tasks?per_page=5&page=2');

        $response->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.per_page', 5)
            ->assertJsonPath('meta.total', 13)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.counts.total', 13)
            ->assertJsonPath('meta.counts.pending', 6)
            ->assertJsonPath('meta.counts.in_progress', 4)
            ->assertJsonPath('meta.counts.completed', 3);
    }

    public function test_filters_and_sorts_tasks(): void
    {
        $user = User::factory()->create();

        Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Alpha API Setup',
            'description' => 'Configure MySQL schema',
            'status' => 'pending',
            'priority' => 'high',
            'due_date' => '2026-12-20',
        ]);
        Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Beta UI Polish',
            'description' => 'React dashboard filters',
            'status' => 'completed',
            'priority' => 'low',
            'due_date' => '2026-12-25',
        ]);
        Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Gamma Audit',
            'description' => 'MySQL query check',
            'status' => 'pending',
            'priority' => 'medium',
            'due_date' => '2026-12-22',
        ]);

        $headers = $this->authHeadersFor($user);

        $this->withHeaders($headers)
            ->getJson('/api/tasks?status=pending&search=MySQL&sort_by=due_date&sort_dir=asc')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.title', 'Alpha API Setup')
            ->assertJsonPath('data.1.title', 'Gamma Audit');

        $this->withHeaders($headers)
            ->getJson('/api/tasks?priority=high')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Alpha API Setup');
    }

    public function test_creates_validates_updates_and_deletes_a_task(): void
    {
        $user = User::factory()->create();
        $headers = $this->authHeadersFor($user);

        $this->withHeaders($headers)
            ->postJson('/api/tasks', [
                'title' => '',
                'status' => 'invalid_status',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['title', 'status']);

        $createResponse = $this->withHeaders($headers)
            ->postJson('/api/tasks', [
                'title' => 'Write Phase 2 API tests',
                'description' => 'Verify authenticated CRUD flow end-to-end',
                'priority' => 'high',
                'due_date' => '2026-12-30',
            ]);

        $createResponse->assertCreated()
            ->assertJsonPath('data.title', 'Write Phase 2 API tests')
            ->assertJsonPath('data.user_id', $user->id)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.priority', 'high')
            ->assertJsonPath('data.completed_at', null);

        $taskId = $createResponse->json('data.id');

        $this->withHeaders($headers)
            ->getJson("/api/tasks/{$taskId}")
            ->assertOk()
            ->assertJsonPath('data.id', $taskId);

        $updateResponse = $this->withHeaders($headers)
            ->patchJson("/api/tasks/{$taskId}", [
                'status' => 'completed',
            ]);

        $updateResponse->assertOk()
            ->assertJsonPath('data.status', 'completed');
        $this->assertNotNull($updateResponse->json('data.completed_at'));

        $this->withHeaders($headers)
            ->patchJson("/api/tasks/{$taskId}", [
                'status' => 'in_progress',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.completed_at', null);

        $this->withHeaders($headers)
            ->deleteJson("/api/tasks/{$taskId}")
            ->assertOk()
            ->assertJson(['message' => 'Task deleted successfully.']);

        $this->withHeaders($headers)
            ->getJson("/api/tasks/{$taskId}")
            ->assertNotFound();
    }

    public function test_regular_user_cannot_access_other_users_task_but_admin_can(): void
    {
        $owner = User::factory()->create(['role' => User::ROLE_USER]);
        $otherUser = User::factory()->create(['role' => User::ROLE_USER]);
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

        $task = Task::factory()->create(['user_id' => $owner->id]);

        $otherHeaders = $this->authHeadersFor($otherUser);
        $this->withHeaders($otherHeaders)->getJson("/api/tasks/{$task->id}")->assertForbidden();
        $this->withHeaders($otherHeaders)->patchJson("/api/tasks/{$task->id}", ['title' => 'Hijack'])->assertForbidden();
        $this->withHeaders($otherHeaders)->deleteJson("/api/tasks/{$task->id}")->assertForbidden();

        $adminHeaders = $this->authHeadersFor($admin);
        $this->withHeaders($adminHeaders)->getJson("/api/tasks/{$task->id}")->assertOk();
        $this->withHeaders($adminHeaders)->getJson('/api/tasks')->assertOk()->assertJsonCount(1, 'data');
    }
}
