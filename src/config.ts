import { config as dotenvConfig } from 'dotenv';
import { Timeframe } from './types';

dotenvConfig();

interface TelegramConfig {
  token: string;
  chatId: string;
  adminId: string;
}

interface DatabaseConfig {
  uri: string;
  name: string;
}

interface BinanceConfig {
  apiKey: string;
  apiSecret: string;
  baseUrl: string;
}

interface ServerConfig {
  port: number;
}

interface LoggingConfig {
  level: 'debug' | 'info' | 'warn' | 'error';
}

interface TradingConfig {
  symbols: string[];
  timeframes: Timeframe[];
  minConfidence: number;
  riskPercent: number;
  defaultLeverage: number;
  minLiquidityThreshold: number;
}

export interface AppConfig {
  telegram: TelegramConfig;
  database: DatabaseConfig;
  binance: BinanceConfig;
  server: ServerConfig;
  logging: LoggingConfig;
  trading: TradingConfig;
  environment: 'development' | 'production' | 'test';
}

class Config implements AppConfig {
  telegram: TelegramConfig;
  database: DatabaseConfig;
  binance: BinanceConfig;
  server: ServerConfig;
  logging: LoggingConfig;
  trading: TradingConfig;
  environment: 'development' | 'production' | 'test';

  constructor() {
    this.telegram = {
      token: process.env.TELEGRAM_BOT_TOKEN || '',
      chatId: process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_ADMIN_ID || '',
      adminId: process.env.TELEGRAM_ADMIN_ID || '',
    };

    this.database = {
      uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/trading_signal_bot',
      name: process.env.MONGODB_DB_NAME || process.env.MONGODB_NAME || 'trading_signal_bot',
    };

    this.binance = {
      apiKey: process.env.BINANCE_API_KEY || '',
      apiSecret: process.env.BINANCE_API_SECRET || '',
      baseUrl: process.env.BINANCE_BASE_URL || 'https://api.binance.com',
    };

    this.server = {
      port: parseInt(process.env.PORT || '3000', 10),
    };

    this.logging = {
      level: (() => {
        const raw = (process.env.LOG_LEVEL || 'info').toLowerCase();
        const allowed: LoggingConfig['level'][] = ['debug', 'info', 'warn', 'error'];
        return allowed.includes(raw as LoggingConfig['level']) ? (raw as LoggingConfig['level']) : 'info';
      })(),
    };

    this.trading = {
      symbols: (process.env.DEFAULT_SYMBOLS || process.env.TRADING_SYMBOLS || 'BTCUSDT,ETHUSDT,BNBUSDT').split(','),
      timeframes: (process.env.TRADING_TIMEFRAMES || '15m,1h,4h,1d').split(',').map((tf) => tf.trim() as Timeframe),
      minConfidence: parseFloat(process.env.MIN_CONFIDENCE || '0.6'),
      riskPercent: parseFloat(process.env.RISK_PERCENT || '1'),
      defaultLeverage: parseInt(process.env.DEFAULT_LEVERAGE || '1', 10),
      minLiquidityThreshold: parseFloat(process.env.MIN_LIQUIDITY_THRESHOLD || '0.5'),
    };

    this.environment = (process.env.NODE_ENV as AppConfig['environment']) || 'development';

    this.validate();
  }

  private validate(): void {
    const errors: string[] = [];

    if (!this.telegram.token) {
      errors.push('TELEGRAM_BOT_TOKEN is required');
    }

    if (!this.database.uri) {
      errors.push('MONGODB_URI is required');
    }

    if (this.trading.riskPercent <= 0 || this.trading.riskPercent > 100) {
      errors.push('RISK_PERCENT must be between 0 and 100');
    }

    if (this.trading.minConfidence < 0 || this.trading.minConfidence > 1) {
      errors.push('MIN_CONFIDENCE must be between 0 and 1');
    }

    if (errors.length > 0) {
      throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
    }
  }

  /**
   * Проверка, запущен ли бот в режиме production
   */
  isProduction(): boolean {
    return this.environment === 'production';
  }

  /**
   * Проверка, запущен ли бот в режиме development
   */
  isDevelopment(): boolean {
    return this.environment === 'development';
  }

  /**
   * Проверка, запущен ли бот в режиме test
   */
  isTest(): boolean {
    return this.environment === 'test';
  }
}

export const config = new Config();
export default config;
