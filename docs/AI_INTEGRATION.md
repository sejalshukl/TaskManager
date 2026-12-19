# Phase 7 — Gemini API Task Priority Integration

## 1. Overview

[GeminiPriorityService.php](../backend/task-manager-api/app/Services/GeminiPriorityService.php) integrates with the Google Gemini `generateContent` REST endpoint (`gemini-2.5-flash` by default) to generate priority recommendations (`low`, `medium`, `high`), confidence scores, and concise explanations for individual tasks or batches of open tasks.

## 2. Prompts Used

### Single-Task Prompt (`buildSingleTaskPrompt`)
```text
You are a task prioritization assistant. Evaluate this task as of {YYYY-MM-DD} and suggest a priority of "low", "medium", or "high".
Rules:
- "high": overdue, due within 2 days, security/production blocker, or urgent dependency.
- "medium": due within 3-7 days or standard feature/project milestone work.
- "low": nice-to-have, documentation polish, or distant/no due date without urgency.
Keep "reason" concise (1-2 sentences) and "confidence" between 0.0 and 1.0.

Task ID: {id}
Title: {title}
Description: {description}
Status: {status}
Current Priority: {priority}
Due Date: {due_date}
```

### Batch Prompt (`buildBatchPrompt`)
```text
You are a task prioritization assistant. As of {YYYY-MM-DD}, assign each task a priority of "low", "medium", or "high" with a concise 1-sentence reason and confidence (0.0 to 1.0).
Return a JSON object with a "suggestions" array matching the provided task_id values.

Tasks:
[{ "task_id": ..., "title": ..., "description": ..., "status": ..., "current_priority": ..., "due_date": ... }]
```

## 3. Structured Request & Response Parsing

1. **Structured Output Enforcement**: Every request sets `generationConfig.responseMimeType = "application/json"` and passes an explicit `responseSchema` restricting `suggested_priority` to `["low", "medium", "high"]`.
2. **Fence-Safe JSON Decoding (`decodeJsonText`)**:
   - Reads `candidates[0].content.parts[0].text`.
   - Strips optional ````json ... ```` markdown fences if present.
   - Decodes JSON and throws `AiResponseException` (`502 Bad Gateway`) on empty or malformed JSON.
3. **Validation & Normalization (`normalizeSuggestion`)**:
   - Normalizes and validates `suggested_priority` strictly against `Task::PRIORITIES` (`low`, `medium`, `high`), rejecting invalid enum values before any database write.
   - Clamps `confidence` to `[0.0, 1.0]`.
   - Filters batch results strictly to task IDs visible to the authenticated user (`Task::visibleTo($user)`).

## 4. Applying Suggestions in the App

- **API Endpoints** ([TaskPriorityAiController.php](../backend/task-manager-api/app/Http/Controllers/API/TaskPriorityAiController.php)):
  - `POST /api/tasks/{task}/ai-priority`: Generates a suggestion (`apply: false` previews without saving; `apply: true` updates `tasks.priority` immediately).
  - `POST /api/tasks/{task}/ai-priority/apply`: Persists an approved `{ "priority": "high" }` suggestion to the task.
  - `POST /api/tasks/ai-priority/batch`: Scores up to 25 accessible tasks and optionally applies updates inside `DB::transaction(...)`.
- **React UI** ([AiPriorityModal.jsx](file:///c:/TaskManager/frontend/src/components/AiPriorityModal.jsx), [DashboardPage.jsx](file:///c:/TaskManager/frontend/src/pages/DashboardPage.jsx)):
  - Clicking **AI Priority** on any task row previews Gemini's suggested priority, confidence percentage, and rationale before applying.
  - Clicking **AI Prioritize Open Tasks** analyzes all open tasks on the current page and lets the user apply all suggestions in one step.
