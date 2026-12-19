<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\AdminAuditLog;
use App\Models\Task;
use App\Models\User;
use App\Services\TaskAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    /**
     * List all registered users with their task counts.
     */
    public function users(): AnonymousResourceCollection
    {
        $users = User::query()
            ->withCount('tasks')
            ->orderBy('id')
            ->paginate(15);

        return UserResource::collection($users);
    }

    /**
     * Update a user's role (admin or user).
     */
    public function updateRole(Request $request, User $user): JsonResponse|UserResource
    {
        $validated = $request->validate([
            'role' => ['required', 'string', Rule::in(User::ROLES)],
        ]);

        if ($user->id === auth('api')->id() && $validated['role'] !== User::ROLE_ADMIN) {
            return response()->json([
                'message' => 'You cannot revoke your own admin role.',
            ], 422);
        }

        $previousRole = $user->role;
        $user->update(['role' => $validated['role']]);

        /** @var User $admin */
        $admin = auth('api')->user();
        AdminAuditLog::record($admin, 'user.role_updated', 'user', $user->id, [
            'target_email' => $user->email,
            'previous_role' => $previousRole,
            'new_role' => $validated['role'],
        ]);

        return new UserResource($user->loadCount('tasks'));
    }

    /**
     * Return system-wide statistics for the admin dashboard.
     */
    public function overview(): JsonResponse
    {
        $tasksByStatus = Task::query()
            ->select('status', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        return response()->json([
            'total_users' => User::query()->count(),
            'total_admins' => User::query()->where('role', User::ROLE_ADMIN)->count(),
            'total_tasks' => Task::query()->count(),
            'tasks_by_status' => [
                'pending' => (int) ($tasksByStatus['pending'] ?? 0),
                'in_progress' => (int) ($tasksByStatus['in_progress'] ?? 0),
                'completed' => (int) ($tasksByStatus['completed'] ?? 0),
            ],
        ]);
    }

    /**
     * Return optimized SQL workload analytics and overdue action queue.
     */
    public function analytics(TaskAnalyticsService $analytics): JsonResponse
    {
        return response()->json([
            'role_workload' => $analytics->roleWorkloadSummary(),
            'overdue_queue' => $analytics->overdueActionQueue(),
        ]);
    }

    /**
     * Return recent admin audit trail entries.
     */
    public function auditLogs(): JsonResponse
    {
        $logs = AdminAuditLog::query()
            ->with('admin:id,name,email')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        return response()->json(['data' => $logs]);
    }
}
