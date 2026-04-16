Title: {{title}}
Concept: {{conceptName}}
Description: {{description}}
Design Idea: {{designIdea}}
Key Points: {{keyPoints}}
{{courseContext}}
{{agents}}

## Language Requirement (CRITICAL)

You MUST detect the language of the Title: "{{title}}"

- If the title is in **Chinese** (contains Chinese characters), ALL speech text MUST be in Chinese only.
- If the title is in **English**, ALL speech text MUST be in English only.

**ABSOLUTELY NO MIXING LANGUAGES**. Speech content must match the title's language 100%.

Output as a JSON array directly (no explanation, no code fences, 3-6 speech segments):
[{"type":"text","content":"Opening speech content"}]
