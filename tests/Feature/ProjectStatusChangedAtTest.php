<?php

namespace Tests\Feature;

use App\Models\Project;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * status_changed_at drives the "Time in status" column: it is set when a project is
 * created, moves only when the status really changes, and is backfilled for projects
 * that existed before the column did.
 */
class ProjectStatusChangedAtTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'database/migrations/2026_12_01_000000_add_status_changed_at_to_projects_table.php';

    public function test_it_is_set_when_a_project_is_created(): void
    {
        $this->travelTo(Carbon::parse('2026-11-01 10:00:00'));

        $project = Project::factory()->create(['status' => 'planned']);

        $this->assertSame('2026-11-01 10:00:00', $project->fresh()->status_changed_at->toDateTimeString());
    }

    public function test_it_moves_when_the_status_changes(): void
    {
        $this->travelTo(Carbon::parse('2026-11-01 10:00:00'));
        $project = Project::factory()->create(['status' => 'planned']);

        $this->travelTo(Carbon::parse('2026-11-20 15:30:00'));
        $project->update(['status' => 'active']);

        $this->assertSame('2026-11-20 15:30:00', $project->fresh()->status_changed_at->toDateTimeString());
    }

    public function test_it_stays_when_the_status_is_saved_again_or_other_fields_change(): void
    {
        $this->travelTo(Carbon::parse('2026-11-01 10:00:00'));
        $project = Project::factory()->create(['status' => 'planned']);

        $this->travelTo(Carbon::parse('2026-11-20 15:30:00'));
        $project->update(['status' => 'planned', 'name' => 'Renamed', 'deadline' => '2027-01-31']);

        $this->assertSame('2026-11-01 10:00:00', $project->fresh()->status_changed_at->toDateTimeString());
    }

    public function test_the_projects_list_includes_it(): void
    {
        $this->travelTo(Carbon::parse('2026-11-01 10:00:00'));
        Project::factory()->create(['status' => 'active']);

        $this->getJson('/api/projects')
            ->assertOk()
            ->assertJsonPath('projects.0.status_changed_at', fn ($value) => Carbon::parse($value)->toDateTimeString() === '2026-11-01 10:00:00');
    }

    public function test_the_migration_backfills_existing_projects_from_their_timestamps(): void
    {
        $migration = require base_path(self::MIGRATION);
        $migration->down();

        // Rows written before the column existed, straight to the table like old data
        DB::table('projects')->insert([
            ['name' => 'Updated', 'status' => 'active', 'created_at' => '2026-09-01 08:00:00', 'updated_at' => '2026-10-15 12:00:00'],
            ['name' => 'Never updated', 'status' => 'planned', 'created_at' => '2026-09-05 09:00:00', 'updated_at' => null],
        ]);

        $migration->up();

        $this->assertSame(
            ['Updated' => '2026-10-15 12:00:00', 'Never updated' => '2026-09-05 09:00:00'],
            Project::orderBy('id')->get()
                ->mapWithKeys(fn (Project $p) => [$p->name => $p->status_changed_at->toDateTimeString()])
                ->all(),
        );
    }

    public function test_the_migration_backfills_rows_with_no_timestamps_at_all(): void
    {
        $migration = require base_path(self::MIGRATION);
        $migration->down();

        DB::table('projects')->insert(['name' => 'No dates', 'status' => 'on_hold', 'created_at' => null, 'updated_at' => null]);

        $migration->up();

        $this->assertNotNull(Project::first()->status_changed_at);
    }
}
