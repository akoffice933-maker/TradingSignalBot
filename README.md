# 🚀 TradingSignalBot

**Telegram-бот для автоматической генерации торговых сигналов на основе Price Action и Smart Money Concepts**

![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## 📖 Описание

TradingSignalBot — это автоматизированная торговая система, которая анализирует криптовалютный рынок с помощью методологий **Smart Money Concepts (SMC)** и **Price Action**, генерируя торговые сигналы в реальном времени.

Бот работает с биржей **Binance**, отправляет сигналы в **Telegram** и использует **AI-ассистента** (DeepInfra/Qwen) для дополнительного анализа каждой сделки.

### 🔑 Ключевые особенности

- **Smart Money Concepts**: анализ ликвидности, зон Fair Value Gap (FVG), рыночной структуры
- **Price Action паттерны**: Pinbar, Engulfing, Inside Bar
- **Мульти таймфрейм анализ**: 15m, 1h, 4h, 1d
- **AI-анализ сигналов**: интеграция с Qwen2.5-32B-Instruct через DeepInfra API
- **Telegram-бот**: мгновенные уведомления, удобное меню, управление подпиской
- **Гибкое хранение данных**: MongoDB или встроенная память (memory backend)
- **Двухязычный интерфейс**: поддержка русского и английского

---

## 🎯 Как это работает

### Архитектура анализа

```
┌─────────────────────────────────────────────────────────────┐
│                    TradingSignalBot                         │
├─────────────────────────────────────────────────────────────┤
│  📊 Binance API  →  🧠 Strategy Engine  →  📱 Telegram      │
│       ↓                   ↓                      ↓          │
│   Котировки          SMC + Price          Сигналы + AI      │
│   (15m, 1h, 4h)      Action анализ        уведомления       │
└─────────────────────────────────────────────────────────────┘
```

### Процесс генерации сигнала

1. **Контекстный анализ (4H/1D)**
   - Определение рыночной структуры (тренд/флэт)
   - Поиск уровней ликвидности (свинг-хай/лоу)
   - Обнаружение зон Fair Value Gap

2. **Анализ точки входа (15M/1H)**
   - Поиск Price Action паттернов
   - Расчёт уверенности на основе контекста и паттернов
   - Определение направления сделки

3. **Генерация сигнала**
   - Расчёт стоп-лосс на основе ATR
   - Расчёт тейк-профит с соотношением риск/прибыль 1:2
   - AI-комментарий через DeepInfra API

4. **Отправка подписчикам**
   - Фильтрация по предпочитаемым таймфреймам
   - Форматированное сообщение с деталями
   - Логирование в базу данных

---

## 🛠 Технологии

| Компонент | Технология |
|-----------|------------|
| **Язык** | TypeScript 5.3 |
| **Runtime** | Node.js 18+ |
| **Telegram Bot** | Telegraf 4.15 |
| **База данных** | MongoDB 8.0 / Memory |
| **Биржа** | Binance API |
| **AI** | DeepInfra (Qwen2.5-32B) |
| **Логирование** | Winston 3.11 |
| **Тесты** | Jest 29.7 |

---

## 📦 Установка

### 1. Клонирование репозитория

```bash
git clone https://github.com/YOUR_USERNAME/TradingSignalBot.git
cd TradingSignalBot
```

### 2. Установка зависимостей

```bash
npm install
```

### 3. Настройка переменных окружения

Создайте файл `.env` на основе `.env.example`:

```bash
copy .env.example .env
```

### 4. Конфигурация

Отредактируйте `.env` и укажите ваши данные:

```ini
# Telegram Bot Configuration
TELEGRAM_BOT_TOKEN=your_bot_token_from_BotFather
TELEGRAM_ADMIN_ID=your_chat_id
TELEGRAM_EXPECT_BOT_USERNAME=Trdsig777_bot
TELEGRAM_DROP_PENDING_UPDATES=1
TELEGRAM_POLLING_TIMEOUT_SEC=10

# Data Backend: "mongo" или "memory"
DATA_BACKEND=memory

# MongoDB Configuration (если DATA_BACKEND=mongo)
MONGODB_URI=mongodb://localhost:27017/trading_signal_bot
MONGODB_DB_NAME=trading_signal_bot

# Binance API Configuration
BINANCE_API_KEY=your_binance_api_key
BINANCE_API_SECRET=your_binance_api_secret
BINANCE_BASE_URLS=https://data-api.binance.vision,https://api.binance.com

# DeepInfra AI Configuration (опционально)
DEEPINFRA_API_KEY=your_deepinfra_api_key
AI_MODEL=Qwen/Qwen2.5-32B-Instruct

# Trading Configuration
DEFAULT_SYMBOLS=BTCUSDT,ETHUSDT,BNBUSDT
RISK_PERCENT=1
LOG_LEVEL=info
```

---

## 🔑 Получение API ключей

### Telegram Bot Token

1. Откройте [@BotFather](https://t.me/BotFather) в Telegram
2. Отправьте команду `/newbot`
3. Введите имя и username для бота (должен заканчиваться на `bot`)
4. Скопируйте полученный токен в `TELEGRAM_BOT_TOKEN`

### Telegram Chat ID

1. Откройте вашего бота в Telegram
2. Отправьте любое сообщение
3. Используйте [@userinfobot](https://t.me/userinfobot) для получения вашего Chat ID
4. Скопируйте Chat ID в `TELEGRAM_ADMIN_ID`

### Binance API Key

1. Зарегистрируйтесь на [Binance](https://www.binance.com)
2. Перейдите в **Профиль → API Management**
3. Создайте новый API ключ с правами **только на чтение** (Read-Only)
4. Скопируйте API Key и Secret в соответствующие поля

> ⚠️ **Важно**: Никогда не давайте API ключам права на торговлю или вывод средств!

### DeepInfra API Key (опционально)

1. Зарегистрируйтесь на [DeepInfra](https://deepinfra.com)
2. Перейдите в раздел API Keys
3. Создайте новый ключ
4. Скопируйте ключ в `DEEPINFRA_API_KEY`

---

## 🚀 Запуск

### Режим разработки (с авто-перезагрузкой)

```bash
npm run dev
```

### Режим разработки (быстрый старт без компиляции)

```bash
npm run dev:fast
```

### Продакшен (с компиляцией TypeScript)

```bash
npm run build
npm start
```

### Проверка здоровья (healthcheck)

```bash
npm run healthcheck
```

---

## 📱 Telegram команды

### Основные команды

| Команда | Описание |
|---------|----------|
| `/start` | Запустить бота, показать приветствие |
| `/menu` | Показать интерактивное меню с кнопками |
| `/subscribe` | Подписаться на торговые сигналы |
| `/unsubscribe` | Отписаться от сигналов |
| `/signals` | Показать последние активные сигналы |
| `/history` | Показать историю сделок |
| `/timeframe` | Настроить предпочитаемые таймфреймы |
| `/status` | Показать статус бота (подписчики, сигналы) |
| `/testsignal` | Отправить тестовый сигнал (только админ) |
| `/ping` | Проверка связи |
| `/id` | Узнать ваш Chat ID |
| `/help` | Показать справку |

### Настройка таймфреймов

| Команда | Описание |
|---------|----------|
| `/tf_15m` | Получать сигналы только для 15m |
| `/tf_1h` | Получать сигналы только для 1h |
| `/tf_4h` | Получать сигналы только для 4h |
| `/tf_1d` | Получать сигналы только для 1d |
| `/tf_all` | Получать сигналы всех таймфреймов |

---

## 📊 Пример сигнала

```
🟢 #BTCUSDT LONG

📊 Таймфрейм: 15m
💰 Вход: 65000.00
🛑 Стоп-лосс: 64025.00
🎯 Тейк-профит: 66950.00

📈 Уверенность: 75%
✅ Захват ликвидности: Да
✅ Тест зоны ГВ: Да

📝 Причина: ЛОНГ по направлению сценария. Контекст 4H: восходящий тренд 
(формируются более высокие вершины и впадины). Сначала был захват ликвидности 
за экстремумами, затем цена вернулась в зону дисбаланса (Fair Value Gap). 
На входном таймфрейме зафиксированы паттерны Price Action: engulfing.

⏰ Время: 13.03.2026 14:30:00

🤖 AI:
Сигнал выглядит обоснованным. Захват ликвидности и тест FVG на старшем 
таймфрейме создают благоприятные условия для входа. Рекомендуется следить 
за удержанием уровня стоп-лосс.
```

---

## 🧠 Торговая стратегия

### Smart Money Concepts

#### 1. Рыночная структура
- **Выявление тренда**: анализ более высоких максимумов (HH) и минимумов (HL)
- **Определение флэта**: отсутствие выраженных HH/HL

#### 2. Уровни ликвидности
- **Buy-side liquidity**: уровни выше свинг-хай (стоп-лоссы шортистов)
- **Sell-side liquidity**: уровни ниже свинг-лоу (стоп-лоссы лонгистов)
- **Захват ликвидности**: пробой уровня с последующим разворотом

#### 3. Зоны Fair Value Gap (FVG)
- **Бычий FVG**: текущий low > предыдущего high (дисбаланс в пользу покупателей)
- **Медвежий FVG**: текущий high < предыдущего low (дисбаланс в пользу продавцов)
- **Тест зоны**: возврат цены в зону FVG для «справедливой» оценки

### Price Action паттерны

| Паттерн | Описание | Сигнал |
|---------|----------|--------|
| **Pinbar** | Свеча с длинной тенью и маленьким телом | Разворотный |
| **Engulfing** | Текущая свеча полностью перекрывает предыдущую | Разворотный |
| **Inside Bar** | Текущая свеча находится внутри диапазона предыдущей | Продолжение/пробой |

### Управление рисками

- **Риск на сделку**: 1% от депозита (настраивается через `RISK_PERCENT`)
- **Соотношение риск/прибыль**: 1:2 (тейк-профит в 2 раза больше стоп-лосс)
- **Стоп-лосс**: рассчитывается на основе ATR (1.5 × ATR) и уровней ликвидности
- **Плечо**: по умолчанию 1x (настраивается через `DEFAULT_LEVERAGE`)

---

## 📁 Структура проекта

```
TradingSignalBot/
├── src/
│   ├── index.ts              # Точка входа, запуск приложения
│   ├── bot.ts                # Telegram бот (команды, рассылки)
│   ├── strategy.ts           # Торговая стратегия (SMC + Price Action)
│   ├── aiAssistant.ts        # AI-ассистент (DeepInfra API)
│   ├── binanceClient.ts      # Клиент для Binance API
│   ├── config.ts             # Конфигурация и переменные окружения
│   ├── types.ts              # TypeScript типы и интерфейсы
│   ├── dataAccess.ts         # Работа с MongoDB (модели, CRUD)
│   ├── dataAccessFacade.ts   # Фасад для упрощения доступа к данным
│   ├── logger.ts             # Настройка логирования (Winston)
│   └── exporter.py           # Экспорт данных в CSV
├── tests/                    # Юнит-тесты (Jest)
├── logs/                     # Логи приложения
├── data/                     # Локальные данные (memory backend)
├── .env.example              # Шаблон переменных окружения
├── package.json              # Зависимости и скрипты
├── tsconfig.json             # Конфигурация TypeScript
└── README.md                 # Документация
```

---

## 🧪 Тестирование

### Запуск всех тестов

```bash
npm test
```

### Запуск в режиме наблюдения (watch)

```bash
npm run test:watch
```

### Запуск с покрытием кода

```bash
npm run test:coverage
```

Отчёт о покрытии будет доступен в директории `coverage/`.

---

## 📝 Логирование

Бот использует **Winston** для логирования. Логи сохраняются в директорию `logs/`:

| Файл | Описание |
|------|----------|
| `combined.log` | Все логи приложения |
| `error.log` | Только ошибки |
| `trading.log` | Торговые операции и сигналы |
| `bot.log` | События Telegram бота |

### Уровни логирования

Настраиваются через `LOG_LEVEL` в `.env`:

- `debug` — полная отладочная информация
- `info` — информационные сообщения (по умолчанию)
- `warn` — только предупреждения
- `error` — только ошибки

---

## 🗄 Хранение данных

### MongoDB (рекомендуется)

```ini
DATA_BACKEND=mongo
MONGODB_URI=mongodb://localhost:27017/trading_signal_bot
```

### Memory backend (для тестирования)

```ini
DATA_BACKEND=memory
```

> ⚠️ Memory backend не сохраняет данные между перезапусками бота.

---

## 🔧 Экспорт данных

### CSV Export

Используйте `src/exporter.py` для экспорта сигналов в CSV:

```python
from exporter import signal_exporter
signal_exporter.export_signal(signal)
stats = signal_exporter.get_stats()
```

### Web Dashboard

Запустите дашборд для визуализации статистики:

```bash
python dashboard.py
```

Откройте в браузере: http://localhost:8080

---

## 🐛 Troubleshooting

### Бот не запускается

1. Проверьте, что все переменные окружения настроены в `.env`
2. Убедитесь, что Node.js установлен:
   ```bash
   node --version
   ```
3. Проверьте логи на наличие ошибок:
   ```bash
   type logs\error.log
   ```

### Бот не отправляет сигналы

1. Проверьте токен бота в `TELEGRAM_BOT_TOKEN`
2. Убедитесь, что вы подписаны: отправьте `/subscribe`
3. Проверьте подключение к Binance API

### Ошибки компиляции TypeScript

1. Очистите кэш и перекомпилируйте:
   ```bash
   rmdir /s /q dist
   npm run build
   ```

2. Проверьте версию TypeScript:
   ```bash
   npx tsc --version
   ```

### Проблемы с MongoDB

1. Проверьте подключение:
   ```bash
   mongosh mongodb://localhost:27017/trading_signal_bot
   ```

2. Перезапустите MongoDB:
   ```bash
   net stop MongoDB
   net start MongoDB
   ```

### AI не отвечает

1. Проверьте `DEEPINFRA_API_KEY` в `.env`
2. Убедитесь, что на счету DeepInfra есть средства
3. Проверьте доступность API:
   ```bash
   curl https://api.deepinfra.com/v1/inference -H "Authorization: Bearer YOUR_KEY"
   ```

---

## 🔒 Безопасность

- ✅ **Никогда не коммитьте `.env`** — файл добавлен в `.gitignore`
- ✅ **Используйте API ключи только с правами на чтение**
- ✅ **Храните секреты в переменных окружения**
- ✅ **Регулярно обновляйте зависимости**

---

## 📈 Roadmap

- [ ] Добавление поддержки других бирж (Bybit, OKX)
- [ ] Веб-интерфейс для управления настройками
- [ ] Бэктестинг стратегии на исторических данных
- [ ] Интеграция с TradingView для визуализации
- [ ] Мультиязычная поддержка (RU/EN/CN)
- [ ] Уведомления в Discord/Slack

---

## 📄 Лицензия

MIT License — см. файл [LICENSE](LICENSE) для деталей.

---

## 👥 Контакты

- **Telegram**: @YourUsername
- **Email**: your@email.com
- **GitHub**: https://github.com/YOUR_USERNAME

---

## ⚠️ Отказ от ответственности

**Этот бот предоставляется «как есть» только в образовательных целях.**

- ❌ Не является финансовой рекомендацией
- ❌ Не гарантирует прибыль
- ❌ Торговля криптовалютой связана с высоким риском
- ✅ Всегда проводите собственное исследование (DYOR)
- ✅ Используйте только те средства, которые готовы потерять

**Используйте на свой страх и риск.**

---

<div align="center">

**Made with ❤️ by Your Name**

[⭐ Star on GitHub](https://github.com/YOUR_USERNAME/TradingSignalBot) • [🐛 Report Issue](https://github.com/YOUR_USERNAME/TradingSignalBot/issues)

</div>
