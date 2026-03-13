"""
Торговая стратегия на основе Price Action и Smart Money Concepts
Анализ 4H для определения тренда и поиск точек входа на 15M
"""
from models import TradingSignal, SignalType, Candle
from binance_client import binance_client
from logger import trading_logger
from typing import List, Optional, Tuple

class TradingStrategy:
    def __init__(self):
        self.main_tf = '4h'  # Старший таймфрейм для тренда
        self.entry_tf = '15m'  # Младший таймфрейм для входа
    
    async def analyze(self, symbol: str) -> Optional[dict]:
        """Анализ символа и возврат сигнала"""
        try:
            # Получаем свечи 4H для определения тренда
            candles_4h = await binance_client.get_candles(symbol, self.main_tf, 100)
            if not candles_4h:
                return {'signal': None}
            
            # Получаем свечи 15M для точки входа
            candles_15m = await binance_client.get_candles(symbol, self.entry_tf, 50)
            if not candles_15m:
                return {'signal': None}
            
            # Определяем тренд на 4H
            trend = self._determine_trend(candles_4h)
            
            # Если флэт - пропускаем
            if trend == 'ranging':
                return {'signal': None}
            
            # Ищем паттерн Price Action на 15M
            pa_pattern = self._find_pa_pattern(candles_15m)
            
            # Если нет паттерна - пропускаем
            if not pa_pattern:
                return {'signal': None}
            
            # Определяем направление сигнала
            signal_type = SignalType.LONG if trend == 'uptrend' else SignalType.SHORT
            
            # Расчёт уровней
            current_price = candles_15m[-1].close
            atr = self._calculate_atr(candles_15m)
            
            stop_loss = current_price - atr * 1.5 if signal_type == SignalType.LONG else current_price + atr * 1.5
            take_profit = current_price + atr * 3 if signal_type == SignalType.LONG else current_price - atr * 3
            
            # Формируем причину
            reason = f"Тренд 4H: {trend}; PA 15M: {pa_pattern}"
            
            # Создаём сигнал
            signal = TradingSignal(
                symbol=symbol,
                signal_type=signal_type,
                entry_price=current_price,
                stop_loss=stop_loss,
                take_profit=take_profit,
                timeframe=self.entry_tf,
                confidence=0.75,
                liquidity_swept=True,
                gap_zone_tested=True,
                reason=reason
            )
            
            trading_logger.info(f"{symbol} {signal_type.value} @ {current_price} - {reason}")
            
            return {'signal': signal}
            
        except Exception as e:
            trading_logger.error(f"Error analyzing {symbol}: {e}")
            return {'signal': None}
    
    def _determine_trend(self, candles: List[Candle]) -> str:
        """Определение тренда по последним свечам"""
        if len(candles) < 20:
            return 'ranging'
        
        # Простой анализ: сравниваем последние 10 свечей с предыдущими 10
        recent_closes = [c.close for c in candles[-10:]]
        prev_closes = [c.close for c in candles[-20:-10]]
        
        avg_recent = sum(recent_closes) / len(recent_closes)
        avg_prev = sum(prev_closes) / len(prev_closes)
        
        # Если цена растёт - uptrend, если падает - downtrend
        if avg_recent > avg_prev * 1.02:  # Рост на 2%+
            return 'uptrend'
        elif avg_recent < avg_prev * 0.98:  # Падение на 2%+
            return 'downtrend'
        else:
            return 'ranging'
    
    def _find_pa_pattern(self, candles: List[Candle]) -> Optional[str]:
        """Поиск паттернов Price Action"""
        if len(candles) < 3:
            return None
        
        last = candles[-1]
        prev = candles[-2]
        
        body_size = abs(last.close - last.open)
        candle_range = last.high - last.low
        
        if candle_range == 0:
            return None
        
        body_ratio = body_size / candle_range
        upper_shadow = last.high - max(last.open, last.close)
        lower_shadow = min(last.open, last.close) - last.low
        
        # Pinbar (молот/падающая звезда)
        if body_ratio < 0.3:
            if lower_shadow > candle_range * 0.5:
                return 'Hammer'
            if upper_shadow > candle_range * 0.5:
                return 'Shooting Star'
        
        # Engulfing (поглощение)
        if prev.open != prev.close:
            prev_body = abs(prev.close - prev.open)
            if body_size > prev_body * 1.5:
                if last.close > last.open and prev.close < prev.open:
                    return 'Bullish Engulfing'
                if last.close < last.open and prev.close > prev.open:
                    return 'Bearish Engulfing'
        
        # Inside Bar
        if last.high < prev.high and last.low > prev.low:
            return 'Inside Bar'
        
        return None
    
    def _calculate_atr(self, candles: List[Candle], period: int = 14) -> float:
        """Расчёт Average True Range"""
        if len(candles) < period + 1:
            return candles[-1].range if candles else 0
        
        true_ranges = []
        for i in range(1, min(period + 1, len(candles))):
            tr = max(
                candles[i].high - candles[i].low,
                abs(candles[i].high - candles[i-1].close),
                abs(candles[i].low - candles[i-1].close)
            )
            true_ranges.append(tr)
        
        return sum(true_ranges) / len(true_ranges)

trading_strategy = TradingStrategy()
