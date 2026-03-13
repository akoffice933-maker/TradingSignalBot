import mongoose from 'mongoose';
import { config } from './config';
import { logger } from './logger';
import { tradingBot } from './bot';
import { tradingStrategy } from './strategy';
import { binanceClient } from './binanceClient';
import { aiAssistant } from './aiAssistant';

/**
 * Главная точка входа приложения
 */
class Application {
  private isShuttingDown = false;
  private isAnalyzing = false;

  /**
   * Запуск приложения
   */
  async start(): Promise<void> {
    try {
      logger.info('Starting TradingSignalBot...');
      logger.info(`Environment: ${config.environment}`);
      const healthcheck = process.argv.includes('--healthcheck');
      const dataBackend = (process.env.DATA_BACKEND || 'mongo').toLowerCase();

      // Создаём директорию для логов
      this.ensureLogsDirectory();

      // Подключение к MongoDB
      if (dataBackend === 'memory') {
        logger.warn('DATA_BACKEND=memory: running without MongoDB persistence');
      } else {
        await this.connectToDatabase();
      }

      // Проверка подключения к Binance
      await this.checkBinanceConnection();

      if (healthcheck) {
        logger.info(`Healthcheck OK. AI enabled: ${aiAssistant.isEnabled()}`);
        process.exit(0);
      }

      // Запуск Telegram бота
      await this.startTelegramBot();

      // Запуск цикла анализа рынка
      this.startMarketAnalysisLoop();

      logger.info('Application started successfully');

      // Обработчики сигналов завершения
      this.setupShutdownHandlers();
    } catch (error) {
      logger.error(`Failed to start application: ${error}`);
      process.exit(1);
    }
  }

  /**
   * Подключение к MongoDB
   */
  private async connectToDatabase(): Promise<void> {
    try {
      await mongoose.connect(config.database.uri);
      logger.info('Connected to MongoDB');

      // Обработчики событий MongoDB
      mongoose.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected');
      });

      mongoose.connection.on('error', (error) => {
        logger.error(`MongoDB error: ${error}`);
      });
    } catch (error) {
      logger.error(`Failed to connect to MongoDB: ${error}`);
      throw error;
    }
  }

  /**
   * Проверка подключения к Binance
   */
  private async checkBinanceConnection(): Promise<void> {
    try {
      const isAvailable = await binanceClient.ping();
      if (isAvailable) {
        logger.info('Binance API is available');
      } else {
        logger.warn('Binance API ping failed, but continuing...');
      }
    } catch (error) {
      logger.warn(`Binance API check failed: ${error}`);
    }
  }

  /**
   * Запуск Telegram бота
   */
  private async startTelegramBot(): Promise<void> {
    try {
      await tradingBot.launch();
      logger.info('Telegram bot started');

      const adminChatId = config.telegram.adminId || config.telegram.chatId;
      if (adminChatId) {
        try {
          await tradingBot.sendMessage(
            adminChatId,
            `✅ TradingSignalBot запущен (${config.environment}). Команды: /start /ping /help`
          );
          logger.info(`Startup message sent to ${adminChatId}`);
        } catch (error) {
          logger.warn(`Failed to send startup message: ${error}`);
        }
      } else {
        logger.warn('No TELEGRAM_ADMIN_ID/TELEGRAM_CHAT_ID set for startup notification');
      }
    } catch (error) {
      logger.error(`Failed to start Telegram bot: ${error}`);
      throw error;
    }
  }

  /**
   * Запуск цикла анализа рынка
   */
  private startMarketAnalysisLoop(): void {
    const analysisInterval = 15 * 60 * 1000; // 15 минут

    logger.info(`Starting market analysis loop (interval: ${analysisInterval / 1000}s)`);

    // Немедленный первый запуск
    this.isAnalyzing = true;
    this.runMarketAnalysis().finally(() => {
      this.isAnalyzing = false;
    });

    // Затем по расписанию
    setInterval(() => {
      if (!this.isShuttingDown && !this.isAnalyzing) {
        this.isAnalyzing = true;
        this.runMarketAnalysis().finally(() => {
          this.isAnalyzing = false;
        });
      }
    }, analysisInterval);
  }

  /**
   * Запуск анализа рынка для всех символов
   */
  private async runMarketAnalysis(): Promise<void> {
    try {
      logger.info('Running market analysis...');

      for (const symbol of config.trading.symbols) {
        if (this.isShuttingDown) break;

        for (const timeframe of config.trading.timeframes) {
          if (this.isShuttingDown) break;

          try {
            const result = await tradingStrategy.analyze(symbol, timeframe);

            if (result.signal) {
              logger.info(
                `Signal generated for ${symbol} @ ${timeframe}: ${result.signal.type} @ ${result.signal.entryPrice}`
              );

              // Отправляем сигнал подписчикам
              const aiText = await aiAssistant.analyzeSignal(result.signal);
              await tradingBot.sendSignalToSubscribers(result.signal, aiText);
            }
          } catch (error) {
            logger.error(`Error analyzing ${symbol} @ ${timeframe}: ${error}`);
          }
        }
      }

      logger.info('Market analysis completed');
    } catch (error) {
      logger.error(`Market analysis error: ${error}`);
    }
  }

  /**
   * Создание директории для логов
   */
  private ensureLogsDirectory(): void {
    const fs = require('fs');
    const path = require('path');
    const logsDir = path.join(__dirname, '..', 'logs');

    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
      logger.info('Created logs directory');
    }
  }

  /**
   * Настройка обработчиков завершения
   */
  private setupShutdownHandlers(): void {
    const shutdown = async (signal: string) => {
      if (this.isShuttingDown) {
        logger.warn(`Received ${signal} during shutdown, forcing exit`);
        process.exit(1);
      }

      this.isShuttingDown = true;
      logger.info(`Received ${signal}, shutting down gracefully...`);

      try {
        // Остановка бота
        await tradingBot.stop();
        logger.info('Telegram bot stopped');

        // Закрытие подключения к MongoDB
        await mongoose.connection.close();
        logger.info('MongoDB connection closed');

        logger.info('Shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error(`Shutdown error: ${error}`);
        process.exit(1);
      }
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    // Обработка необработанных ошибок
    process.on('uncaughtException', (error) => {
      logger.error(`Uncaught exception: ${error}`);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error(`Unhandled rejection at ${promise}: ${reason}`);
    });
  }
}

// Запуск приложения
const app = new Application();
app.start().catch((error) => {
  logger.error(`Fatal error: ${error}`);
  process.exit(1);
});
