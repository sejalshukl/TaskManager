<?php

use App\Models\Role;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 32)->unique();
            $table->string('name', 64);
            $table->string('description')->nullable();
            $table->timestamps();
        });

        $now = now();
        DB::table('roles')->insert([
            [
                'slug' => Role::SLUG_ADMIN,
                'name' => 'Admin',
                'description' => 'Full workspace access including user role management',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => Role::SLUG_USER,
                'name' => 'User',
                'description' => 'Standard user access scoped to owned tasks',
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('role_id')
                ->nullable()
                ->after('email')
                ->constrained('roles')
                ->restrictOnDelete();
        });

        $roleIds = DB::table('roles')->pluck('id', 'slug');
        if (isset($roleIds[Role::SLUG_ADMIN])) {
            DB::table('users')->where('role', Role::SLUG_ADMIN)->update(['role_id' => $roleIds[Role::SLUG_ADMIN]]);
        }
        if (isset($roleIds[Role::SLUG_USER])) {
            DB::table('users')->where('role', '!=', Role::SLUG_ADMIN)->orWhereNull('role_id')->update(['role_id' => $roleIds[Role::SLUG_USER]]);
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('role_id');
        });

        Schema::dropIfExists('roles');
    }
};
