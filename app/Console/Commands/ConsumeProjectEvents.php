<?php

namespace App\Console\Commands;

use App\Models\Project;
use Illuminate\Console\Command;
use Junges\Kafka\Contracts\ConsumerMessage;
use Junges\Kafka\Facades\Kafka;

class ConsumeProjectEvents extends Command
{
    protected $signature = 'kafka:consume-projects';

    protected $description = 'Consume project status events from Kafka and keep the projects table in sync';

    public function handle(): int
    {
        $consumer = Kafka::consumer(['project-status-events'], 'laravel-projects-consumer', config('kafka.brokers'))
            ->withAutoCommit()
            ->withHandler(function (ConsumerMessage $message) {
                $body = $message->getBody();

                // Already saved by kafka:consume-source-projects
                if (($body['source'] ?? null) === 'projects-service') {
                    return;
                }

                $status = $body['status'] ?? null;

                if (! in_array($status, Project::STATUSES, true)) {
                    $this->warn('Skipping invalid event: '.json_encode($body));
                    return;
                }

                if (isset($body['external_id'])) {
                    // Events from other systems are matched on their own id, never on ours
                    $project = Project::firstOrNew(['external_id' => (string) $body['external_id']]);
                    $created = ! $project->exists;

                    $project->fill([
                        'name' => $body['name'] ?? $project->name ?? 'Untitled Project',
                        'status' => $status,
                        'programme' => isset($body['programme']) && is_string($body['programme'])
                            ? (trim($body['programme']) ?: null)
                            : $project->programme,
                    ])->save();

                    $this->info(($created ? 'Created' : 'Updated')." project #{$project->id} (external {$project->external_id}) -> {$status}");
                } elseif (is_numeric($body['project_id'] ?? null)) {
                    // Events published by this app carry our own id; only existing projects are updated
                    // Through the model, so its saving hook updates status_changed_at
                    Project::find($body['project_id'])?->update(['status' => $status]);
                    $this->info("Project #{$body['project_id']} -> {$status}");
                } else {
                    $this->warn('Skipping event without project_id or external_id: '.json_encode($body));
                }
            })
            ->build();

        $consumer->consume();

        return self::SUCCESS;
    }
}
