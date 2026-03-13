import mongoose, { Schema, Document, Model } from 'mongoose';
import { SignalType, SignalStatus, Timeframe, PriceActionPattern } from './types';

/**
 * Интерфейсы для документов MongoDB
 */

export interface ITradingSignal extends Document {
  symbol: string;
  type: SignalType;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  timeframe: Timeframe;
  confidence: number;
  patterns: PriceActionPattern[];
  liquiditySwept: boolean;
  gapZoneTested: boolean;
  status: SignalStatus;
  reason: string;
  createdAt: Date;
  updatedAt: Date;
  executedAt?: Date;
  executedPrice?: number;
  profitLoss?: number;
}

export interface IUser extends Document {
  chatId: string;
  username?: string;
  subscribed: boolean;
  language: string;
  createdAt: Date;
  lastActiveAt?: Date;
  preferredTimeframes?: string[];
}

export interface ITrade extends Document {
  signalId: mongoose.Types.ObjectId;
  symbol: string;
  type: SignalType;
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  takeProfit: number;
  quantity: number;
  leverage: number;
  status: 'open' | 'closed' | 'stopped';
  profitLoss?: number;
  openedAt: Date;
  closedAt?: Date;
  notes?: string;
}

export interface ISettings extends Document {
  key: string;
  value: unknown;
  updatedAt: Date;
}

/**
 * Схемы MongoDB
 */

const SignalSchema: Schema<ITradingSignal> = new Schema(
  {
    symbol: { type: String, required: true, index: true },
    type: { type: String, enum: ['long', 'short'], required: true },
    entryPrice: { type: Number, required: true },
    stopLoss: { type: Number, required: true },
    takeProfit: { type: Number, required: true },
    timeframe: { type: String, required: true },
    confidence: { type: Number, min: 0, max: 1, required: true },
    patterns: {
      type: [
        {
          type: { type: String, required: true },
          candleIndex: { type: Number, required: true },
          strength: { type: Number, min: 0, max: 1 },
          direction: { type: String, enum: ['bullish', 'bearish', 'neutral'] },
        },
      ],
      default: [],
    },
    liquiditySwept: { type: Boolean, default: false },
    gapZoneTested: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['active', 'executed', 'cancelled', 'stopped'],
      default: 'active',
    },
    reason: { type: String, required: true },
    executedAt: { type: Date },
    executedPrice: { type: Number },
    profitLoss: { type: Number },
  },
  {
    timestamps: true,
  }
);

const UserSchema: Schema<IUser> = new Schema(
  {
    chatId: { type: String, required: true, unique: true, index: true },
    username: { type: String },
    subscribed: { type: Boolean, default: true, index: true },
    language: { type: String, default: 'en' },
    lastActiveAt: { type: Date },
    preferredTimeframes: { type: [String], default: [] },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const TradeSchema: Schema<ITrade> = new Schema(
  {
    signalId: { type: Schema.Types.ObjectId, ref: 'Signal', required: true, index: true },
    symbol: { type: String, required: true, index: true },
    type: { type: String, enum: ['long', 'short'], required: true },
    entryPrice: { type: Number, required: true },
    exitPrice: { type: Number },
    stopLoss: { type: Number, required: true },
    takeProfit: { type: Number, required: true },
    quantity: { type: Number, required: true },
    leverage: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['open', 'closed', 'stopped'],
      default: 'open',
      index: true,
    },
    profitLoss: { type: Number },
    closedAt: { type: Date },
    notes: { type: String },
  },
  {
    timestamps: { createdAt: 'openedAt', updatedAt: false },
  }
);

const SettingsSchema: Schema<ISettings> = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
  },
  {
    timestamps: { updatedAt: true, createdAt: false },
  }
);

/**
 * Модели MongoDB
 */

export const SignalModel: Model<ITradingSignal> =
  mongoose.models.Signal || mongoose.model<ITradingSignal>('Signal', SignalSchema);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export const TradeModel: Model<ITrade> =
  mongoose.models.Trade || mongoose.model<ITrade>('Trade', TradeSchema);

export const SettingsModel: Model<ISettings> =
  mongoose.models.Settings || mongoose.model<ISettings>('Settings', SettingsSchema);

/**
 * CRUD операции для сигналов
 */

export const createSignal = async (data: Omit<ITradingSignal, '_id' | 'createdAt' | 'updatedAt'>) => {
  const signal = new SignalModel(data);
  return await signal.save();
};

export const getActiveSignals = async (symbol?: string) => {
  const query: Record<string, unknown> = { status: 'active' };
  if (symbol) {
    query.symbol = symbol;
  }
  return await SignalModel.find(query).sort({ createdAt: -1 });
};

export const getSignalById = async (id: string) => {
  return await SignalModel.findById(id);
};

export const updateSignalStatus = async (
  id: string,
  status: SignalStatus,
  executedPrice?: number,
  profitLoss?: number
) => {
  const update: Record<string, unknown> = { status };
  if (status === 'executed' || status === 'stopped') {
    update.executedAt = new Date();
  }
  if (executedPrice !== undefined) {
    update.executedPrice = executedPrice;
  }
  if (profitLoss !== undefined) {
    update.profitLoss = profitLoss;
  }
  return await SignalModel.findByIdAndUpdate(id, update, { new: true });
};

export const cancelSignal = async (id: string) => {
  return await SignalModel.findByIdAndUpdate(id, { status: 'cancelled' }, { new: true });
};

export const deleteOldSignals = async (days: number) => {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  return await SignalModel.deleteMany({
    createdAt: { $lt: cutoffDate },
    status: { $in: ['cancelled', 'executed', 'stopped'] },
  });
};

/**
 * CRUD операции для пользователей
 */

export const createUser = async (chatId: string, username?: string, language = 'en') => {
  const user = new UserModel({ chatId, username, language });
  return await user.save();
};

export const getUserByChatId = async (chatId: string) => {
  return await UserModel.findOne({ chatId });
};

export const updateUserSubscription = async (chatId: string, subscribed: boolean) => {
  return await UserModel.findOneAndUpdate(
    { chatId },
    { subscribed, lastActiveAt: new Date() },
    { new: true }
  );
};

export const updateUserPreferredTimeframes = async (chatId: string, timeframes: string[] | null) => {
  const update: Partial<IUser> = {
    lastActiveAt: new Date(),
    preferredTimeframes: timeframes ?? [],
  };
  return await UserModel.findOneAndUpdate({ chatId }, update, { new: true });
};

export const updateLastActiveAt = async (chatId: string) => {
  return await UserModel.findOneAndUpdate({ chatId }, { lastActiveAt: new Date() }, { new: true });
};

export const getSubscribedUsers = async () => {
  return await UserModel.find({ subscribed: true });
};

export const getAllUsers = async () => {
  return await UserModel.find().sort({ createdAt: -1 });
};

/**
 * CRUD операции для сделок
 */

export const createTrade = async (data: Omit<ITrade, '_id' | 'openedAt'>) => {
  const trade = new TradeModel(data);
  return await trade.save();
};

export const getOpenTrades = async (symbol?: string) => {
  const query: Record<string, unknown> = { status: 'open' };
  if (symbol) {
    query.symbol = symbol;
  }
  return await TradeModel.find(query).sort({ openedAt: -1 });
};

export const getTradeById = async (id: string) => {
  return await TradeModel.findById(id);
};

export const closeTrade = async (id: string, exitPrice: number, profitLoss: number, notes?: string) => {
  return await TradeModel.findByIdAndUpdate(
    id,
    {
      status: 'closed',
      exitPrice,
      profitLoss,
      closedAt: new Date(),
      notes,
    },
    { new: true }
  );
};

export const stopTrade = async (id: string, exitPrice: number, profitLoss: number, notes?: string) => {
  return await TradeModel.findByIdAndUpdate(
    id,
    {
      status: 'stopped',
      exitPrice,
      profitLoss,
      closedAt: new Date(),
      notes,
    },
    { new: true }
  );
};

export const getTradeHistory = async (limit = 50) => {
  return await TradeModel.find({ status: { $in: ['closed', 'stopped'] } })
    .sort({ closedAt: -1 })
    .limit(limit);
};

/**
 * CRUD операции для настроек
 */

export const getSettings = async (key: string) => {
  const settings = await SettingsModel.findOne({ key });
  return settings?.value ?? null;
};

export const updateSettings = async (key: string, value: unknown) => {
  return await SettingsModel.findOneAndUpdate({ key }, { key, value }, { new: true, upsert: true });
};

export const getAllSettings = async () => {
  const settings = await SettingsModel.find();
  return Object.fromEntries(settings.map((s) => [s.key, s.value]));
};
