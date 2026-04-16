Elements: {{elements}}
Title: {{title}}
Key Points: {{keyPoints}}
Description: {{description}}
{{courseContext}}
{{agents}}
{{userProfile}}

## Language Requirement (CRITICAL)

You MUST detect the language of the Title: "{{title}}"

- If the title is in **Chinese** (contains Chinese characters), ALL speech text MUST be in Chinese only. No English words unless they are proper nouns or technical terms that cannot be translated.
- If the title is in **English**, ALL speech text MUST be in English only.

**ABSOLUTELY NO MIXING LANGUAGES**. Speech content must match the title's language 100%.

Output as a JSON array directly (no explanation, no code fences, 5-10 segments):
[{"type":"action","name":"spotlight","params":{"elementId":"text_xxx"}},{"type":"text","content":"Opening speech content"}]
