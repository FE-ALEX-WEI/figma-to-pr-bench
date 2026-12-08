import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pricingData from './pricing.json' with { type: 'json' };

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PRICING_PATH = join(__dirname, 'pricing.json');

export type ProviderName = 'openai' | 'anthropic' | 'gemini';

export interface ModelPricingEntry {
  provider: ProviderName;
  inputPer1M: number;
  outputPer1M: number;
}

export interface ProviderCallOptions {
  provider: ProviderName;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64?: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface ProviderCallResult {
  rawText: string;
  code: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  costUsd: number;
}

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  pricingTable: Record<string, ModelPricingEntry> = pricingData.models as Record<string, ModelPricingEntry>,
): number {
  const entry = pricingTable[model];
  if (!entry) return 0;
  const cost = (inputTokens / 1_000_000) * entry.inputPer1M + (outputTokens / 1_000_000) * entry.outputPer1M;
  return Number(cost.toFixed(6));
}

export function extractFencedCode(raw: string): string {
  const match = /```(?:tsx|typescript|vue|html|jsx|js)?\s*\n([\s\S]*?)```/i.exec(raw);
  return match ? match[1]!.trim() : raw.trim();
}

export async function callModelProvider(opts: ProviderCallOptions): Promise<ProviderCallResult> {
  const pricing = JSON.parse(readFileSync(PRICING_PATH, 'utf8')) as {
    models: Record<string, ModelPricingEntry>;
  };

  if (opts.provider === 'openai') {
    const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is required for provider=openai');
    const baseUrl = (opts.baseUrl ?? process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');

    const userContent: unknown = opts.imageBase64
      ? [
          { type: 'text', text: opts.userPrompt },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${opts.imageBase64}` } },
        ]
      : opts.userPrompt;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0,
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI provider error ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const rawText = data.choices?.[0]?.message?.content ?? '';
    const inputTokens = data.usage?.prompt_tokens ?? 0;
    const outputTokens = data.usage?.completion_tokens ?? 0;
    return {
      rawText,
      code: extractFencedCode(rawText),
      usage: { inputTokens, outputTokens },
      costUsd: estimateCostUsd(opts.model, inputTokens, outputTokens, pricing.models),
    };
  }

  if (opts.provider === 'anthropic') {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is required for provider=anthropic');
    const baseUrl = (opts.baseUrl ?? 'https://api.anthropic.com/v1').replace(/\/+$/, '');

    const content: unknown[] = [];
    if (opts.imageBase64) {
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: 'image/png', data: opts.imageBase64 },
      });
    }
    content.push({ type: 'text', text: opts.userPrompt });

    const res = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: 4096,
        temperature: 0,
        system: opts.systemPrompt,
        messages: [{ role: 'user', content }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic provider error ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const rawText = data.content?.find((c) => c.type === 'text')?.text ?? '';
    const inputTokens = data.usage?.input_tokens ?? 0;
    const outputTokens = data.usage?.output_tokens ?? 0;
    return {
      rawText,
      code: extractFencedCode(rawText),
      usage: { inputTokens, outputTokens },
      costUsd: estimateCostUsd(opts.model, inputTokens, outputTokens, pricing.models),
    };
  }

  // gemini
  const apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is required for provider=gemini');
  const baseUrl = (opts.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const parts: unknown[] = [{ text: `${opts.systemPrompt}\n\n${opts.userPrompt}` }];
  if (opts.imageBase64) {
    parts.push({ inlineData: { mimeType: 'image/png', data: opts.imageBase64 } });
  }

  const res = await fetch(`${baseUrl}/models/${opts.model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      generationConfig: { temperature: 0 },
      contents: [{ role: 'user', parts }],
    }),
  });
  if (!res.ok) throw new Error(`Gemini provider error ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
  return {
    rawText,
    code: extractFencedCode(rawText),
    usage: { inputTokens, outputTokens },
    costUsd: estimateCostUsd(opts.model, inputTokens, outputTokens, pricing.models),
  };
}
