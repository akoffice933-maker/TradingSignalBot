import asyncio  
from pathlib import Path  
from config import config  
from binance_client import binance_client  
from logger import logger  
from bot import trading_bot  
from strategy import trading_strategy  
from ai_assistant import ai_assistant  
class A:  
    def __init__(s): s.run=True  
    async def start(s):  
        logger.info('Start...'); Path('logs').mkdir(exist_ok=True)  
        if await binance_client.ping(): logger.info('Binance OK')  
        asyncio.create_task(trading_bot.run())  
        asyncio.create_task(s.analyze())  
        logger.info('OK')  
        while s.run: await asyncio.sleep(1)  
    async def analyze(s):
        while s.run:
            for sym in config.trading.symbols:
                try:
                    r = await trading_strategy.analyze(sym)
                    if r and r.get('signal'):
                        signal = r['signal']
                        ai = await ai_assistant.analyze({'s':signal.symbol,'t':signal.signal_type.value,'e':signal.entry_price,'r':signal.reason})
                        await trading_bot.send(signal, ai)
                        logger.info(f'{sym} AI:{ai}')
                except Exception as e: logger.error(f'{sym}:{e}')
            await asyncio.sleep(900)  # Анализ раз в 15 минут
if __name__=='__main__':  
    try: asyncio.run(A().start())  
    except: pass 
