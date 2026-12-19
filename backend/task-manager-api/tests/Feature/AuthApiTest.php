<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    private function resetJwtGuardState(): void
    {
        auth('api')->forgetUser();
        auth('api')->unsetToken();
    }

    public function test_user_can_register_with_forced_standard_role_and_fetch_profile(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Jane Developer',
            'email' => 'jane@example.com',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
            'role' => 'admin',
        ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'access_token',
                'token_type',
                'expires_in',
                'expires_at',
                'user' => ['id', 'name', 'email', 'role'],
            ])
            ->assertJsonPath('user.role', User::ROLE_USER);

        $token = $response->json('access_token');
        $this->resetJwtGuardState();

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'jane@example.com')
            ->assertJsonPath('data.role', User::ROLE_USER);
    }

    public function test_login_logout_blacklist_and_refresh_flow(): void
    {
        User::factory()->create([
            'email' => 'member@example.com',
            'password' => 'password123',
            'role' => User::ROLE_USER,
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'member@example.com',
            'password' => 'wrong-password',
        ])->assertUnauthorized();

        $loginResponse = $this->postJson('/api/auth/login', [
            'email' => 'member@example.com',
            'password' => 'password123',
        ])->assertOk();

        $token = $loginResponse->json('access_token');
        $this->resetJwtGuardState();

        $refreshResponse = $this->withToken($token)
            ->postJson('/api/auth/refresh')
            ->assertOk();

        $refreshedToken = $refreshResponse->json('access_token');
        $this->assertNotEquals($token, $refreshedToken);
        $this->resetJwtGuardState();

        $this->withToken($refreshedToken)
            ->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJson(['message' => 'Successfully logged out.']);

        // Logged-out (blacklisted) token must be rejected on subsequent requests
        $this->resetJwtGuardState();
        $this->withToken($refreshedToken)
            ->getJson('/api/auth/me')
            ->assertUnauthorized();
    }

    public function test_expired_jwt_token_is_rejected(): void
    {
        $user = User::factory()->create();

        $token = auth('api')->setTTL(1)->login($user);
        $this->resetJwtGuardState();

        $this->travel(2)->minutes();

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertUnauthorized();
    }

    public function test_admin_routes_enforce_admin_role(): void
    {
        $regularUser = User::factory()->create(['role' => User::ROLE_USER]);
        $adminUser = User::factory()->create(['role' => User::ROLE_ADMIN]);

        $userToken = auth('api')->login($regularUser);
        $this->resetJwtGuardState();

        $this->withToken($userToken)->getJson('/api/admin/users')->assertForbidden();
        $this->withToken($userToken)->getJson('/api/admin/overview')->assertForbidden();

        $this->resetJwtGuardState();
        $adminToken = auth('api')->login($adminUser);
        $this->resetJwtGuardState();

        $this->withToken($adminToken)
            ->getJson('/api/admin/overview')
            ->assertOk()
            ->assertJsonPath('total_users', 2)
            ->assertJsonPath('total_admins', 1);

        $this->withToken($adminToken)
            ->patchJson("/api/admin/users/{$regularUser->id}/role", ['role' => User::ROLE_ADMIN])
            ->assertOk()
            ->assertJsonPath('data.role', User::ROLE_ADMIN);

        $this->withToken($adminToken)
            ->getJson('/api/admin/audit-logs')
            ->assertOk()
            ->assertJsonPath('data.0.action', 'user.role_updated')
            ->assertJsonPath('data.0.target_id', $regularUser->id);

        $this->withToken($adminToken)
            ->patchJson("/api/admin/users/{$adminUser->id}/role", ['role' => User::ROLE_USER])
            ->assertStatus(422);
    }
}
