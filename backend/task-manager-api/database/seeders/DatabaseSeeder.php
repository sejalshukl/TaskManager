<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        User::query()->firstOrCreate(
            ['email' => 'admin@taskmanager.local'],
            [
                'name' => 'Admin User',
                'password' => 'password',
                'role' => User::ROLE_ADMIN,
            ]
        );

        User::query()->firstOrCreate(
            ['email' => 'user@taskmanager.local'],
            [
                'name' => 'Standard User',
                'password' => 'password',
                'role' => User::ROLE_USER,
            ]
        );

        $this->call(TaskSeeder::class);
    }
}
