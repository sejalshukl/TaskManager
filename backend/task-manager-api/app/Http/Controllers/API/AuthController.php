<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class AuthController extends Controller
{
    /**
     * Register a standard user account and issue a JWT token.
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::create([
            'name' => $request->string('name')->toString(),
            'email' => $request->string('email')->lower()->toString(),
            'password' => $request->string('password')->toString(),
            'role' => User::ROLE_USER,
        ]);

        $token = auth('api')->login($user);

        return response()->json($this->tokenPayload($token, $user), 201);
    }

    /**
     * Authenticate credentials and issue a JWT token.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = [
            'email' => $request->string('email')->lower()->toString(),
            'password' => $request->string('password')->toString(),
        ];

        $token = auth('api')->attempt($credentials);
        if (! $token) {
            return response()->json([
                'message' => 'Invalid email or password.',
            ], 401);
        }

        /** @var User $user */
        $user = auth('api')->user();

        return response()->json($this->tokenPayload($token, $user));
    }

    /**
     * Return the currently authenticated user profile.
     */
    public function me(): JsonResponse
    {
        /** @var User $user */
        $user = auth('api')->user();

        return response()->json([
            'data' => (new UserResource($user))->resolve(),
        ]);
    }

    /**
     * Refresh the active JWT token before expiry.
     */
    public function refresh(): JsonResponse
    {
        $token = auth('api')->refresh();
        auth('api')->setToken($token);

        /** @var User $user */
        $user = auth('api')->user();

        return response()->json($this->tokenPayload($token, $user));
    }

    /**
     * Invalidate (blacklist) the current JWT token.
     */
    public function logout(): JsonResponse
    {
        auth('api')->logout();

        return response()->json([
            'message' => 'Successfully logged out.',
        ]);
    }

    /**
     * Build a consistent JWT token payload with explicit expiry metadata.
     *
     * @return array<string, mixed>
     */
    private function tokenPayload(string $token, User $user): array
    {
        $ttlSeconds = (int) config('jwt.ttl', 60) * 60;

        return [
            'access_token' => $token,
            'token_type' => 'bearer',
            'expires_in' => $ttlSeconds,
            'expires_at' => now()->addSeconds($ttlSeconds)->toISOString(),
            'user' => (new UserResource($user))->resolve(),
        ];
    }
}
