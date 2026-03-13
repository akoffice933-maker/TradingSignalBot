import { Telegraf, Context, Markup } from 'telegraf';
import { config } from './config';
import { botLogger } from './logger';
import { aiAssistant } from './aiAssistant';
import {
  createUser,
  getUserByChatId,
  updateUserSubscription,
  updateUserPreferredTimeframes,
  getSubscribedUsers,
  getActiveSignals,
  getTradeHistory,
} from './dataAccessFacade';
import { TradingSignal } from './types';

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timeoutId: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });

  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

/**
 * Класс для управления Telegram ботом
 */
export class TradingBot {
  private bot: Telegraf<Context>;
  private chatId: string;

  constructor() {
    this.chatId = config.telegram.chatId;
    this.bot = new Telegraf(config.telegram.token);

    this.setupCommands();
    this.setupMiddleware();
    this.setupErrorHandler();
  }

  /**
   * Настройка команд бота
   */
  private setupCommands(): void {
    // Команда /ping (диагностика)
    this.bot.command('ping', async (ctx) => {
      try {
        await ctx.reply('pong');
      } catch (error) {
        botLogger.error(`Error in /ping: ${error}`);
      }
    });

    // Команда /id (диагностика)
    this.bot.command('id', async (ctx) => {
      try {
        await ctx.reply(`chatId: ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in /id: ${error}`);
      }
    });

    // Команда /testsignal (проверка отправки + AI, с выбором монеты)
    this.bot.command('testsignal', async (ctx) => {
      try {
        const adminId = (config.telegram.adminId || '').trim();
        const callerId = ctx.chat.id.toString();
        if (adminId && callerId !== adminId) {
          await ctx.reply('Недостаточно прав.');
          return;
        }

        await ctx.reply(
          '🔬 Тест сигнала.\n\nВыберите монету для тестового сигнала, чтобы посмотреть формат сообщения и комментарий ИИ.',
          Markup.inlineKeyboard([
            [
              Markup.button.callback('BTCUSDT', 'testsignal:BTCUSDT'),
              Markup.button.callback('ETHUSDT', 'testsignal:ETHUSDT'),
              Markup.button.callback('BNBUSDT', 'testsignal:BNBUSDT'),
            ],
          ])
        );
      } catch (error) {
        botLogger.error(`Error in /testsignal: ${error}`);
        await ctx.reply('❌ Ошибка в /testsignal.');
      }
    });

    // Обработчики выбора монеты для тестового сигнала
    this.bot.action(/^testsignal:(.+)$/, async (ctx: any) => {
      try {
        const adminId = (config.telegram.adminId || '').trim();
        const callerId = ctx.chat?.id?.toString();
        if (adminId && callerId && callerId !== adminId) {
          await ctx.answerCbQuery('Недостаточно прав.');
          return;
        }

        const symbol = String(ctx.match[1] || 'BTCUSDT').toUpperCase();

        // Простейшие тестовые параметры для разных монет
        const basePriceMap: Record<string, number> = {
          BTCUSDT: 65000,
          ETHUSDT: 2500,
          BNBUSDT: 600,
        };
        const entry = basePriceMap[symbol] ?? 100;
        const stop = entry * 0.985;
        const take = entry * 1.03;

        const signal: TradingSignal = {
          symbol,
          type: 'long',
          entryPrice: entry,
          stopLoss: stop,
          takeProfit: take,
          timeframe: '15m',
          confidence: 0.75,
          patterns: [
            {
              type: 'engulfing',
              candleIndex: 0,
              strength: 0.8,
              direction: 'bullish',
            },
          ],
          liquiditySwept: true,
          gapZoneTested: true,
          timestamp: new Date(),
          status: 'active',
          reason:
            'Восходящий контекст на 4H; захват ликвидности над локальными максимумами; тест зоны дисбаланса (FVG); бычье поглощение на 15m.',
        };

        const aiText = await aiAssistant.analyzeSignal(signal);
        const message = this.formatSignalMessage(signal, aiText);

        await ctx.answerCbQuery('Тестовый сигнал сформирован');
        await ctx.reply(message);
      } catch (error) {
        botLogger.error(`Error in testsignal action: ${error}`);
        try {
          await ctx.answerCbQuery('Ошибка при формировании тестсигнала');
        } catch {
          // ignore
        }
      }
    });

    // Команда /start
    this.bot.start(async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const username = ctx.from.username;

        // Создаём или обновляем пользователя
        const existingUser = await getUserByChatId(chatId);
        if (existingUser) {
          await updateUserSubscription(chatId, true);
        } else {
          await createUser(chatId, username, 'en');
        }

        await ctx.reply(
          '👋 Добро пожаловать в TradingSignalBot!\n\n' +
            '📊 Этот бот отправляет торговые сигналы на основе Price Action и Smart Money Concepts.\n\n' +
            'Используйте команды:\n' +
            '/signals - Последние активные сигналы\n' +
            '/subscribe - Подписаться на сигналы\n' +
            '/unsubscribe - Отписаться от сигналов\n' +
            '/history - История сделок\n' +
            '/ping - Проверка связи\n' +
            '/id - Узнать chatId\n' +
            '/help - Помощь'
        );

        botLogger.info(`User started bot: ${chatId} (${username})`);
      } catch (error) {
        botLogger.error(`Error in /start: ${error}`);
      }
    });

    // Команда /subscribe
    this.bot.command('subscribe', async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const user = await getUserByChatId(chatId);

        if (user) {
          if (user.subscribed) {
            await ctx.reply('✅ Вы уже подписаны на сигналы.');
          } else {
            await updateUserSubscription(chatId, true);
            await ctx.reply('✅ Вы снова подписаны на сигналы!');
          }
        } else {
          await createUser(chatId, ctx.from.username, 'en');
          await ctx.reply('✅ Вы подписаны на сигналы!');
        }

        botLogger.info(`User subscribed: ${chatId}`);
      } catch (error) {
        botLogger.error(`Error in /subscribe: ${error}`);
        await ctx.reply('❌ Произошла ошибка. Попробуйте позже.');
      }
    });

    // Команда /unsubscribe
    this.bot.command('unsubscribe', async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const user = await getUserByChatId(chatId);

        if (user) {
          await updateUserSubscription(chatId, false);
          await ctx.reply('❌ Вы отписаны от сигналов.');
        } else {
          await ctx.reply('❌ Вы не были подписаны.');
        }

        botLogger.info(`User unsubscribed: ${chatId}`);
      } catch (error) {
        botLogger.error(`Error in /unsubscribe: ${error}`);
        await ctx.reply('❌ Произошла ошибка. Попробуйте позже.');
      }
    });

    // Команда /signals
    this.bot.command('signals', async (ctx) => {
      try {
        const signals = await getActiveSignals();

        if (signals.length === 0) {
          await ctx.reply('📭 Нет активных сигналов.');
          return;
        }

        for (const signal of signals.slice(0, 5)) {
          const message = this.formatSignalMessage(signal);
          await ctx.reply(message);
        }

        botLogger.info(`User requested signals: ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in /signals: ${error}`);
        await ctx.reply('❌ Произошла ошибка при получении сигналов.');
      }
    });

    // Команда /history
    this.bot.command('history', async (ctx) => {
      try {
        const trades = await getTradeHistory(10);

        if (trades.length === 0) {
          await ctx.reply('📭 Нет истории сделок.');
          return;
        }

        let message = '📊 История сделок (последние 10):\n\n';
        for (const trade of trades) {
          const profit = trade.profitLoss ?? 0;
          const profitEmoji = profit >= 0 ? '🟢' : '🔴';
          message += `${profitEmoji} ${trade.symbol} ${trade.type.toUpperCase()}\n`;
          message += `Вход: ${trade.entryPrice} | Выход: ${trade.exitPrice ?? '-'}\n`;
          message += `P&L: ${profit.toFixed(2)}%\n\n`;
        }

        await ctx.reply(message);

        botLogger.info(`User requested history: ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in /history: ${error}`);
        await ctx.reply('❌ Произошла ошибка при получении истории.');
      }
    });

    // Команда /help
    this.bot.command('help', async (ctx) => {
      try {
        await ctx.reply(
          '📖 Помощь:\n\n' +
            'Бот анализирует рынок используя:\n' +
            '• Price Action паттерны\n' +
            '• Smart Money Concepts\n' +
            '• Уровни ликвидности\n' +
            '• Зоны Fair Value Gap\n\n' +
            'Таймфреймы анализа:\n' +
            '• 4H - для поиска ликвидности и зон ГВ\n' +
            '• 15M - для поиска точки входа\n\n' +
            'Команды:\n' +
            '/start - Запустить бота\n' +
            '/subscribe - Подписаться на сигналы\n' +
            '/unsubscribe - Отписаться от сигналов\n' +
            '/signals - Последние активные сигналы\n' +
            '/history - История сделок\n' +
            '/menu - Показать удобное меню\n' +
            '/ping - Проверка связи\n' +
            '/id - Узнать chatId\n' +
            '/help - Эта справка'
        );

        botLogger.info(`User requested help: ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in /help: ${error}`);
      }
    });

    // Команда /menu - показывает наглядное меню с основными действиями
    this.bot.command('menu', async (ctx) => {
      try {
        await ctx.reply(
          '📋 Главное меню:\n' +
            'Выберите нужное действие с кнопок ниже.\n\n' +
            '• 📈 Сигналы — последние активные сигналы\n' +
            '• 📜 История — последние закрытые сделки\n' +
            '• ✅ Подписаться — начать получать сигналы\n' +
            '• 🚫 Отписаться — перестать получать сигналы\n' +
            '• 🧪 Тест сигнала — пример сигнала + совет ИИ\n' +
            '• ⏱ Таймфреймы — какие сигналы отправлять вам\n' +
            '• ℹ️ Статус — общее состояние бота\n' +
            '• ❓ Помощь — краткая справка по боту',
          {
            reply_markup: {
              keyboard: [
                [
                  { text: '📈 Сигналы' },
                  { text: '📜 История' },
                ],
                [
                  { text: '✅ Подписаться' },
                  { text: '🚫 Отписаться' },
                ],
                [
                  { text: '🧪 Тест сигнала' },
                  { text: '⏱ Таймфреймы' },
                ],
                [
                  { text: 'ℹ️ Статус' },
                  { text: '❓ Помощь' },
                ],
              ],
              resize_keyboard: true,
              one_time_keyboard: false,
            },
          }
        );
      } catch (error) {
        botLogger.error(`Error in /menu: ${error}`);
      }
    });

    // Обработчики нажатий на русские кнопки меню (вызывают ту же логику, что и команды)
    this.bot.hears('📈 Сигналы', async (ctx) => {
      try {
        const signals = await getActiveSignals();

        if (signals.length === 0) {
          await ctx.reply('📭 Нет активных сигналов.');
          return;
        }

        for (const signal of signals.slice(0, 5)) {
          const message = this.formatSignalMessage(signal);
          await ctx.reply(message);
        }

        botLogger.info(`User requested signals (menu): ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in menu signals: ${error}`);
        await ctx.reply('❌ Произошла ошибка при получении сигналов.');
      }
    });

    this.bot.hears('📜 История', async (ctx) => {
      try {
        const trades = await getTradeHistory(10);

        if (trades.length === 0) {
          await ctx.reply('📭 Нет истории сделок.');
          return;
        }

        let message = '📊 История сделок (последние 10):\n\n';
        for (const trade of trades) {
          const profit = trade.profitLoss ?? 0;
          const profitEmoji = profit >= 0 ? '🟢' : '🔴';
          message += `${profitEmoji} ${trade.symbol} ${trade.type.toUpperCase()}\n`;
          message += `Вход: ${trade.entryPrice} | Выход: ${trade.exitPrice ?? '-'}\n`;
          message += `P&L: ${profit.toFixed(2)}%\n\n`;
        }

        await ctx.reply(message);

        botLogger.info(`User requested history (menu): ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in menu history: ${error}`);
        await ctx.reply('❌ Произошла ошибка при получении истории.');
      }
    });

    this.bot.hears('✅ Подписаться', async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const user = await getUserByChatId(chatId);

        if (user) {
          if (user.subscribed) {
            await ctx.reply('✅ Вы уже подписаны на сигналы.');
          } else {
            await updateUserSubscription(chatId, true);
            await ctx.reply('✅ Вы снова подписаны на сигналы!');
          }
        } else {
          await createUser(chatId, ctx.from.username, 'en');
          await ctx.reply('✅ Вы подписаны на сигналы!');
        }

        botLogger.info(`User subscribed (menu): ${chatId}`);
      } catch (error) {
        botLogger.error(`Error in menu subscribe: ${error}`);
        await ctx.reply('❌ Произошла ошибка. Попробуйте позже.');
      }
    });

    this.bot.hears('🚫 Отписаться', async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const user = await getUserByChatId(chatId);

        if (user) {
          await updateUserSubscription(chatId, false);
          await ctx.reply('❌ Вы отписаны от сигналов.');
        } else {
          await ctx.reply('❌ Вы не были подписаны.');
        }

        botLogger.info(`User unsubscribed (menu): ${chatId}`);
      } catch (error) {
        botLogger.error(`Error in menu unsubscribe: ${error}`);
        await ctx.reply('❌ Произошла ошибка. Попробуйте позже.');
      }
    });

    this.bot.hears('🧪 Тест сигнала', async (ctx) => {
      try {
        const adminId = (config.telegram.adminId || '').trim();
        const callerId = ctx.chat.id.toString();
        if (adminId && callerId !== adminId) {
          await ctx.reply('Недостаточно прав.');
          return;
        }

        await ctx.reply(
          '🔬 Тест сигнала.\n\nВыберите монету для тестового сигнала, чтобы посмотреть формат сообщения и комментарий ИИ.',
          Markup.inlineKeyboard([
            [
              Markup.button.callback('BTCUSDT', 'testsignal:BTCUSDT'),
              Markup.button.callback('ETHUSDT', 'testsignal:ETHUSDT'),
              Markup.button.callback('BNBUSDT', 'testsignal:BNBUSDT'),
            ],
          ])
        );
      } catch (error) {
        botLogger.error(`Error in menu testsignal: ${error}`);
        await ctx.reply('❌ Ошибка в тестовом сигнале.');
      }
    });

    this.bot.hears('⏱ Таймфреймы', async (ctx) => {
      try {
        await ctx.reply(
          '⚙️ Настройки таймфрейма:\n\n' +
            'Выберите, какие сигналы вы хотите получать.\n' +
            'Можно выбрать один вариант, либо «Все таймфреймы».\n\n' +
            'Текущие варианты:\n' +
            '• 15m — внутридневные быстрые сигналы\n' +
            '• 1h — более спокойные внутридневные\n' +
            '• 4h — свинг‑сигналы\n' +
            '• 1d — среднесрок\n\n' +
            'Нажмите кнопку ниже:',
          {
            reply_markup: {
              keyboard: [
                [{ text: '/tf_15m' }, { text: '/tf_1h' }],
                [{ text: '/tf_4h' }, { text: '/tf_1d' }],
                [{ text: '/tf_all' }],
              ],
              resize_keyboard: true,
              one_time_keyboard: false,
            },
          }
        );
      } catch (error) {
        botLogger.error(`Error in menu timeframe: ${error}`);
        await ctx.reply('❌ Не удалось открыть настройки таймфрейма.');
      }
    });

    this.bot.hears('ℹ️ Статус', async (ctx) => {
      try {
        const subscribedUsers = await getSubscribedUsers();
        const activeSignals = await getActiveSignals();

        const message =
          '📊 Статус бота:\n\n' +
          `👥 Подписчиков: ${subscribedUsers.length}\n` +
          `📈 Активных сигналов: ${activeSignals.length}\n` +
          `🤖 Статус: Работает\n`;

        await ctx.reply(message);

        botLogger.info(`User requested status (menu): ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in menu status: ${error}`);
        await ctx.reply('❌ Произошла ошибка при получении статуса.');
      }
    });

    this.bot.hears('❓ Помощь', async (ctx) => {
      try {
        await ctx.reply(
          '📖 Помощь:\n\n' +
            'Бот анализирует рынок используя:\n' +
            '• Price Action паттерны\n' +
            '• Smart Money Concepts\n' +
            '• Уровни ликвидности\n' +
            '• Зоны Fair Value Gap\n\n' +
            'Основные команды:\n' +
            '/signals - Последние активные сигналы\n' +
            '/subscribe - Подписаться на сигналы\n' +
            '/unsubscribe - Отписаться от сигналов\n' +
            '/history - История сделок\n' +
            '/timeframe - Настройка таймфреймов\n' +
            '/status - Статус бота\n' +
            '/menu - Удобное меню с кнопками\n'
        );

        botLogger.info(`User requested help (menu): ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in menu help: ${error}`);
      }
    });

    // Команда /timeframe - выбор предпочитаемых таймфреймов
    this.bot.command('timeframe', async (ctx) => {
      try {
        await ctx.reply(
          '⚙️ Настройки таймфрейма:\n\n' +
            'Выберите, какие сигналы вы хотите получать.\n' +
            'Можно выбрать один вариант, либо «Все таймфреймы».\n\n' +
            'Текущие варианты:\n' +
            '• 15m — внутридневные быстрые сигналы\n' +
            '• 1h — более спокойные внутридневные\n' +
            '• 4h — свинг‑сигналы\n' +
            '• 1d — среднесрок\n\n' +
            'Нажмите кнопку ниже:',
          {
            reply_markup: {
              keyboard: [
                [{ text: '/tf_15m' }, { text: '/tf_1h' }],
                [{ text: '/tf_4h' }, { text: '/tf_1d' }],
                [{ text: '/tf_all' }],
              ],
              resize_keyboard: true,
              one_time_keyboard: false,
            },
          }
        );
      } catch (error) {
        botLogger.error(`Error in /timeframe: ${error}`);
      }
    });

    const setTf = async (ctx: any, tfs: string[] | null, label: string) => {
      try {
        const chatId = ctx.chat.id.toString();
        await updateUserPreferredTimeframes(chatId, tfs as any);
        if (!tfs) {
          await ctx.reply('✅ Вы будете получать сигналы по всем таймфреймам (как в настройках бота).');
        } else {
          await ctx.reply(`✅ Таймфрейм(ы) обновлены: ${label}.`);
        }
      } catch (error) {
        botLogger.error(`Error in timeframe setting: ${error}`);
        await ctx.reply('❌ Не удалось сохранить настройки таймфрейма. Попробуйте позже.');
      }
    };

    this.bot.command('tf_15m', async (ctx) => setTf(ctx, ['15m'], '15m'));
    this.bot.command('tf_1h', async (ctx) => setTf(ctx, ['1h'], '1h'));
    this.bot.command('tf_4h', async (ctx) => setTf(ctx, ['4h'], '4h'));
    this.bot.command('tf_1d', async (ctx) => setTf(ctx, ['1d'], '1d'));
    this.bot.command('tf_all', async (ctx) => setTf(ctx, null, 'все таймфреймы'));

    // Команда /status
    this.bot.command('status', async (ctx) => {
      try {
        const subscribedUsers = await getSubscribedUsers();
        const activeSignals = await getActiveSignals();

        const message =
          '📊 Статус бота:\n\n' +
          `👥 Подписчиков: ${subscribedUsers.length}\n` +
          `📈 Активных сигналов: ${activeSignals.length}\n` +
          `🤖 Статус: Работает\n`;

        await ctx.reply(message);

        botLogger.info(`User requested status: ${ctx.chat.id}`);
      } catch (error) {
        botLogger.error(`Error in /status: ${error}`);
      }
    });

    // Любой текст (чтобы пользователь видел, что бот живой)
    this.bot.on('text', async (ctx) => {
      try {
        const text = (ctx.message as any)?.text?.trim?.() ?? '';
        if (text.startsWith('/')) return;

        await ctx.reply(
          'Я на связи. Используйте команды:\n' +
            '/start\n' +
            '/signals\n' +
            '/subscribe\n' +
            '/unsubscribe\n' +
            '/history\n' +
            '/ping\n' +
            '/help'
        );
      } catch (error) {
        botLogger.error(`Error in text handler: ${error}`);
      }
    });
  }

  /**
   * Настройка middleware
   */
  private setupMiddleware(): void {
    // Middleware для логирования всех сообщений
    this.bot.use(async (ctx, next) => {
      const chatId = ctx.chat?.id;
      const text =
        ctx.message && typeof (ctx.message as any).text === 'string'
          ? ((ctx.message as any).text as string)
          : undefined;
      if (process.env.TELEGRAM_TRACE === '1') {
        botLogger.info(`Update from ${chatId ?? 'unknown'}: ${text ?? 'non-text'}`);
      } else {
        botLogger.debug(`Message from ${chatId ?? 'unknown'}: ${text ?? 'non-text'}`);
      }
      await next();
    });
  }

  /**
   * Настройка обработки ошибок
   */
  private setupErrorHandler(): void {
    this.bot.catch((error, ctx) => {
      botLogger.error(`Telegram bot error: ${error}\nContext: ${JSON.stringify(ctx.update)}`);
    });
  }

  /**
   * Форматирование сообщения сигнала
   */
  private formatSignalMessage(signal: TradingSignal, aiText?: string | null): string {
    const typeEmoji = signal.type === 'long' ? '🟢' : '🔴';
    const typeText = signal.type === 'long' ? 'LONG' : 'SHORT';

    const confidencePercent = Math.round(signal.confidence * 100);
    const liquidityEmoji = signal.liquiditySwept ? '✅' : '❌';
    const gapEmoji = signal.gapZoneTested ? '✅' : '❌';

    const aiBlock = aiText ? `\n\n🤖 AI:\n${aiText}` : '';

    return (
      `${typeEmoji} #${signal.symbol} ${typeText}\n\n` +
      `📊 Таймфрейм: ${signal.timeframe}\n` +
      `💰 Вход: ${signal.entryPrice.toFixed(signal.entryPrice < 1 ? 6 : 2)}\n` +
      `🛑 Стоп-лосс: ${signal.stopLoss.toFixed(signal.stopLoss < 1 ? 6 : 2)}\n` +
      `🎯 Тейк-профит: ${signal.takeProfit.toFixed(signal.takeProfit < 1 ? 6 : 2)}\n\n` +
      `📈 Уверенность: ${confidencePercent}%\n` +
      `${liquidityEmoji} Захват ликвидности: ${signal.liquiditySwept ? 'Да' : 'Нет'}\n` +
      `${gapEmoji} Тест зоны ГВ: ${signal.gapZoneTested ? 'Да' : 'Нет'}\n\n` +
      `📝 Причина: ${signal.reason}\n\n` +
      `⏰ Время: ${signal.timestamp.toLocaleString('ru-RU')}` +
      aiBlock
    );
  }

  /**
   * Отправка сигнала подписчикам
   */
  async sendSignalToSubscribers(signal: TradingSignal, aiText?: string | null): Promise<void> {
    try {
      const subscribers = await getSubscribedUsers();
      const message = this.formatSignalMessage(signal, aiText);

      let successCount = 0;
      let failCount = 0;

      for (const subscriber of subscribers as any[]) {
        const prefs: string[] | undefined = Array.isArray((subscriber as any).preferredTimeframes)
          ? ((subscriber as any).preferredTimeframes as string[])
          : undefined;
        if (prefs && prefs.length > 0 && !prefs.includes(signal.timeframe)) {
          continue;
        }
        try {
          await this.bot.telegram.sendMessage(subscriber.chatId, message, {
            // plain text to avoid formatting errors (AI text may contain markdown chars)
          });
          successCount++;
        } catch (error) {
          botLogger.error(`Failed to send signal to ${subscriber.chatId}: ${error}`);
          failCount++;
        }
      }

      botLogger.info(
        `Signal sent to ${successCount} subscribers (${failCount} failed)`
      );
    } catch (error) {
      botLogger.error(`Error sending signal to subscribers: ${error}`);
    }
  }

  /**
   * Отправка сообщения конкретному пользователю
   */
  async sendMessage(chatId: string, message: string): Promise<void> {
    try {
      await this.bot.telegram.sendMessage(chatId, message);
      botLogger.debug(`Message sent to ${chatId}`);
    } catch (error) {
      botLogger.error(`Failed to send message to ${chatId}: ${error}`);
      throw error;
    }
  }

  /**
   * Запуск бота
   */
  async launch(): Promise<void> {
    try {
      const dropPendingUpdates = process.env.TELEGRAM_DROP_PENDING_UPDATES === '1';
      const timeoutMs = parseInt(process.env.TELEGRAM_LAUNCH_TIMEOUT_MS || '15000', 10);
      const pollingTimeoutSec = parseInt(process.env.TELEGRAM_POLLING_TIMEOUT_SEC || '10', 10);

      botLogger.info(
        `Launching Telegram bot (dropPendingUpdates=${dropPendingUpdates}, timeoutMs=${timeoutMs}, pollingTimeoutSec=${pollingTimeoutSec})`
      );

      // Быстрая проверка токена/доступности API
      const me: any = await withTimeout(this.bot.telegram.getMe(), timeoutMs, 'telegram.getMe');
      botLogger.info(`Telegram bot identity: @${me?.username ?? 'unknown'} (id=${me?.id ?? 'unknown'})`);

      const expected = (process.env.TELEGRAM_EXPECT_BOT_USERNAME || '').trim().replace(/^@/, '');
      const actual = String(me?.username ?? '').trim().replace(/^@/, '');
      if (expected && actual && expected.toLowerCase() !== actual.toLowerCase()) {
        throw new Error(
          `TELEGRAM_BOT_TOKEN points to @${actual}, but TELEGRAM_EXPECT_BOT_USERNAME=@${expected}`
        );
      }

      try {
        await withTimeout(
          this.bot.telegram.deleteWebhook({ drop_pending_updates: dropPendingUpdates }),
          timeoutMs,
          'telegram.deleteWebhook'
        );
      } catch (error) {
        botLogger.warn(`Failed to delete webhook (continuing): ${error}`);
      }

      // `launch()` starts long-polling; the first getUpdates request may legitimately take ~30–60s
      // when there are no new updates, so do not apply a short timeout here.
      botLogger.info('Starting long-polling (bot.launch)...');
      const launchResult = this.bot.launch({ dropPendingUpdates });

      // Some environments may keep the launch Promise pending; wait briefly only to catch immediate errors.
      if (launchResult && typeof (launchResult as any).then === 'function') {
        try {
          await withTimeout(launchResult as any, 3000, 'bot.launch');
        } catch (error) {
          if (String(error).includes('timed out')) {
            botLogger.info('bot.launch is pending (continuing)');
          } else {
            throw error;
          }
        }
      }

      // Register command list in Telegram UI (best-effort)
      try {
        await this.bot.telegram.setMyCommands([
          { command: 'start', description: 'Запустить бота' },
          { command: 'menu', description: 'Показать удобное меню' },
          { command: 'timeframe', description: 'Настроить таймфреймы сигналов' },
          { command: 'signals', description: 'Активные сигналы' },
          { command: 'subscribe', description: 'Подписаться' },
          { command: 'unsubscribe', description: 'Отписаться' },
          { command: 'history', description: 'История сделок' },
          { command: 'status', description: 'Статус бота' },
          { command: 'ping', description: 'Проверка связи' },
          { command: 'id', description: 'Показать chatId' },
          { command: 'help', description: 'Помощь' },
          { command: 'testsignal', description: 'Тест сигнала + AI' },
        ]);
      } catch (error) {
        botLogger.warn(`Failed to setMyCommands (continuing): ${error}`);
      }

      botLogger.info('Telegram bot launched successfully');
    } catch (error) {
      botLogger.error(`Failed to launch bot: ${error}`);
      throw error;
    }
  }

  /**
   * Остановка бота
   */
  async stop(): Promise<void> {
    try {
      await this.bot.stop();
      botLogger.info('Telegram bot stopped');
    } catch (error) {
      botLogger.error(`Failed to stop bot: ${error}`);
    }
  }

  /**
   * Получение инстанса бота (для внешнего использования)
   */
  getBot(): Telegraf<Context> {
    return this.bot;
  }
}

export const tradingBot = new TradingBot();
export default tradingBot;
