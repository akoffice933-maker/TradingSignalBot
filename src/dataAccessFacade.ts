import type { Timeframe, TradingSignal } from './types';
import fs from 'fs';
import path from 'path';

import {
  createSignal as createSignalDb,
  createUser as createUserDb,
  getActiveSignals as getActiveSignalsDb,
  getSubscribedUsers as getSubscribedUsersDb,
  getTradeHistory as getTradeHistoryDb,
  getUserByChatId as getUserByChatIdDb,
  updateUserSubscription as updateUserSubscriptionDb,
  updateUserPreferredTimeframes as updateUserPreferredTimeframesDb,
  type ITradingSignal,
} from './dataAccess';

type User = {
  chatId: string;
  username?: string;
  subscribed: boolean;
  language: string;
  createdAt: Date;
  preferredTimeframes?: Timeframe[];
};
type Trade = {
  symbol: string;
  type: string;
  entryPrice: number;
  exitPrice?: number;
  profitLoss?: number;
  openedAt: Date;
};

const memory = {
  users: new Map<string, User>(),
  signals: [] as TradingSignal[],
  trades: [] as Trade[],
};

function useMemory(): boolean {
  return (process.env.DATA_BACKEND || '').toLowerCase() === 'memory';
}

const dataDir = path.resolve(process.cwd(), 'data');
const memoryPath = path.join(dataDir, 'memory.json');

let loaded = false;
let saveTimer: NodeJS.Timeout | undefined;

function safeMkdir(): void {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch {
    // ignore
  }
}

function loadOnce(): void {
  if (loaded || !useMemory()) return;
  loaded = true;

  try {
    if (!fs.existsSync(memoryPath)) return;
    const raw = fs.readFileSync(memoryPath, 'utf-8');
    const parsed = JSON.parse(raw);

    const users = Array.isArray(parsed?.users) ? parsed.users : [];
    for (const u of users) {
      if (!u?.chatId) continue;
      memory.users.set(String(u.chatId), {
        chatId: String(u.chatId),
        username: u.username ? String(u.username) : undefined,
        subscribed: Boolean(u.subscribed),
        language: u.language ? String(u.language) : 'en',
        preferredTimeframes: Array.isArray(u.preferredTimeframes)
          ? (u.preferredTimeframes as Timeframe[])
          : undefined,
        createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
      });
    }
  } catch {
    // ignore corrupt file
  }
}

function scheduleSave(): void {
  if (!useMemory()) return;
  if (saveTimer) return;

  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    try {
      safeMkdir();
      const payload = {
        users: Array.from(memory.users.values()).map((u) => ({
          ...u,
          createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : new Date().toISOString(),
        })),
      };
      fs.writeFileSync(memoryPath, JSON.stringify(payload, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }, 500);
}

export async function createUser(chatId: string, username?: string, language = 'en') {
  loadOnce();
  if (!useMemory()) return await createUserDb(chatId, username, language);
  const user: User = {
    chatId,
    username,
    subscribed: true,
    language,
    createdAt: new Date(),
  };
  memory.users.set(chatId, user);
  scheduleSave();
  return user;
}

export async function getUserByChatId(chatId: string) {
  loadOnce();
  if (!useMemory()) return await getUserByChatIdDb(chatId);
  return memory.users.get(chatId) ?? null;
}

export async function updateUserSubscription(chatId: string, subscribed: boolean) {
  loadOnce();
  if (!useMemory()) return await updateUserSubscriptionDb(chatId, subscribed);
  const existing = memory.users.get(chatId);
  if (existing) {
    existing.subscribed = subscribed;
  } else {
    memory.users.set(chatId, {
      chatId,
      subscribed,
      language: 'en',
      createdAt: new Date(),
    });
  }
  scheduleSave();
}

export async function updateUserPreferredTimeframes(chatId: string, timeframes: Timeframe[] | null) {
  loadOnce();
  if (!useMemory()) {
    return await updateUserPreferredTimeframesDb(chatId, timeframes ? timeframes.map(String) : null);
  }
  const existing = memory.users.get(chatId);
  if (existing) {
    existing.preferredTimeframes = timeframes ?? undefined;
  } else {
    memory.users.set(chatId, {
      chatId,
      subscribed: true,
      language: 'en',
      createdAt: new Date(),
      preferredTimeframes: timeframes ?? undefined,
    });
  }
  scheduleSave();
}

export async function getSubscribedUsers() {
  loadOnce();
  if (!useMemory()) return await getSubscribedUsersDb();
  return Array.from(memory.users.values()).filter((u) => u.subscribed);
}

export async function createSignal(signal: Omit<any, '_id' | 'createdAt' | 'updatedAt'>) {
  if (!useMemory()) return await createSignalDb(signal);
  const normalized: TradingSignal = {
    symbol: signal.symbol,
    type: signal.type,
    entryPrice: signal.entryPrice,
    stopLoss: signal.stopLoss,
    takeProfit: signal.takeProfit,
    timeframe: signal.timeframe,
    confidence: signal.confidence,
    patterns: signal.patterns ?? [],
    liquiditySwept: Boolean(signal.liquiditySwept),
    gapZoneTested: Boolean(signal.gapZoneTested),
    timestamp: new Date(),
    status: signal.status ?? 'active',
    reason: signal.reason ?? '',
  };
  memory.signals.unshift(normalized);
  return normalized;
}

function normalizeDbSignal(s: ITradingSignal): TradingSignal {
  return {
    symbol: s.symbol,
    type: s.type,
    entryPrice: s.entryPrice,
    stopLoss: s.stopLoss,
    takeProfit: s.takeProfit,
    timeframe: s.timeframe,
    confidence: s.confidence,
    patterns: Array.isArray(s.patterns) ? s.patterns : [],
    liquiditySwept: Boolean(s.liquiditySwept),
    gapZoneTested: Boolean(s.gapZoneTested),
    timestamp: s.createdAt instanceof Date ? s.createdAt : new Date(s.createdAt),
    status: s.status,
    reason: s.reason,
  };
}

export async function getActiveSignals(symbol?: string): Promise<TradingSignal[]> {
  if (!useMemory()) {
    const dbSignals = (await getActiveSignalsDb(symbol)) as unknown as ITradingSignal[];
    return dbSignals.map(normalizeDbSignal);
  }
  return memory.signals.filter((s) => s.status === 'active' && (!symbol || s.symbol === symbol)).slice(0, 100);
}

export async function getTradeHistory(limit = 10) {
  if (!useMemory()) return await getTradeHistoryDb(limit);
  return memory.trades.slice(0, limit);
}
