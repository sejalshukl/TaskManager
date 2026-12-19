<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiPriorityTest extends TestCase
{
    use RefreshDatabase;

    private function authHeaders(User $user): array
    {
        $token = auth('api')->login($user);

        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_returns_503_when_gemini_api_key_is_missing(): void
    {
        Config::set('services.gemini.api_key', '');
        $user = User::factory()->create();
        $task = Task::factory()->create(['user_id' => $user->id, 'priority' => 'low']);

        $this->withHeaders($this->authHeaders($user))
            ->postJson("/api/tasks/{$task->id}/ai-priority")
            ->assertStatus(503)
            ->assertJsonPath('message', 'GEMINI_API_KEY is not configured on the server.');
    }

    public function test_generates_parses_and_applies_gemini_priority_suggestion(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.gemini.model', 'gemini-2.5-flash');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                [
                                    'text' => json_encode([
                                        'suggested_priority' => 'high',
                                        'reason' => 'Due tomorrow and blocks production release.',
                                        'confidence' => 0.93,
                                    ]),
                                ],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $task = Task::factory()->create([
            'user_id' => $user->id,
            'title' => 'Fix checkout SSL error',
            'priority' => 'low',
        ]);

        $headers = $this->authHeaders($user);

        // Step 1: Preview suggestion without mutating task yet
        $suggestResponse = $this->withHeaders($headers)
            ->postJson("/api/tasks/{$task->id}/ai-priority");

        $suggestResponse->assertOk()
            ->assertJsonPath('applied', false)
            ->assertJsonPath('suggestion.suggested_priority', 'high')
            ->assertJsonPath('suggestion.confidence', 0.93)
            ->assertJsonPath('task.priority', 'low');

        // Step 2: Explicitly apply suggestion to task
        $this->withHeaders($headers)
            ->postJson("/api/tasks/{$task->id}/ai-priority/apply", [
                'priority' => $suggestResponse->json('suggestion.suggested_priority'),
            ])
            ->assertOk()
            ->assertJsonPath('data.priority', 'high');

        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'priority' => 'high',
        ]);
    }

    public function test_parses_fenced_json_and_auto_applies_when_apply_flag_is_true(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                [
                                    'text' => "```json\n{\"suggested_priority\":\"medium\",\"reason\":\"Scheduled for next week.\",\"confidence\":0.81}\n```",
                                ],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $task = Task::factory()->create(['user_id' => $user->id, 'priority' => 'low']);

        $this->withHeaders($this->authHeaders($user))
            ->postJson("/api/tasks/{$task->id}/ai-priority", ['apply' => true])
            ->assertOk()
            ->assertJsonPath('applied', true)
            ->assertJsonPath('task.priority', 'medium');

        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'priority' => 'medium',
        ]);
    }

    public function test_rejects_invalid_ai_output_and_enforces_task_ownership(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => '{"suggested_priority":"critical_invalid","reason":"Bad enum"}'],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $task = Task::factory()->create(['user_id' => $owner->id, 'priority' => 'low']);

        // Other user cannot trigger AI suggestion on owner's task
        $this->withHeaders($this->authHeaders($otherUser))
            ->postJson("/api/tasks/{$task->id}/ai-priority")
            ->assertForbidden();

        auth('api')->forgetUser();
        auth('api')->unsetToken();

        // Owner receives 502 on invalid Gemini payload and DB remains untouched
        $this->withHeaders($this->authHeaders($owner))
            ->postJson("/api/tasks/{$task->id}/ai-priority")
            ->assertStatus(502);

        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'priority' => 'low',
        ]);
    }

    public function test_batch_ai_priority_suggestions_apply_only_to_accessible_tasks(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');

        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $taskA = Task::factory()->create(['user_id' => $user->id, 'priority' => 'low']);
        $taskB = Task::factory()->create(['user_id' => $user->id, 'priority' => 'low']);
        $foreignTask = Task::factory()->create(['user_id' => $otherUser->id, 'priority' => 'low']);

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                [
                                    'text' => json_encode([
                                        'suggestions' => [
                                            ['task_id' => $taskA->id, 'suggested_priority' => 'high', 'reason' => 'Urgent', 'confidence' => 0.9],
                                            ['task_id' => $taskB->id, 'suggested_priority' => 'medium', 'reason' => 'Normal', 'confidence' => 0.78],
                                            ['task_id' => $foreignTask->id, 'suggested_priority' => 'high', 'reason' => 'Should be ignored', 'confidence' => 0.99],
                                        ],
                                    ]),
                                ],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $response = $this->withHeaders($this->authHeaders($user))
            ->postJson('/api/tasks/ai-priority/batch', [
                'task_ids' => [$taskA->id, $taskB->id, $foreignTask->id],
                'apply' => true,
            ]);

        $response->assertOk()
            ->assertJsonPath('applied_count', 2)
            ->assertJsonCount(2, 'suggestions');

        $this->assertDatabaseHas('tasks', ['id' => $taskA->id, 'priority' => 'high']);
        $this->assertDatabaseHas('tasks', ['id' => $taskB->id, 'priority' => 'medium']);
        $this->assertDatabaseHas('tasks', ['id' => $foreignTask->id, 'priority' => 'low']);
    }
}
