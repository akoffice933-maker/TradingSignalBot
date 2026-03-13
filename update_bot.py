import base64

code = '''
import asyncio
from aiogram import Bot, Dispatcher, types
from aiogram.filters import Command
from database import get_user_by_chat_id, get_subscribed_users, get_active_signals, get_trade_history, connect
from models import User
from logger import bot_logger
from config import config

class TradingBot:
    def __init__(self):
        self.bot = Bot(token=config.telegram.token)
        self.dp = Dispatcher()
        self._setup_commands()
    
    def _setup_commands(self):
        @self.dp.message(Command("start"))
        async def cmd_start(msg: types.Message):
            try:
                cid = str(msg.chat.id)
                await connect()
                from database import db
                u = await get_user_by_chat_id(cid)
                if u:
                    await db.users.update_one({"chat_id": cid}, {"$set": {"subscribed": True}})
                else:
                    await db.users.insert_one(User(chat_id=cid, username=msg.from_user.username or "Unknown", subscribed=True, language="ru").to_dict())
                await msg.answer(
                    "👋 Добро пожаловать в TradingSignalBot!\\n\\n"
                    "📊 Бот анализирует рынок на основе Price Action и Smart Money Concepts\\n\\n"
                    "📌 Команды:\\n"
                    "/subscribe - Подписаться на сигналы\\n"
                    "/signals - Последние активные сигналы\\n"
                    "/history - История сделок\\n"
                    "/help - Помощь"
                )
                bot_logger.info(f"User started: {cid}")
            except Exception as e:
                bot_logger.error(f"/start error: {e}")
        
        @self.dp.message(Command("subscribe"))
        async def cmd_subscribe(msg: types.Message):
            try:
                cid = str(msg.chat.id)
                await connect()
                from database import db
                u = await get_user_by_chat_id(cid)
                if u:
                    await db.users.update_one({"chat_id": cid}, {"$set": {"subscribed": True}})
                else:
                    await db.users.insert_one(User(chat_id=cid, username=msg.from_user.username or "Unknown", subscribed=True, language="ru").to_dict())
                await msg.answer(
                    "✅ Вы подписаны на торговые сигналы!\\n\\n"
                    "📬 Теперь вы будете получать сигналы от бота\\n\\n"
                    "📵 Для отписки: /unsubscribe"
                )
                bot_logger.info(f"User subscribed: {cid}")
            except Exception as e:
                bot_logger.error(f"/subscribe error: {e}")
        
        @self.dp.message(Command("unsubscribe"))
        async def cmd_unsubscribe(msg: types.Message):
            try:
                cid = str(msg.chat.id)
                await connect()
                from database import db
                await db.users.update_one({"chat_id": cid}, {"$set": {"subscribed": False}})
                await msg.answer(
                    "❌ Вы отписаны от сигналов.\\n\\n"
                    "📬 Для подписки: /subscribe"
                )
                bot_logger.info(f"User unsubscribed: {cid}")
            except Exception as e:
                bot_logger.error(f"/unsubscribe error: {e}")
        
        @self.dp.message(Command("signals"))
        async def cmd_signals(msg: types.Message):
            try:
                await connect()
                signals = await get_active_signals()
                if not signals:
                    await msg.answer("📭 Нет активных сигналов.\\n\\n📬 Сигналы появятся при анализе рынка.")
                    return
                for signal in signals[:5]:
                    msg_text = self._format_signal(signal)
                    await msg.answer(msg_text)
                bot_logger.info(f"User requested signals: {msg.chat.id}")
            except Exception as e:
                bot_logger.error(f"/signals error: {e}")
        
        @self.dp.message(Command("history"))
        async def cmd_history(msg: types.Message):
            try:
                await connect()
                trades = await get_trade_history(10)
                if not trades:
                    await msg.answer("📭 Нет истории сделок.\\n")
                    return
                message = "📊 История сделок (последние 10):\\n\\n"
                for trade in trades:
                    profit = trade.get('profit_loss', 0) or 0
                    emoji = '🟢' if profit >= 0 else '🔴'
                    message += f"{emoji} {trade.get('symbol', 'N/A')} {trade.get('type', 'N/A').upper()}\\n"
                    message += f"Вход: {trade.get('entry_price', 'N/A')} | Выход: {trade.get('exit_price', '-')}\\n"
                    message += f"P&L: {profit:.2f}%\\n\\n"
                await msg.answer(message)
                bot_logger.info(f"User requested history: {msg.chat.id}")
            except Exception as e:
                bot_logger.error(f"/history error: {e}")
        
        @self.dp.message(Command("help"))
        async def cmd_help(msg: types.Message):
            await msg.answer(
                "📖 Помощь по боту:\\n\\n"
                "📊 Бот анализирует рынок на основе:\\n"
                "➖ Price Action паттерны\\n"
                "➖ Smart Money Concepts\\n"
                "➖ Уровни ликвидности\\n"
                "➖ Зоны Fair Value Gap\\n\\n"
                "📌 Таймфреймы анализа:\\n"
                "➖ 4H - для поиска ликвидности и зон\\n"
                "➖ 15M - для точки входа\\n\\n"
                "📌 Команды:\\n"
                "➖ /start - Запустить бота\\n"
                "➖ /subscribe - Подписаться на сигналы\\n"
                "➖ /unsubscribe - Отписаться от сигналов\\n"
                "➖ /signals - Последние активные сигналы\\n"
                "➖ /history - История сделок\\n"
                "➖ /help - Эта справка"
            )
            bot_logger.info(f"User requested help: {msg.chat.id}")
    
    def _format_signal(self, signal):
        signal_type = signal.get('signal_type', 'long')
        type_emoji = '🟢' if signal_type == 'long' else '🔴'
        type_text = 'LONG' if signal_type == 'long' else 'SHORT'
        confidence = int(signal.get('confidence', 0) * 100)
        liquidity = '✅' if signal.get('liquidity_swept', False) else '❌'
        gap = '✅' if signal.get('gap_zone_tested', False) else '❌'
        entry = signal.get('entry_price', 0)
        sl = signal.get('stop_loss', 0)
        tp = signal.get('take_profit', 0)
        decimals = 6 if entry < 1 else 2
        return (
            f"{type_emoji} #{signal.get('symbol', 'UNKNOWN')} {type_text}\\n\\n"
            f"📊 Таймфрейм: {signal.get('timeframe', 'N/A')}\\n"
            f"💰 Вход: {entry:.{decimals}f}\\n"
            f"🛑 Стоп-лосс: {sl:.{decimals}f}\\n"
            f"🎯 Тейк-профит: {tp:.{decimals}f}\\n\\n"
            f"📈 Уверенность: {confidence}%\\n"
            f"{liquidity} Захват ликвидности: {'Да' if signal.get('liquidity_swept') else 'Нет'}\\n"
            f"{gap} Тест зоны ГВ: {'Да' if signal.get('gap_zone_tested') else 'Нет'}\\n\\n"
            f"📝 Причина: {signal.get('reason', 'N/A')}\\n\\n"
            f"⏰ Время: {signal.get('time', 'N/A')}"
        )
    
    async def send(self, signal, ai=None):
        await connect()
        subs = await get_subscribed_users()
        if not subs:
            bot_logger.warning("No subscribed users")
            return
        msg = self._format_signal(signal)
        if ai and "error" not in ai:
            t = ai.get("choices", [{}])[0].get("message", {}).get("content", "")
            if t:
                msg += f"\\n\\n🤖 📊 AI-анализ:\\n{t}"
        for sub in subs:
            try:
                await self.bot.send_message(sub["chat_id"], msg)
            except Exception as e:
                bot_logger.error(f"Send error: {e}")
        bot_logger.info(f"Signal sent: {signal.symbol} {signal.signal_type.value} [{signal.timeframe}]")
    
    async def run(self):
        bot_logger.info("Starting Telegram bot...")
        await self.dp.start_polling(self.bot)

trading_bot = TradingBot()
'''

with open('src/bot.py', 'w', encoding='utf-8') as f:
    f.write(code.strip())
print('Bot updated successfully!')
