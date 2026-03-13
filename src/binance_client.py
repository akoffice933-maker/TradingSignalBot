import logging
import aiohttp
from models import Candle
from config import config
logger = logging.getLogger(__name__)

class BinanceClient:
    def __init__(self):
        self.api_key = config.binance.api_key
        self.api_secret = config.binance.api_secret
        self.base_url = config.binance.base_url
        self._session = None
    async def _get_session(self):
        if self._session is None or self._session.closed:
            headers = {"X-MBX-APIKEY": self.api_key} if self.api_key else {}
            self._session = aiohttp.ClientSession(headers=headers)
        return self._session
    async def close(self):
        if self._session: await self._session.close()
    async def get_candles(self, symbol, timeframe, limit=100):
        try:
            session = await self._get_session()
            url = f"{self.base_url}/api/v3/klines"
            params = {"symbol": symbol, "interval": timeframe, "limit": limit}
            async with session.get(url, params=params) as r:
                if r.status != 200: return []
                data = await r.json()
                return [self._parse_candle(c) for c in data]
        except Exception as e: logger.error(f"Error: {e}"); return []
    async def get_price(self, symbol):
        try:
            session = await self._get_session()
            url = f"{self.base_url}/api/v3/ticker/price"
            async with session.get(url, params={"symbol": symbol}) as r:
                if r.status != 200:
                    return 0.0
                data = await r.json()
                return float(data.get("price", 0.0))
        except Exception as e: logger.error(f"Error: {e}"); return 0.0
    def _parse_candle(self, data):
        return Candle(timestamp=data[0], open=float(data[1]), high=float(data[2]), low=float(data[3]), close=float(data[4]), volume=float(data[5]))
    async def ping(self):
        try:
            session = await self._get_session()
            async with session.get(f"{self.base_url}/api/v3/ping") as r:
                return r.status == 200
        except: return False

binance_client = BinanceClient()
