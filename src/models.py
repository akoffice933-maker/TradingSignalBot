from dataclasses import dataclass, field
from datetime import datetime
from typing import List, Optional
from enum import Enum

class SignalType(str, Enum):
    LONG = "long"
    SHORT = "short"

class SignalStatus(str, Enum):
    ACTIVE = "active"
    EXECUTED = "executed"
    CANCELLED = "cancelled"
    STOPPED = "stopped"

@dataclass
class Candle:
    timestamp: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    @property
    def range(self): return self.high - self.low
    @property
    def body(self): return abs(self.close - self.open)
    def is_bullish(self): return self.close > self.open
    def is_bearish(self): return self.close < self.open

@dataclass
class LiquidityLevel:
    price: float
    level_type: str
    strength: float
    swept: bool = False

@dataclass
class GapZone:
    high: float
    low: float
    midpoint: float
    zone_type: str
    tested: bool = False
    timestamp: int = 0

@dataclass
class PriceActionPattern:
    pattern_type: str
    candle_index: int
    strength: float
    direction: str

@dataclass
class MarketStructure:
    higher_highs: bool = False
    lower_lows: bool = False
    last_swing_high: float = 0
    last_swing_low: float = 0
    trend: str = "ranging"

@dataclass
class TradingSignal:
    symbol: str
    signal_type: SignalType
    entry_price: float
    stop_loss: float
    take_profit: float
    timeframe: str
    confidence: float
    liquidity_swept: bool = False
    gap_zone_tested: bool = False
    timestamp: datetime = field(default_factory=datetime.now)
    status: SignalStatus = SignalStatus.ACTIVE
    reason: str = ''
    id: Optional[str] = None
    def to_dict(self): return {"symbol": self.symbol, "type": self.signal_type.value, "entry_price": self.entry_price, "stop_loss": self.stop_loss, "take_profit": self.take_profit, "timeframe": self.timeframe, "confidence": self.confidence, "timestamp": self.timestamp, "status": self.status.value, "reason": self.reason}

@dataclass
class User:
    chat_id: str
    username: Optional[str] = None
    subscribed: bool = True
    language: str = "ru"
    created_at: datetime = field(default_factory=datetime.now)
    id: Optional[str] = None
    def to_dict(self): return {"chat_id": self.chat_id, "username": self.username, "subscribed": self.subscribed, "language": self.language, "created_at": self.created_at}

@dataclass
class Trade:
    signal_id: str
    symbol: str
    trade_type: SignalType
    entry_price: float
    stop_loss: float
    take_profit: float
    quantity: float
    leverage: float = 1
    status: str = "open"
    exit_price: Optional[float] = None
    profit_loss: Optional[float] = None
    opened_at: datetime = field(default_factory=datetime.now)
    def to_dict(self): return {"signal_id": self.signal_id, "symbol": self.symbol, "type": self.trade_type.value, "entry_price": self.entry_price, "status": self.status, "profit_loss": self.profit_loss, "opened_at": self.opened_at}