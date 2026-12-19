<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    use HasFactory;

    public const SLUG_ADMIN = 'admin';

    public const SLUG_USER = 'user';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'slug',
        'name',
        'description',
    ];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    /**
     * Resolve or create a role record by slug.
     */
    public static function resolveBySlug(string $slug): self
    {
        $normalized = $slug === self::SLUG_ADMIN ? self::SLUG_ADMIN : self::SLUG_USER;

        return self::query()->firstOrCreate(
            ['slug' => $normalized],
            [
                'name' => ucfirst($normalized),
                'description' => $normalized === self::SLUG_ADMIN
                    ? 'Full workspace access including user role management'
                    : 'Standard user access scoped to owned tasks',
            ]
        );
    }
}
