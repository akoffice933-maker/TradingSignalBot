import sys  
sys.path.insert(0,'src')  
s='''  
import logging  
from models import TradingSignal,SignalType  
from binance_client import binance_client  
from database import create_signal  
from logger import trading_logger  
  
class TradingStrategy:  
    async def analyze(self,symbol):  
        candles=await binance_client.get_candles(symbol,'4h',100)  
        if not candles: return type('obj',(object,),{'signal':None})()  
        price=candles[-1].close  
        prev=candles[-10].close if len(candles) else candles[0].close  
