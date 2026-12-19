<?php

namespace App\Services;

use App\Exceptions\AiConfigurationException;
use App\Exceptions\AiResponseException;
use App\Models\Task;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;

class GeminiPriorityService
{
    /**
     * Suggest a priority (low, medium, high) for a single task via Gemini API.
     *
     * @return array{task_id: int, suggested_priority: string, reason: string, confidence: float, model: string}
     */
    public function suggestForTask(Task $task): array
    {
        $prompt = $this->buildSingleTaskPrompt($task);
        $schema = [
            'type' => 'OBJECT',
            'properties' => [
                'suggested_priority' => [
                    'type' => 'STRING',
                    'enum' => Task::PRIORITIES,
                ],
                'reason' => ['type' => 'STRING'],
                'confidence' => ['type' => 'NUMBER'],
            ],
            'required' => ['suggested_priority', 'reason', 'confidence'],
        ];

        $decoded = $this->requestStructuredJson($prompt, $schema);
        $normalized = $this->normalizeSuggestion($task->id, $decoded);

        return [
            ...$normalized,
            'model' => $this->modelName(),
        ];
    }

    /**
     * Suggest priorities for a collection of tasks in a single Gemini batch call.
     *
     * @param  Collection<int, Task>  $tasks
     * @return list<array{task_id: int, suggested_priority: string, reason: string, confidence: float}>
     */
    public function suggestForBatch(Collection $tasks): array
    {
        if ($tasks->isEmpty()) {
            return [];
        }

        $prompt = $this->buildBatchPrompt($tasks);
        $schema = [
            'type' => 'OBJECT',
            'properties' => [
                'suggestions' => [
                    'type' => 'ARRAY',
                    'items' => [
                        'type' => 'OBJECT',
                        'properties' => [
                            'task_id' => ['type' => 'INTEGER'],
                            'suggested_priority' => [
                                'type' => 'STRING',
                                'enum' => Task::PRIORITIES,
                            ],
                            'reason' => ['type' => 'STRING'],
                            'confidence' => ['type' => 'NUMBER'],
                        ],
                        'required' => ['task_id', 'suggested_priority', 'reason', 'confidence'],
                    ],
                ],
            ],
            'required' => ['suggestions'],
        ];

        $decoded = $this->requestStructuredJson($prompt, $schema);

        return $this->parseBatchSuggestions($decoded, $tasks);
    }

    /**
     * Call the Gemini generateContent endpoint and decode structured JSON output.
     *
     * @param  array<string, mixed>  $responseSchema
     * @return array<string, mixed>
     */
    private function requestStructuredJson(string $prompt, array $responseSchema): array
    {
        $apiKey = trim((string) config('services.gemini.api_key'));
        if ($apiKey === '') {
            throw new AiConfigurationException('GEMINI_API_KEY is not configured on the server.');
        }

        $baseUrl = rtrim((string) config('services.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
        $model = $this->modelName();
        $endpoint = "{$baseUrl}/models/{$model}:generateContent";

        $response = Http::timeout(20)
            ->withHeaders([
                'x-goog-api-key' => $apiKey,
                'Content-Type' => 'application/json',
            ])
            ->post($endpoint, [
                'contents' => [
                    [
                        'role' => 'user',
                        'parts' => [['text' => $prompt]],
                    ],
                ],
                'generationConfig' => [
                    'temperature' => 0.2,
                    'responseMimeType' => 'application/json',
                    'responseSchema' => $responseSchema,
                ],
            ]);

        if ($response->failed()) {
            $apiMessage = (string) $response->json('error.message', 'Gemini API request failed.');
            throw new AiResponseException("Gemini API error ({$response->status()}): {$apiMessage}");
        }

        $rawText = (string) data_get($response->json(), 'candidates.0.content.parts.0.text', '');

        return $this->decodeJsonText($rawText);
    }

    /**
     * Strip optional markdown code fences and parse JSON cleanly.
     *
     * @return array<string, mixed>
     */
    public function decodeJsonText(string $rawText): array
    {
        $cleaned = trim($rawText);
        if ($cleaned === '') {
            throw new AiResponseException('Gemini returned an empty response.');
        }

        // Remove ```json ... ``` wrappers if a model includes markdown fences
        if (preg_match('/^```(?:json)?\s*(.*?)\s*```$/is', $cleaned, $matches) === 1) {
            $cleaned = trim($matches[1]);
        }

        $decoded = json_decode($cleaned, true);
        if (! is_array($decoded)) {
            throw new AiResponseException('Gemini returned malformed JSON that could not be parsed.');
        }

        return $decoded;
    }

    /**
     * @param  array<string, mixed>  $decoded
     * @param  Collection<int, Task>  $tasks
     * @return list<array{task_id: int, suggested_priority: string, reason: string, confidence: float}>
     */
    private function parseBatchSuggestions(array $decoded, Collection $tasks): array
    {
        $items = $decoded['suggestions'] ?? null;
        if (! is_array($items)) {
            throw new AiResponseException('Gemini batch response is missing the suggestions array.');
        }

        $validTaskIds = $tasks->pluck('id')->all();
        $results = [];

        foreach ($items as $item) {
            if (! is_array($item) || ! isset($item['task_id'])) {
                continue;
            }
            $taskId = (int) $item['task_id'];
            if (! in_array($taskId, $validTaskIds, true)) {
                continue;
            }
            $results[] = $this->normalizeSuggestion($taskId, $item);
        }

        if ($results === []) {
            throw new AiResponseException('Gemini did not return any valid suggestions for the requested tasks.');
        }

        return $results;
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array{task_id: int, suggested_priority: string, reason: string, confidence: float}
     */
    private function normalizeSuggestion(int $taskId, array $item): array
    {
        $priority = strtolower(trim((string) ($item['suggested_priority'] ?? '')));
        if (! in_array($priority, Task::PRIORITIES, true)) {
            throw new AiResponseException("Gemini returned an unsupported priority value: '{$priority}'.");
        }

        $reason = trim((string) ($item['reason'] ?? ''));
        if ($reason === '') {
            $reason = 'Prioritized based on task title, status, and due date urgency.';
        }

        $confidenceRaw = is_numeric($item['confidence'] ?? null) ? (float) $item['confidence'] : 0.75;
        $confidence = round(max(0.0, min(1.0, $confidenceRaw)), 2);

        return [
            'task_id' => $taskId,
            'suggested_priority' => $priority,
            'reason' => $reason,
            'confidence' => $confidence,
        ];
    }

    private function buildSingleTaskPrompt(Task $task): string
    {
        $today = now()->toDateString();
        $due = $task->due_date?->format('Y-m-d') ?? 'none';
        $description = $task->description ?: 'none';

        return <<<PROMPT
You are a task prioritization assistant. Evaluate this task as of {$today} and suggest a priority of "low", "medium", or "high".
Rules:
- "high": overdue, due within 2 days, security/production blocker, or urgent dependency.
- "medium": due within 3-7 days or standard feature/project milestone work.
- "low": nice-to-have, documentation polish, or distant/no due date without urgency.
Keep "reason" concise (1-2 sentences) and "confidence" between 0.0 and 1.0.

Task ID: {$task->id}
Title: {$task->title}
Description: {$description}
Status: {$task->status}
Current Priority: {$task->priority}
Due Date: {$due}
PROMPT;
    }

    /**
     * @param  Collection<int, Task>  $tasks
     */
    private function buildBatchPrompt(Collection $tasks): string
    {
        $today = now()->toDateString();
        $payload = $tasks->map(fn (Task $task): array => [
            'task_id' => $task->id,
            'title' => $task->title,
            'description' => $task->description,
            'status' => $task->status,
            'current_priority' => $task->priority,
            'due_date' => $task->due_date?->format('Y-m-d'),
        ])->values()->toJson();

        return <<<PROMPT
You are a task prioritization assistant. As of {$today}, assign each task a priority of "low", "medium", or "high" with a concise 1-sentence reason and confidence (0.0 to 1.0).
Return a JSON object with a "suggestions" array matching the provided task_id values.

Tasks:
{$payload}
PROMPT;
    }

    private function modelName(): string
    {
        return (string) config('services.gemini.model', 'gemini-2.5-flash');
    }
}
