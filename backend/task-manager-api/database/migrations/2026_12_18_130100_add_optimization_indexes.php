<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->index(['user_id', 'status', 'created_at'], 'tasks_user_status_created_idx');
            $table->index(['user_id', 'priority', 'due_date'], 'tasks_user_priority_due_idx');
            $table->index(['status', 'due_date'], 'tasks_status_due_idx');
            $table->index(['completed_at'], 'tasks_completed_at_idx');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->index(['role', 'created_at'], 'users_role_created_idx');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex('tasks_user_status_created_idx');
            $table->dropIndex('tasks_user_priority_due_idx');
            $table->dropIndex('tasks_status_due_idx');
            $table->dropIndex('tasks_completed_at_idx');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex('users_role_created_idx');
        });
    }
};
