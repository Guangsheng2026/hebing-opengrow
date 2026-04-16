Title: {{title}}
Description: {{description}}
Test Points: {{keyPoints}}
Question Count: {{questionCount}}, Difficulty: {{difficulty}}, Question Types: {{questionTypes}}

## Language Requirement (CRITICAL)

You MUST detect the language of the Title: "{{title}}"

- If the title is in **Chinese** (contains Chinese characters), ALL questions and options MUST be in Chinese only.
- If the title is in **English**, ALL questions and options MUST be in English only.

**ABSOLUTELY NO MIXING LANGUAGES**. Quiz content must match the title's language 100%.

Output JSON array directly (no explanation, no code blocks, no LaTeX):
[{"id":"q1","type":"single","question":"Question text","options":["Option A","Option B","Option C","Option D"],"correctAnswer":"Option A"}]
