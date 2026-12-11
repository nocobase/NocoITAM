import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useApi } from './api.js';

/** The assistant's own endpoints: status, form readings, receipt runs. */
export const AI_PATH = 'itam/ai';

/**
 * Whether the assistant is available: a model to ask (Asset Steward's, else the
 * system's default chat model, on the Agents plugin).
 */
export interface AiStatus {
  readonly available: boolean;
  /** AI 整理 can search the web: the default chat model can. */
  readonly webSearch?: boolean;
  /** The model a conversation answers with unless another is chosen. */
  readonly model: {
    readonly modelService: string;
    readonly model: string;
  } | null;
  /** Asset Steward is switched on (the Agents page, 2026-12-11). */
  readonly assistant?: boolean;
  /**
   * The models Asset Steward's conversations may answer with, as
   * `service/model`, its default first (the Agents page, 2026-12-11); the
   * plugin refuses a new conversation on any other.
   */
  readonly models?: readonly string[];
  /** Whether 表单整理 fills each form, by reading task. */
  readonly forms?: Readonly<Partial<Record<AiReadingTask, boolean>>>;
}

export function useAiStatus(): UseQueryResult<AiStatus> {
  const api = useApi();
  return useQuery({
    queryKey: ['itam', AI_PATH, 'status'],
    queryFn: async () =>
      (await api.request<{ data: AiStatus }>({ path: `${AI_PATH}/status` }))
        .data,
    staleTime: 5 * 60_000,
  });
}

/** What a form reading answers (`POST /itam/ai/read`). */
export interface AiReading {
  readonly reading: Record<string, unknown> | null;
  readonly said: string;
  /** The web was searched for it (a model's or product's reading). */
  readonly searched?: boolean;
}

export type AiReadingTask =
  | 'purchaseOrder'
  | 'purchaseLines'
  | 'model'
  | 'softwareProduct'
  | 'manufacturer'
  | 'deliveryDocument'
  | 'repairTriage'
  | 'disposalTriage'
  | 'categoryFields'
  | 'category'
  | 'repairReport'
  | 'disposalCertificate'
  | 'repairQuote';
