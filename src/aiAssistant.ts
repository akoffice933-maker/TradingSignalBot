import axios from 'axios';

import { TradingSignal } from './types';
import { logger } from './logger';

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string };
  }>;
  error?: unknown;
};

class AITradingAssistant {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly configuredModel: string;
  private readonly fallbackModels: string[];
  private workingModel: string | null = null;

  constructor() {
    this.apiKey = process.env.DEEPINFRA_API_KEY || '';
    this.baseUrl =
      process.env.DEEPINFRA_BASE_URL || 'https://api.deepinfra.com/v1/openai/chat/completions';
    this.configuredModel = process.env.AI_MODEL || 'Qwen/Qwen2.5-32B-Instruct';
    this.fallbackModels = (() => {
      const raw = (process.env.AI_MODEL_FALLBACKS || '').trim();
      if (!raw) {
        return [
          // Keep the configured default first.
          'Qwen/Qwen2.5-32B-Instruct',
          // Common OpenAI-compatible provider models (may vary by account/region).
          'meta-llama/Meta-Llama-3.1-70B-Instruct',
          'meta-llama/Meta-Llama-3.1-8B-Instruct',
          'mistralai/Mixtral-8x7B-Instruct-v0.1',
          'mistralai/Mistral-7B-Instruct-v0.2',
        ];
      }
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    })();
  }

  isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  async analyzeSignal(signal: TradingSignal): Promise<string | null> {
    if (!this.isEnabled()) return null;

    const prompt =
      'Ты опытный риск-менеджер и трейдер криптовалют. ' +
      'На вход ты получаешь JSON-объект сигнала с результатами нашего технического анализа ' +
      '(symbol, timeframe, entryPrice, stopLoss, takeProfit, confidence, liquiditySwept, gapZoneTested, patterns, reason и др.).\n\n' +
      'Поля отражают настоящие технические признаки:\n' +
      '- liquiditySwept = был ли захват ликвидности за локальными экстремумами;\n' +
      '- gapZoneTested = тестировалась ли зона дисбаланса (Fair Value Gap);\n' +
      '- patterns = найденные паттерны Price Action (pinbar, engulfing, inside_bar и т.п.);\n' +
      '- reason = короткое техническое резюме нашего алгоритма (тренд, ликвидность, FVG и паттерны).\n\n' +
      'Твоя задача — опираться именно на эти технические факторы и внятно их объяснять трейдеру.\n\n' +
      'Сформируй понятный комментарий по-русски для розничного трейдера, без жаргона и без финансовых обещаний. ' +
      'Формат ответа: 3–5 коротких абзацев или пунктов:\n' +
      '1) Кратко опиши идею сигнала: что за актив, какой таймфрейм и логика точки входа (с опорой на reason, liquiditySwept, gapZoneTested и patterns).\n' +
      '2) Объясни ключевые уровни: где ориентировочный риск (стоп-лосс) и где логичная инвалидация идеи.\n' +
      '3) Дай осторожные рекомендации по управлению риском (размер позиции, не превышать X% риска на сделку, желательно 0.5–1% капитала).\n' +
      '4) Отметь, в каких условиях сигнал лучше пропустить (например, сильная волатильность, новости, слабая уверенность).\n\n' +
      'Не используй императив вроде «покупай/продавай», не гарантируй прибыль, не называй сигнал тестовым или демонстрационным, ' +
      'не пиши, что он «не основан на техническом анализе». Пиши так, как будто смотришь на реальный технический сетап.';

    try {
      const modelsToTry = Array.from(
        new Set([this.workingModel, this.configuredModel, ...this.fallbackModels].filter(Boolean) as string[])
      );

      let lastError: unknown;
      for (const model of modelsToTry) {
        try {
          const r = await axios.post<ChatCompletionResponse>(
            this.baseUrl,
            {
              model,
              temperature: 0.2,
              messages: [
                { role: 'system', content: prompt },
                { role: 'user', content: JSON.stringify(signal) },
              ],
            },
            {
              timeout: 20_000,
              headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json',
              },
            }
          );

          const text = r.data?.choices?.[0]?.message?.content?.trim();
          if (!text) return null;

          this.workingModel = model;
          return text.length > 900 ? `${text.slice(0, 900)}…` : text;
        } catch (error: any) {
          lastError = error;
          const status = error?.response?.status;
          // DeepInfra often returns 404 when the model name is not available.
          if (status === 404) continue;
          throw error;
        }
      }

      throw lastError instanceof Error ? lastError : new Error(String(lastError));
    } catch (error) {
      const err: any = error;
      const status = err?.response?.status;
      if (status) {
        const hint =
          status === 401 || status === 403
            ? 'Check DEEPINFRA_API_KEY.'
          : status === 404
              ? `All AI models failed with 404. Set AI_MODEL to an available DeepInfra model (current: ${this.configuredModel}).`
              : '';
        logger.warn(`AI assistant failed (HTTP ${status}). ${hint}`.trim());
      } else {
        logger.warn(`AI assistant failed: ${error}`);
      }
      return null;
    }
  }
}

export const aiAssistant = new AITradingAssistant();
export default aiAssistant;
