import axios, { AxiosInstance, AxiosResponse } from 'axios';

import { config } from './config';
import { logger } from './logger';
import { Candle } from './types';

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getBaseUrls(): string[] {
  const listRaw = (process.env.BINANCE_BASE_URLS || '').trim();
  const single = (process.env.BINANCE_BASE_URL || '').trim();
  const preferVision = (process.env.BINANCE_PREFER_VISION || '').trim() === '1';

  const defaults = [
    // Fallbacks (useful when `api.binance.com` returns 451 in some regions)
    'https://data-api.binance.vision',
    'https://api.binance.com',
  ];

  const urls = [
    ...(listRaw ? listRaw.split(',') : []),
    ...(single ? [single] : []),
    ...(preferVision ? defaults : []),
    config.binance.baseUrl,
    ...(!preferVision ? defaults : []),
  ]
    .map(normalizeBaseUrl)
    .filter(Boolean);

  return Array.from(new Set(urls));
}

export class BinanceClient {
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly baseUrls: string[];
  private readonly clients: Map<string, AxiosInstance>;
  private readonly blockedUntilMs: Map<string, number>;

  constructor() {
    this.apiKey = config.binance.apiKey;
    this.apiSecret = config.binance.apiSecret;
    this.baseUrls = getBaseUrls();
    this.clients = new Map();
    this.blockedUntilMs = new Map();
  }

  private getClient(baseUrl: string): AxiosInstance {
    const existing = this.clients.get(baseUrl);
    if (existing) return existing;

    const headers: Record<string, string> = {};
    if (this.apiKey) headers['X-MBX-APIKEY'] = this.apiKey;

    const client = axios.create({
      baseURL: baseUrl,
      timeout: 12_000,
      headers,
    });

    this.clients.set(baseUrl, client);
    return client;
  }

  private async tryRequest<T>(
    path: string,
    params: Record<string, unknown>
  ): Promise<AxiosResponse<T>> {
    let lastError: unknown;

    for (const baseUrl of this.baseUrls) {
      const blockedUntil = this.blockedUntilMs.get(baseUrl) ?? 0;
      if (blockedUntil > Date.now()) {
        continue;
      }

      const client = this.getClient(baseUrl);
      try {
        return await client.get<T>(path, { params });
      } catch (error: any) {
        lastError = error;
        const status = error?.response?.status;
        if (status === 451) {
          // Cache block to avoid spamming logs and wasting requests.
          this.blockedUntilMs.set(baseUrl, Date.now() + 60 * 60 * 1000);
          logger.warn(`Binance endpoint blocked (451): ${baseUrl}`);
          continue;
        }

        // Try next endpoint on network errors/timeouts too
        const code = error?.code;
        if (code === 'ECONNABORTED' || code === 'ENOTFOUND' || code === 'ECONNRESET') {
          logger.warn(`Binance endpoint failed (${code}): ${baseUrl}`);
          continue;
        }

        // Other HTTP errors: do not loop endlessly across endpoints
        throw error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async getCandles(sym: string, tf: string, lim = 100): Promise<Candle[]> {
    const r = await this.tryRequest<any[]>('/api/v3/klines', { symbol: sym, interval: tf, limit: lim });
    return (r.data ?? []).map((c: any) => ({
      timestamp: c[0],
      open: parseFloat(c[1]),
      high: parseFloat(c[2]),
      low: parseFloat(c[3]),
      close: parseFloat(c[4]),
      volume: parseFloat(c[5]),
    }));
  }

  async getPrice(sym: string): Promise<number> {
    const r = await this.tryRequest<{ price: string }>('/api/v3/ticker/price', { symbol: sym });
    return parseFloat((r.data as any)?.price);
  }

  async ping(): Promise<boolean> {
    try {
      await this.tryRequest('/api/v3/ping', {});
      return true;
    } catch {
      return false;
    }
  }
}

export const binanceClient = new BinanceClient();
export default binanceClient;
