<?php

namespace App\Http\Controllers\API;

use App\Exceptions\AiConfigurationException;
use App\Exceptions\AiResponseException;
use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\User;
use App\Services\GeminiPriorityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TaskPriorityAiController extends Controller
{
    public function __construct(private readonly GeminiPriorityService $gemini) {}

    /**
     * Generate an AI priority suggestion for a single task (and optionally apply it).
     */
    public function suggest(Request $request, Task $task): JsonResponse
    {
        /** @var User $user */
        $user = auth('api')->user();
        if (! $task->isAccessibleBy($user)) {
            abort(403, 'You do not have permission to access this task.');
        }

        $validated = $request->validate([
            'apply' => ['sometimes', 'boolean'],
        ]);

        try {
            $suggestion = $this->gemini->suggestForTask($task);
        } catch (AiConfigurationException $e) {
            return response()->json(['message' => $e->getMessage()], 503);
        } catch (AiResponseException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        $applied = (bool) ($validated['apply'] ?? false);
        if ($applied) {
            $task->update(['priority' => $suggestion['suggested_priority']]);
            $task->refresh();
        }

        return response()->json([
            'suggestion' => $suggestion,
            'applied' => $applied,
            'task' => (new TaskResource($task->load('user:id,name,email')))->resolve(),
        ]);
    }

    /**
     * Explicitly apply a suggested priority to a task.
     */
    public function apply(Request $request, Task $task): JsonResponse
    {
        /** @var User $user */
        $user = auth('api')->user();
        if (! $task->isAccessibleBy($user)) {
            abort(403, 'You do not have permission to access this task.');
        }

        $validated = $request->validate([
            'priority' => ['required', 'string', Rule::in(Task::PRIORITIES)],
        ]);

        $task->update(['priority' => $validated['priority']]);

        return response()->json([
            'message' => 'Task priority updated from AI suggestion.',
            'data' => (new TaskResource($task->fresh()->load('user:id,name,email')))->resolve(),
        ]);
    }

    /**
     * Generate (and optionally apply) AI priority suggestions for multiple visible tasks.
     */
    public function suggestBatch(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = auth('api')->user();

        $validated = $request->validate([
            'task_ids' => ['required', 'array', 'min:1', 'max:25'],
            'task_ids.*' => ['integer', 'distinct'],
            'apply' => ['sometimes', 'boolean'],
        ]);

        $tasks = Task::query()
            ->visibleTo($user)
            ->whereIn('id', $validated['task_ids'])
            ->get();

        if ($tasks->isEmpty()) {
            return response()->json([
                'message' => 'No accessible tasks found for the given IDs.',
            ], 404);
        }

        try {
            $suggestions = $this->gemini->suggestForBatch($tasks);
        } catch (AiConfigurationException $e) {
            return response()->json(['message' => $e->getMessage()], 503);
        } catch (AiResponseException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        $appliedCount = 0;
        if ((bool) ($validated['apply'] ?? false)) {
            $byTaskId = $tasks->keyBy('id');
            DB::transaction(function () use ($suggestions, $byTaskId, &$appliedCount): void {
                foreach ($suggestions as $item) {
                    $task = $byTaskId->get($item['task_id']);
                    if ($task) {
                        $task->update(['priority' => $item['suggested_priority']]);
                        $appliedCount++;
                    }
                }
            });
        }

        $refreshed = Task::query()
            ->with('user:id,name,email')
            ->whereIn('id', $tasks->pluck('id'))
            ->get();

        return response()->json([
            'suggestions' => $suggestions,
            'applied_count' => $appliedCount,
            'tasks' => TaskResource::collection($refreshed)->resolve(),
        ]);
    }
}
