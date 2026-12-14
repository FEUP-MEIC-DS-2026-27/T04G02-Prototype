<?php

namespace App\Http\Controllers;

use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Junges\Kafka\Facades\Kafka;
use Junges\Kafka\Message\Message;

class ProjectController extends Controller
{
    public function index(Request $request)
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $counts = Project::selectRaw('status, count(*) as aggregate')->groupBy('status')->pluck('aggregate', 'status');
        $stats = ['total' => (int) $counts->sum()];
        foreach (Project::STATUSES as $status) {
            $stats[$status] = (int) ($counts[$status] ?? 0);
        }

        // Without page/page_size the response keeps its original shape: every project.
        if (! $request->hasAny(['page', 'page_size'])) {
            return response()->json([
                'projects' => Project::orderBy('id', 'asc')->get(),
                'stats' => $stats,
            ]);
        }

        $paginator = Project::orderBy('id', 'asc')
            ->paginate((int) ($validated['page_size'] ?? 20), ['*'], 'page', (int) ($validated['page'] ?? 1));

        return response()->json([
            'projects' => $paginator->items(),
            'stats' => $stats,
            'page' => $paginator->currentPage(),
            'page_size' => $paginator->perPage(),
            'total' => $paginator->total(),
            'total_pages' => $paginator->lastPage(),
            'has_more' => $paginator->hasMorePages(),
        ]);
    }

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(Project::STATUSES)],
        ]);

        $project = Project::findOrFail($id);

        if ($response = $this->rejectIfFromProjectsService($project)) {
            return $response;
        }

        $project->update(['status' => $validated['status']]);

        $message = new Message(
            body: [
                'project_id' => (int)$project->id,
                'name'       => $project->name,
                'status'     => $project->status,
                'status_changed_at' => $project->status_changed_at?->toIso8601String(),
                'timestamp'  => now()->toIso8601String(),

            ]
        );

        Kafka::publish(config('kafka.brokers'))
            ->withConfigOptions(['compression.codec' => 'none'])
            ->onTopic('project-status-events')
            ->withMessage($message)
            ->send();

        return response()->json([
            'message' => 'Status updated and event published to Kafka',
            'data'    => $project
        ]);
    }

    public function updateMilestones(Request $request, $id)
    {
        $validated = $request->validate([
    'milestones'            => 'nullable|array', // Allows [], null, or omitted
    'milestones.*.title'    => 'required|string|max:255',
    'milestones.*.deadline' => 'nullable|date_format:Y-m-d', // Allows null or 'YYYY-MM-DD'
    'milestones.*.status'   => 'required|string|in:achieved,not_achieved',
    // Who is responsible for the milestone (free text, e.g. a member's name). Without this
    // rule validated() would drop the field, and ticking a milestone would erase it.
    'milestones.*.assignee' => 'nullable|string|max:255',
]);

        $project = Project::findOrFail($id);
        $project->update(['milestones' => $validated['milestones'] ?? []]);
        // Opcional: publica evento no Kafka tal como no updateStatus
        $message = new Message(
            body: [
                'project_id' => (int) $project->id,
                'name'       => $project->name,
                'milestones' => $project->milestones,
                'timestamp'  => now()->toIso8601String(),
            ]
        );

        Kafka::publish(config('kafka.brokers'))
            ->withConfigOptions(['compression.codec' => 'none'])
            ->onTopic('project-status-events')
            ->withMessage($message)
            ->send();

        return response()->json([
            'message' => 'Milestones updated successfully',
            'data'    => $project,
        ]);
    }
    public function updateDeadline(Request $request, $id)
    {
        $validated = $request->validate([
            'deadline' => 'nullable|date_format:Y-m-d',
        ]);

        $project = Project::findOrFail($id);

        if ($response = $this->rejectIfFromProjectsService($project)) {
            return $response;
        }

        $project->update(['deadline' => $validated['deadline']]);
        $message = new Message(
            body: [
                'project_id' => (int) $project->id,
                'name'       => $project->name,
                'deadline'   => $project->deadline,
                'timestamp'  => now()->toIso8601String(),
            ]
        );
        Kafka::publish(config('kafka.brokers'))
            ->withConfigOptions(['compression.codec' => 'none'])
            ->onTopic('project-status-events')
            ->withMessage($message)
            ->send();
        return response()->json([
            'message' => 'Deadline updated successfully',
            'data'    => $project,
        ]);
    }

    // projects-service owns the status and deadline of the projects imported from it:
    // a change here would be overwritten by the next sync and never reach it.
    private function rejectIfFromProjectsService(Project $project)
    {
        if ($project->source_status === null) {
            return null;
        }

        return response()->json([
            'message' => 'This project comes from projects-service, so its status and deadline can only be changed there.',
        ], 409);
    }
}
