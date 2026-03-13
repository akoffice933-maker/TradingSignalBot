"""
Конфигурация приложения
"""
import os
from dataclasses import dataclass, field
from typing import List

from dotenv import load_dotenv

load_dotenv()


@dataclass
class TelegramConfig:
    """Конфигурация Telegram бота"""
    token: str = field(default_factory=lambda: os.getenv("TELEGRAM_BOT_TOKEN", ""))
    admin_id: str = field(default_factory=lambda: os.getenv("TELEGRAM_ADMIN_ID", ""))


@dataclass
class DatabaseConfig:
    """Конфигурация базы данных"""
    uri: str = field(default_factory=lambda: os.getenv("MONGODB_URI", "mongodb://localhost:27017/"))
    db_name: str = field(default_factory=lambda: os.getenv("MONGODB_DB_NAME", "trading_signal_bot"))


@dataclass
class BinanceConfig:
    """Конфигурация Binance API"""
    api_key: str = field(default_factory=lambda: os.getenv("BINANCE_API_KEY", ""))
    api_secret: str = field(default_factory=lambda: os.getenv("BINANCE_API_SECRET", ""))
    base_url: str = "https://api.binance.com"


@dataclass
class TradingConfig:
    """Торговая конфигурация"""
    symbols: List[str] = field(default_factory=lambda: os.getenv("DEFAULT_SYMBOLS", "BTCUSDT,ETHUSDT").split(","))
    risk_percent: float = field(default_factory=lambda: float(os.getenv("RISK_PERCENT", "1")))
    min_confidence: float = field(default_factory=lambda: float(os.getenv("MIN_CONFIDENCE", "0.6")))
    analysis_timeframes: List[str] = field(default_factory=lambda: ["4h", "15m"])


@dataclass
class LoggingConfig:
    """Конфигурация логирования"""
    level: str = field(default_factory=lambda: os.getenv("LOG_LEVEL", "INFO"))


class Config:
    """Основной класс конфигурации"""
    
    def __init__(self):
        self.telegram = TelegramConfig()
        self.database = DatabaseConfig()
        self.binance = BinanceConfig()
        self.trading = TradingConfig()
        self.logging = LoggingConfig()
        self.environment = os.getenv("PYTHON_ENV", "development")
    
    def is_production(self) -> bool:
        return self.environment == "production"
    
    def is_development(self) -> bool:
        return self.environment == "development"
    
    def validate(self) -> List[str]:
        """Валидация конфигурации. Возвращает список ошибок."""
        errors = []
        if not self.telegram.token:
            errors.append("TELEGRAM_BOT_TOKEN не настроен")
        if not self.database.uri:
            errors.append("MONGODB_URI не настроен")
        if not 0 < self.trading.risk_percent <= 100:
            errors.append("RISK_PERCENT должен быть от 0 до 100")
        if not 0 <= self.trading.min_confidence <= 1:
            errors.append("MIN_CONFIDENCE должен быть от 0 до 1")
        return errors


config = Config()
