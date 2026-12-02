<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->timestamp('status_changed_at')->nullable()->after('status');
        });

        // Existing projects have no history, so their last update is the best guess.
        // Without this they stay NULL ("N/A") until their status changes, because
        // re-imports with the same status don't count as a change.
        DB::table('projects')
            ->whereNull('status_changed_at')
            ->update(['status_changed_at' => DB::raw('COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)')]);
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn('status_changed_at');
        });
    }
};
