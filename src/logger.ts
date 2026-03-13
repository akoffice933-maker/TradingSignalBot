import fs from 'fs';
import path from 'path';
import winston from 'winston';

import { config } from './config';

const { combine, timestamp, printf, colorize, errors } = winston.format;

const logsDir = path.resolve(process.cwd(), 'logs');
fs.mkdirSync(logsDir, { recursive: true });

const baseFormat = combine(
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf((info) => {
    const { timestamp: ts, level, message, stack, ...meta } = info as any;
    const metaSuffix = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return `${ts} [${level}] ${stack ?? message}${metaSuffix}`;
  })
);

function createLogger(name: string, fileName?: string): winston.Logger {
  const transports: winston.transport[] = [
    new winston.transports.Console({
      level: config.logging.level,
      format: combine(colorize(), baseFormat),
    }),
  ];

  if (fileName) {
    transports.push(
      new winston.transports.File({
        filename: path.join(logsDir, fileName),
        level: config.logging.level,
        format: baseFormat,
      })
    );
  }

  return winston.createLogger({
    level: config.logging.level,
    defaultMeta: { logger: name },
    transports,
  });
}

export const logger = createLogger('app', 'combined.log');
export const tradingLogger = createLogger('trading', 'trading.log');
export const botLogger = createLogger('bot', 'bot.log');

export default logger;
