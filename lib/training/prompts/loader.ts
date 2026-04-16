/**
 * Training Prompt Loader - Loads prompts from markdown files
 *
 * Adapted from OpenMAIC's lib/generation/prompts/loader.ts
 * for the training system's generation pipeline.
 *
 * Supports:
 * - Loading prompts from templates/{promptId}/ directory
 * - Snippet inclusion via {{snippet:name}} syntax
 * - Variable interpolation via {{variable}} syntax
 * - Caching for performance
 */

import fs from 'fs';
import path from 'path';
import { createLogger } from '@/lib/logger';
const log = createLogger('TrainingPromptLoader');

// Cache for loaded prompts and snippets
const promptCache = new Map<string, { systemPrompt: string; userPromptTemplate: string }>();
const snippetCache = new Map<string, string>();

/**
 * Get the prompts directory path
 */
function getPromptsDir(): string {
  return path.join(process.cwd(), 'lib', 'training', 'prompts');
}

/**
 * Load a snippet by ID
 */
function loadSnippet(snippetId: string): string {
  const cached = snippetCache.get(snippetId);
  if (cached) return cached;

  const snippetPath = path.join(getPromptsDir(), 'snippets', `${snippetId}.md`);

  try {
    const content = fs.readFileSync(snippetPath, 'utf-8').trim();
    snippetCache.set(snippetId, content);
    return content;
  } catch {
    log.warn(`Snippet not found: ${snippetId}`);
    return `{{snippet:${snippetId}}}`;
  }
}

/**
 * Process snippet includes in a template
 * Replaces {{snippet:name}} with actual snippet content
 */
function processSnippets(template: string): string {
  return template.replace(/\{\{snippet:(\w[\w-]*)\}\}/g, (_, snippetId) => {
    return loadSnippet(snippetId);
  });
}

/**
 * Interpolate variables in a template
 * Replaces {{variable}} with values from the variables object
 */
function interpolateVariables(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = variables[key];
    if (value === undefined) return match;
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  });
}

/**
 * Load a prompt by ID and build it with variables
 *
 * @param promptId - The prompt template ID (directory name under templates/)
 * @param variables - Variables to interpolate into the template
 * @returns { system, user } or null if not found
 */
export function buildPrompt(
  promptId: string,
  variables: Record<string, unknown>,
): { system: string; user: string } | null {
  const cached = promptCache.get(promptId);

  let systemTemplate: string;
  let userTemplate: string;

  if (cached) {
    systemTemplate = cached.systemPrompt;
    userTemplate = cached.userPromptTemplate;
  } else {
    const promptDir = path.join(getPromptsDir(), 'templates', promptId);

    try {
      // Load system.md
      const systemPath = path.join(promptDir, 'system.md');
      systemTemplate = fs.readFileSync(systemPath, 'utf-8').trim();
      systemTemplate = processSnippets(systemTemplate);

      // Load user.md
      const userPath = path.join(promptDir, 'user.md');
      try {
        userTemplate = fs.readFileSync(userPath, 'utf-8').trim();
        userTemplate = processSnippets(userTemplate);
      } catch {
        userTemplate = '';
      }

      promptCache.set(promptId, { systemPrompt: systemTemplate, userPromptTemplate: userTemplate });
    } catch (error) {
      log.error(`Failed to load prompt ${promptId}:`, error);
      return null;
    }
  }

  return {
    system: interpolateVariables(systemTemplate, variables),
    user: interpolateVariables(userTemplate, variables),
  };
}

/**
 * Clear all caches (useful for development/testing)
 */
export function clearPromptCache(): void {
  promptCache.clear();
  snippetCache.clear();
}
