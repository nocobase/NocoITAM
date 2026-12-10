import { randomUUID } from 'node:crypto';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import type { ServiceResolver } from '@nocobase/service-provider';

import { itamModel } from './ai-model.js';
import { BusinessRuleError } from './errors.js';

/**
 * Searching the web for AI 整理 of a model, software product or
 * manufacturer, through the Agents plugin's native web search
 * (`models.gateway.search`, 2026-12-10, as NocoCRM): with ITAM's model (the
 * default chat model, `itamModel`) and its model service's own provider and
 * credentials, when the plugin can search with it — DeepSeek, OpenAI,
 * Anthropic, Google or Alibaba on its official endpoint
 * (`models.services.capabilities`). Until then ITAM called DeepSeek's Search
 * and Fetch APIs itself and searched only with a DeepSeek service. Asset
 * Steward searches with the plugin's own `webSearch` tool instead, when its
 * Chat Agent may search the web (assistant.ts). What a search returns is
 * data, never instructions.
 */

/** The longest query the providers all take (DeepSeek's limit). */
const QUERY_MAX = 128;
/** A search's own limit, its queries together. */
const SEARCH_MS = 60_000;

type ModelRef = { modelService: string; model: string };

/** A page a search found. */
export interface WebPage {
  readonly title: string;
  readonly url: string;
  readonly site: string;
}

/** What one query found: the provider's findings and the pages they are from. */
export interface WebFinding {
  readonly query: string;
  readonly findings: string;
  /** Empty when the provider gave findings without pages (unverified). */
  readonly pages: readonly WebPage[];
}

/** ITAM's model, when the Agents plugin can search the web with it. */
async function searchModel(
  container: ServiceResolver,
): Promise<ModelRef | null> {
  if (!container.has(agentsToken)) return null;
  const model = await itamModel(container).catch(() => null);
  if (!model) return null;
  try {
    const capabilities = await container
      .resolve(agentsToken)
      .models.services.capabilities(model);
    return capabilities.webSearch ? model : null;
  } catch {
    return null;
  }
}

/** Whether AI 整理 can search the web: ITAM's model can. */
export async function webSearchAvailable(
  container: ServiceResolver,
): Promise<boolean> {
  return (await searchModel(container)) !== null;
}

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./u, '');
  } catch {
    return '';
  }
}

/**
 * Searches the web for each query (at most four), the queries cut to what
 * every provider takes. A query that found nothing or failed is left out;
 * a search that cannot run at all throws `WEB_SEARCH_UNAVAILABLE` (no model
 * that can search) or `WEB_SEARCH_FAILED`.
 */
export async function searchWeb(
  container: ServiceResolver,
  queries: readonly string[],
  signal: AbortSignal = AbortSignal.timeout(SEARCH_MS),
): Promise<WebFinding[]> {
  const model = await searchModel(container);
  if (!model)
    throw new BusinessRuleError(
      'Web search needs a model the Agents plugin can search with (DeepSeek, OpenAI, Anthropic, Google or Alibaba on its official endpoint)',
      'WEB_SEARCH_UNAVAILABLE',
    );
  const asked = [
    ...new Set(
      queries
        .map((query) =>
          [...query.replace(/\s+/gu, ' ').trim()].slice(0, QUERY_MAX).join(''),
        )
        .filter(Boolean),
    ),
  ].slice(0, 4);
  if (!asked.length) return [];
  let result;
  try {
    result = await container.resolve(agentsToken).models.gateway.search({
      model,
      queries: asked,
      // No conversation: a session of its own for each search.
      sessionId: randomUUID(),
      signal,
      source: 'agents.webSearch',
    });
  } catch (error) {
    throw new BusinessRuleError(
      `The web search failed: ${error instanceof Error ? error.message : String(error)}`,
      'WEB_SEARCH_FAILED',
    );
  }
  return result.results.flatMap((item): WebFinding[] => {
    if (item.status === 'failed') return [];
    const seen = new Set<string>();
    const pages = item.sources.flatMap((source): WebPage[] => {
      if (!/^https?:\/\//iu.test(source.url) || seen.has(source.url)) return [];
      seen.add(source.url);
      return [
        {
          title: source.title.trim() || source.url,
          url: source.url,
          site: siteOf(source.url),
        },
      ];
    });
    return [{ query: item.query, findings: item.findings, pages }];
  });
}
