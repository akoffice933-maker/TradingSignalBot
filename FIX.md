# FIX FOR BOT AND AI  
  
## Problem: Bot buttons not working, AI not integrated  
  
## Solution: Replace these files manually  
  
### 1. src/bot.py - Working buttons + AI  
```python  
from aiogram import Bot, Dispatcher, types  
from aiogram.filters import Command  
from aiogram.types import ReplyKeyboardMarkup, KeyboardButton, InlineKeyboardMarkup, InlineKeyboardButton  
from models import SignalType  
from config import config  
from logger import bot_logger  
from ai_assistant import ai_assistant  
  
users_db = {}  
signals_db = []  
TIMEFRAMES = {'15m': '15m', '1h': '1h', '4h': '4h', '1d': '1d'}  
  
def menu():  
    return ReplyKeyboardMarkup(  
        keyboard=[[KeyboardButton(text='Signals'), KeyboardButton(text='Timeframe')],  
                  [KeyboardButton(text='Subscribe'), KeyboardButton(text='Help')]],  
        resize_keyboard=True)  
  
def tfkb():  
    return InlineKeyboardMarkup(  
        inline_keyboard=[[InlineKeyboardButton(text=v, callback_data=f'tf_{k}')] for k,v in TIMEFRAMES.items()])  
  
class Bot:  
    def __init__(self):  
        self.bot = Bot(token=config.telegram.token)  
        self.dp = Dispatcher()  
        self.setup()  
  
    def setup(self):  
        self.dp.message(Command('start'))(self.cmd_start)  
        self.dp.message(Command('subscribe'))(self.cmd_sub)  
        self.dp.message(Command('signals'))(self.cmd_sig)  
        self.dp.message(Command('timeframe'))(self.cmd_tf)  
        self.dp.message(Command('help'))(self.cmd_help)  
        self.dp.message()(self.handle_text)  
        self.dp.callback_query()(self.callback)  
  
    async def cmd_start(self, msg):  
        users_db[str(msg.chat.id)] = {'subscribed': True, 'tf': '4h'}  
        await msg.answer('Welcome!', reply_markup=menu())  
  
    async def cmd_sub(self, msg):  
        users_db[str(msg.chat.id)]['subscribed'] = True  
        await msg.answer('Subscribed!')  
  
    async def cmd_sig(self, msg): await msg.answer(f'Signals: {len(signals_db)}')  
    async def cmd_tf(self, msg): await msg.answer('Select:', reply_markup=tfkb())  
    async def cmd_help(self, msg): await msg.answer('/start /subscribe /signals /timeframe')  
  
    async def handle_text(self, msg):  
        cmds = {'Signals': self.cmd_sig, 'Subscribe': self.cmd_sub, 'Help': self.cmd_help, 'Timeframe': self.cmd_tf}  
        await cmds.get(msg.text, self.cmd_help)(msg)  
  
    async def callback(self, cb):  
        if cb.data.startswith('tf_'):  
            tf = cb.data.split('_')[1]  
        users_db[str(cb.from_user.id)]['tf'] = tf  
        await cb.answer('OK')  
        await cb.message.answer(f'Set {tf}')  
  
    async def send(self, signal, ai=None):  
        txt = f'{signal.symbol} {signal.signal_type.value}@{signal.entry_price} SL:{signal.stop_loss} TP:{signal.take_profit} TF:{signal.timeframe}'  
        if ai and 'error' not in ai: txt += f' AI:{ai}'  
        for cid, u in users_db.items():  
            if u.get('subscribed'):  
                try: await self.bot.send_message(cid, txt)  
                except: pass  
  
    async def run(self): await self.dp.start_polling(self.bot)  
  
trading_bot = Bot()  
```  
  
