<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Http\Requests\SaveTaskRequest;
use App\Http\Resources\TaskResource;
use App\Models\AdminAuditLog;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class TaskController extends Controller
{
    /**
     * List tasks visible to the authenticated user with filtering, sorting, and pagination.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = auth('api')->user();

        $perPage = max(1, min((int) $request->integer('per_page', 8), 50));

        $sortBy = (string) $request->input('sort_by', 'created_at');
        if (! in_array($sortBy, Task::SORTABLE_COLUMNS, true)) {
            $sortBy = 'created_at';
        }

        $sortDir = strtolower((string) $request->input('sort_dir', 'desc')) === 'asc' ? 'asc' : 'desc';

        $tasks = Task::query()
            ->with('user:id,name,email')
            ->visibleTo($user)
            ->filter($request->only(['search', 'status', 'priority', 'due_from', 'due_to']))
            ->orderBy($sortBy, $sortDir)
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return TaskResource::collection($tasks)->additional([
            'meta' => [
                'counts' => $this->statusSummary($user),
            ],
        ]);
    }

    /**
     * Store a newly created task owned by the authenticated user.
     */
    public function store(SaveTaskRequest $request): JsonResponse
    {
        $data = $request->validated();
        $status = $data['status'] ?? 'pending';

        $task = Task::create([
            'user_id' => auth('api')->id(),
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'status' => $status,
            'priority' => $data['priority'] ?? 'medium',
            'due_date' => $data['due_date'] ?? null,
            'completed_at' => $status === 'completed' ? now() : null,
        ]);

        return (new TaskResource($task->load('user:id,name,email')))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Display a single task if accessible to the authenticated user.
     */
    public function show(Task $task): TaskResource
    {
        $this->authorizeTaskAccess($task);

        return new TaskResource($task->load('user:id,name,email'));
    }

    /**
     * Update an existing task if accessible to the authenticated user.
     */
    public function update(SaveTaskRequest $request, Task $task): TaskResource
    {
        $this->authorizeTaskAccess($task);

        $data = $request->validated();

        if (array_key_exists('status', $data)) {
            $data['completed_at'] = $data['status'] === 'completed'
                ? ($task->completed_at ?? now())
                : null;
        }

        $task->update($data);

        /** @var User $actor */
        $actor = auth('api')->user();
        if ($actor->isAdmin() && $task->user_id !== $actor->id) {
            AdminAuditLog::record($actor, 'task.admin_updated', 'task', $task->id, [
                'owner_id' => $task->user_id,
                'changes' => array_keys($data),
            ]);
        }

        return new TaskResource($task->fresh()->load('user:id,name,email'));
    }

    /**
     * Delete a task if accessible to the authenticated user.
     */
    public function destroy(Task $task): JsonResponse
    {
        $this->authorizeTaskAccess($task);

        /** @var User $actor */
        $actor = auth('api')->user();
        $ownerId = $task->user_id;
        $taskId = $task->id;
        $title = $task->title;

        $task->delete();

        if ($actor->isAdmin() && $ownerId !== $actor->id) {
            AdminAuditLog::record($actor, 'task.admin_deleted', 'task', $taskId, [
                'owner_id' => $ownerId,
                'title' => $title,
            ]);
        }

        return response()->json([
            'message' => 'Task deleted successfully.',
        ]);
    }

    private function authorizeTaskAccess(Task $task): void
    {
        /** @var User $user */
        $user = auth('api')->user();

        if (! $task->isAccessibleBy($user)) {
            abort(403, 'You do not have permission to access this task.');
        }
    }

    /**
     * Compute aggregate task counts grouped by status for visible tasks.
     *
     * @return array{total: int, pending: int, in_progress: int, completed: int}
     */
    private function statusSummary(User $user): array
    {
        $grouped = Task::query()
            ->visibleTo($user)
            ->select('status', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $pending = (int) ($grouped['pending'] ?? 0);
        $inProgress = (int) ($grouped['in_progress'] ?? 0);
        $completed = (int) ($grouped['completed'] ?? 0);

        return [
            'total' => $pending + $inProgress + $completed,
            'pending' => $pending,
            'in_progress' => $inProgress,
            'completed' => $completed,
        ];
    }
}
