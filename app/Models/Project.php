<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Project extends Model
{
    use HasFactory;

    // Same as h.i's projects-service
    public const STATUSES = ['planned', 'active', 'on_hold', 'completed', 'cancelled'];

    protected $fillable = [
        'name',
        'status',
        'programme',
        'external_id',
        'milestones',
        'deadline',
        'start_date',
        'source_status',
    ];

    protected function casts(): array
    {
        return [
            'milestones' => 'array',
            'deadline' => 'date:Y-m-d',
            'start_date' => 'date:Y-m-d',
            'status_changed_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Project $project) {
            if (! $project->exists || $project->isDirty('status')) {
                $project->status_changed_at = now();
            }
        });
    }
}