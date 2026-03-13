import { binanceClient } from './binanceClient';
import { createSignal } from './dataAccessFacade';
import { tradingLogger } from './logger';
import {
  AnalysisResult,
  Candle,
  EntryPoint,
  GapZone,
  LiquidityLevel,
  MarketData,
  MarketStructure,
  PriceActionPattern,
  RiskParams,
  SignalType,
  Timeframe,
  TradingSignal,
} from './types';

/**
 * Торговая стратегия на основе Price Action и Smart Money Concepts
 */
export class TradingStrategy {
  private readonly atrPeriod = 14;
  private readonly swingLookback = 5;
  private readonly riskRewardRatio = 2;

  /**
   * Связь между запрошенным таймфреймом сигнала и таймфреймами контекста/входа.
   * Например: для сигнала 15m контекст берём с 4h, для 4h — с 1d и т.п.
   */
  private resolveTimeframes(tf: Timeframe): { contextTimeframe: string; entryTimeframe: string } {
    switch (tf) {
      case '15m':
        return { contextTimeframe: '4h', entryTimeframe: '15m' };
      case '1h':
        return { contextTimeframe: '4h', entryTimeframe: '1h' };
      case '4h':
        return { contextTimeframe: '1d', entryTimeframe: '4h' };
      case '1d':
      default:
        return { contextTimeframe: '1d', entryTimeframe: '1d' };
    }
  }

  /**
   * Главный метод анализа рынка для конкретного таймфрейма
   */
  async analyze(symbol: string, timeframe: Timeframe): Promise<AnalysisResult> {
    tradingLogger.info(`Starting analysis for ${symbol} @ ${timeframe}`);

    try {
      // Определяем контекстный и входной таймфреймы
      const { contextTimeframe, entryTimeframe } = this.resolveTimeframes(timeframe);

      // Получаем данные для контекстного и входного таймфреймов
      const [contextCandles, entryCandles, currentPrice] = await Promise.all([
        binanceClient.getCandles(symbol, contextTimeframe, 100),
        binanceClient.getCandles(symbol, entryTimeframe, 100),
        binanceClient.getPrice(symbol),
      ]);

      // Анализируем старший (контекстный) таймфрейм
      const contextAnalysis = this.analyzeContext(contextCandles);

      // Анализируем младший (входной) таймфрейм
      const entryAnalysis = this.analyzeEntry(entryCandles, contextAnalysis);

      // Формируем сигнал
      const signal = this.generateSignal(symbol, timeframe, contextAnalysis, entryAnalysis, currentPrice, entryCandles);

      const result: AnalysisResult = {
        symbol,
        signal,
        marketStructure: contextAnalysis.marketStructure,
        liquidityLevels: contextAnalysis.liquidityLevels,
        gapZones: contextAnalysis.gapZones,
        patterns: entryAnalysis.patterns,
        analysisTime: new Date(),
      };

      if (signal) {
        tradingLogger.info(`Signal generated for ${symbol} @ ${timeframe}: ${signal.type}`);
        // Сохраняем сигнал в БД
        await this.saveSignal(signal);
      }

      return result;
    } catch (error) {
      tradingLogger.error(`Analysis error for ${symbol}: ${error}`);
      throw error;
    }
  }

  /**
   * Анализ контекстного таймфрейма - поиск ликвидности и зон ГВ
   */
  private analyzeContext(candles: Candle[]): {
    marketStructure: MarketStructure;
    liquidityLevels: LiquidityLevel[];
    gapZones: GapZone[];
    sweptLiquidity: boolean;
    testedGapZone: boolean;
  } {
    const marketStructure = this.identifyMarketStructure(candles);
    const liquidityLevels = this.findLiquidityLevels(candles);
    const gapZones = this.findGapZones(candles);

    const currentPrice = candles[candles.length - 1].close;

    // Проверяем, была ли захвачена ликвидность
    const sweptLiquidity = liquidityLevels.some(
      (level) =>
        !level.swept &&
        ((level.type === 'high' && currentPrice > level.price) ||
          (level.type === 'low' && currentPrice < level.price))
    );

    // Проверяем, тестировалась ли зона ГВ
    const testedGapZone = gapZones.some(
      (zone) =>
        !zone.tested &&
        currentPrice >= zone.low &&
        currentPrice <= zone.high
    );

    return {
      marketStructure,
      liquidityLevels,
      gapZones,
      sweptLiquidity,
      testedGapZone,
    };
  }

  /**
   * Анализ входного таймфрейма - поиск точки входа
   */
  private analyzeEntry(
    candles: Candle[],
    analysis4h: ReturnType<typeof this.analyzeContext>
  ): {
    patterns: PriceActionPattern[];
    entryPoint: EntryPoint | null;
    confidence: number;
  } {
    const patterns = this.findPriceActionPatterns(candles);
    const currentPrice = candles[candles.length - 1].close;

    // Определяем направление сделки на основе 4H анализа
    const direction = this.determineDirection(analysis4h);

    if (!direction) {
      return { patterns, entryPoint: null, confidence: 0 };
    }

    // Ищем паттерны в направлении тренда
    const relevantPatterns = patterns.filter(
      (p) => p.direction === direction || p.direction === 'neutral'
    );

    // Рассчитываем уверенность на основе паттернов и контекста
    const patternConfidence = this.calculatePatternConfidence(relevantPatterns);
    const contextConfidence = this.calculateContextConfidence(analysis4h);
    const confidence = Math.min((patternConfidence + contextConfidence) / 2, 1);

    // Определяем точку входа
    const entryPoint: EntryPoint | null = confidence >= 0.5
      ? {
          price: currentPrice,
          type: 'market',
          confidence,
        }
      : null;

    return {
      patterns,
      entryPoint,
      confidence,
    };
  }

  /**
   * Определение рыночной структуры
   */
  private identifyMarketStructure(candles: Candle[]): MarketStructure {
    const swingHighs = this.findSwingHighs(candles, this.swingLookback);
    const swingLows = this.findSwingLows(candles, this.swingLookback);

    if (swingHighs.length < 2 || swingLows.length < 2) {
      return {
        higherHighs: false,
        lowerLows: false,
        lastSwingHigh: swingHighs[swingHighs.length - 1] || 0,
        lastSwingLow: swingLows[swingLows.length - 1] || 0,
        trend: 'ranging',
      };
    }

    const lastHigh = swingHighs[swingHighs.length - 1];
    const prevHigh = swingHighs[swingHighs.length - 2];
    const lastLow = swingLows[swingLows.length - 1];
    const prevLow = swingLows[swingLows.length - 2];

    const higherHighs = lastHigh > prevHigh;
    const lowerLows = lastLow < prevLow;

    let trend: MarketStructure['trend'] = 'ranging';
    if (higherHighs && !lowerLows) {
      trend = 'uptrend';
    } else if (!higherHighs && lowerLows) {
      trend = 'downtrend';
    }

    return {
      higherHighs,
      lowerLows,
      lastSwingHigh: lastHigh,
      lastSwingLow: lastLow,
      trend,
    };
  }

  /**
   * Поиск уровней ликвидности
   */
  private findLiquidityLevels(candles: Candle[]): LiquidityLevel[] {
    const levels: LiquidityLevel[] = [];
    const lookback = 20;

    for (let i = lookback; i < candles.length; i++) {
      const window = candles.slice(i - lookback, i);
      const highestHigh = Math.max(...window.map((c) => c.high));
      const lowestLow = Math.min(...window.map((c) => c.low));

      const currentCandle = candles[i];

      // Проверяем максимумы
      if (currentCandle.high >= highestHigh) {
        const strength = this.calculateLiquidityStrength(window, 'high');
        levels.push({
          price: highestHigh,
          type: 'high',
          strength,
          swept: currentCandle.close < highestHigh,
        });
      }

      // Проверяем минимумы
      if (currentCandle.low <= lowestLow) {
        const strength = this.calculateLiquidityStrength(window, 'low');
        levels.push({
          price: lowestLow,
          type: 'low',
          strength,
          swept: currentCandle.close > lowestLow,
        });
      }
    }

    // Удаляем дубликаты
    return levels.filter(
      (level, index, self) =>
        index === self.findIndex((l) => Math.abs(l.price - level.price) < level.price * 0.001)
    );
  }

  /**
   * Поиск зон ГВ (Fair Value Gaps)
   */
  private findGapZones(candles: Candle[]): GapZone[] {
    const zones: GapZone[] = [];

    for (let i = 2; i < candles.length; i++) {
      const prevCandle = candles[i - 2];
      const middleCandle = candles[i - 1];
      const currentCandle = candles[i];

      // Бычий FVGap: текущий low > предыдущего high, средний candle большой
      if (
        currentCandle.low > prevCandle.high &&
        middleCandle.close > middleCandle.open &&
        this.isLargeCandle(middleCandle, candles.slice(0, i))
      ) {
        zones.push({
          high: currentCandle.low,
          low: prevCandle.high,
          midpoint: (currentCandle.low + prevCandle.high) / 2,
          type: 'bullish',
          tested: false,
          timestamp: currentCandle.timestamp,
        });
      }

      // Медвежий FVGap: текущий high < предыдущего low, средний candle большой
      if (
        currentCandle.high < prevCandle.low &&
        middleCandle.close < middleCandle.open &&
        this.isLargeCandle(middleCandle, candles.slice(0, i))
      ) {
        zones.push({
          high: prevCandle.low,
          low: currentCandle.high,
          midpoint: (prevCandle.low + currentCandle.high) / 2,
          type: 'bearish',
          tested: false,
          timestamp: currentCandle.timestamp,
        });
      }
    }

    return zones.slice(-5); // Последние 5 зон
  }

  /**
   * Поиск паттернов Price Action
   */
  private findPriceActionPatterns(candles: Candle[]): PriceActionPattern[] {
    const patterns: PriceActionPattern[] = [];
    const lookback = 10;

    for (let i = lookback; i < candles.length; i++) {
      const current = candles[i];
      const prev = candles[i - 1];

      // Pinbar
      const pinbar = this.detectPinbar(current, candles.slice(0, i));
      if (pinbar) {
        patterns.push(pinbar);
      }

      // Engulfing
      const engulfing = this.detectEngulfing(current, prev);
      if (engulfing) {
        patterns.push(engulfing);
      }

      // Inside Bar
      const insideBar = this.detectInsideBar(current, prev);
      if (insideBar) {
        patterns.push(insideBar);
      }
    }

    return patterns;
  }

  /**
   * Генерация торгового сигнала
   */
  private generateSignal(
    symbol: string,
    timeframe: Timeframe,
    analysis4h: ReturnType<typeof this.analyzeContext>,
    analysis15m: ReturnType<typeof this.analyzeEntry>,
    currentPrice: number,
    atrCandles: Candle[]
  ): TradingSignal | null {
    if (!analysis15m.entryPoint || analysis15m.confidence < 0.5) {
      return null;
    }

    const direction = this.determineDirection(analysis4h);
    if (!direction) {
      return null;
    }

    const type: SignalType = direction === 'bullish' ? 'long' : 'short';

    // Расчёт стоп-лосс и тейк-профит
    const riskParams = this.calculateRiskParams(analysis4h.marketStructure, type, currentPrice, atrCandles);

    const reason = this.generateSignalReason(analysis4h, analysis15m, type);

    return {
      symbol,
      type,
      entryPrice: currentPrice,
      stopLoss: riskParams.stopLoss,
      takeProfit: riskParams.takeProfit,
      timeframe,
      confidence: analysis15m.confidence,
      patterns: analysis15m.patterns,
      liquiditySwept: analysis4h.sweptLiquidity,
      gapZoneTested: analysis4h.testedGapZone,
      timestamp: new Date(),
      status: 'active',
      reason,
    };
  }

  /**
   * Расчёт параметров риска
   */
  private calculateRiskParams(
    marketStructure: MarketStructure,
    type: SignalType,
    entryPrice: number,
    atrCandles: Candle[]
  ): RiskParams {
    const rawAtr = this.calculateATR(atrCandles, this.atrPeriod);
    const atr = rawAtr > 0 ? rawAtr : entryPrice * 0.005;

    let stopLoss: number;
    let takeProfit: number;

    if (type === 'long') {
      stopLoss = Math.min(
        entryPrice - atr * 1.5,
        marketStructure.lastSwingLow * 0.999
      );
      takeProfit = entryPrice + (entryPrice - stopLoss) * this.riskRewardRatio;
    } else {
      stopLoss = Math.max(
        entryPrice + atr * 1.5,
        marketStructure.lastSwingHigh * 1.001
      );
      takeProfit = entryPrice - (stopLoss - entryPrice) * this.riskRewardRatio;
    }

    const riskRewardRatio = Math.abs((takeProfit - entryPrice) / (entryPrice - stopLoss));

    return {
      stopLoss,
      takeProfit,
      riskRewardRatio,
      positionSize: 0, // Рассчитывается отдельно
      riskPercent: 1,
    };
  }

  /**
   * Определение направления на основе анализа 4H
   */
  private determineDirection(
    analysis4h: ReturnType<typeof this.analyzeContext>
  ): 'bullish' | 'bearish' | null {
    const { marketStructure, sweptLiquidity, testedGapZone } = analysis4h;

    // Если ликвидность захвачена и есть тест зоны ГВ - это сильный сигнал
    if (sweptLiquidity && testedGapZone) {
      // После захвата ликвидности ожидаем разворот
      if (marketStructure.trend === 'uptrend') {
        return 'bearish'; // Шорт после захвата верхней ликвидности
      } else if (marketStructure.trend === 'downtrend') {
        return 'bullish'; // Лонг после захвата нижней ликвидности
      }
    }

    // Следование тренду
    if (marketStructure.trend === 'uptrend') {
      return 'bullish';
    } else if (marketStructure.trend === 'downtrend') {
      return 'bearish';
    }

    return null;
  }

  /**
   * Расчёт уверенности на основе паттернов
   */
  private calculatePatternConfidence(patterns: PriceActionPattern[]): number {
    if (patterns.length === 0) return 0;

    const totalStrength = patterns.reduce((sum, p: PriceActionPattern) => sum + p.strength, 0);
    const avgStrength = totalStrength / patterns.length;

    // Бонус за количество паттернов
    const quantityBonus = Math.min(patterns.length * 0.1, 0.3);

    return Math.min(avgStrength + quantityBonus, 1);
  }

  /**
   * Расчёт уверенности на основе контекста
   */
  private calculateContextConfidence(
    analysis4h: ReturnType<typeof this.analyzeContext>
  ): number {
    let confidence = 0.3; // Базовая уверенность

    if (analysis4h.sweptLiquidity) {
      confidence += 0.3;
    }

    if (analysis4h.testedGapZone) {
      confidence += 0.2;
    }

    if (analysis4h.marketStructure.trend !== 'ranging') {
      confidence += 0.2;
    }

    return Math.min(confidence, 1);
  }

  /**
   * Генерация описания причины сигнала
   */
  private generateSignalReason(
    analysis4h: ReturnType<typeof this.analyzeContext>,
    analysis15m: ReturnType<typeof this.analyzeEntry>,
    type: SignalType
  ): string {
    const parts: string[] = [];

    // Направление сделки
    parts.push(type === 'long' ? 'ЛОНГ по направлению сценария.' : 'ШОРТ по направлению сценария.');

    // Рыночная структура
    const trend = analysis4h.marketStructure.trend;
    if (trend === 'uptrend') {
      parts.push('Контекст 4H: восходящий тренд (формируются более высокие вершины и впадины).');
    } else if (trend === 'downtrend') {
      parts.push('Контекст 4H: нисходящий тренд (формируются более низкие вершины и впадины).');
    } else {
      parts.push('Контекст 4H: боковое движение (нет выраженного тренда).');
    }

    // Ликвидность и FVG
    if (analysis4h.sweptLiquidity && analysis4h.testedGapZone) {
      parts.push(
        'Сначала был захват ликвидности за экстремумами, затем цена вернулась в зону дисбаланса (Fair Value Gap).'
      );
    } else if (analysis4h.sweptLiquidity) {
      parts.push('Цена забрала ликвидность за локальными экстремумами (стоп‑ордерами других участников).');
    } else if (analysis4h.testedGapZone) {
      parts.push('Цена вернулась и протестировала ранее сформированную зону дисбаланса (Fair Value Gap).');
    }

    // Паттерны Price Action
    const patternNames = analysis15m.patterns.map((p) => p.type);
    if (patternNames.length > 0) {
      parts.push(`На входном таймфрейме зафиксированы паттерны Price Action: ${patternNames.join(', ')}.`);
    }

    return parts.join(' ');
  }

  /**
   * Сохранение сигнала в БД
   */
  private async saveSignal(signal: TradingSignal): Promise<void> {
    try {
      await createSignal({
        symbol: signal.symbol,
        type: signal.type,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        timeframe: signal.timeframe,
        confidence: signal.confidence,
        patterns: signal.patterns,
        liquiditySwept: signal.liquiditySwept,
        gapZoneTested: signal.gapZoneTested,
        status: signal.status,
        reason: signal.reason,
      });
    } catch (error) {
      tradingLogger.error(`Failed to save signal: ${error}`);
    }
  }

  // Вспомогательные методы

  private findSwingHighs(candles: Candle[], lookback: number): number[] {
    const swings: number[] = [];
    for (let i = lookback; i < candles.length - lookback; i++) {
      const currentHigh = candles[i].high;
      const isSwing = candles
        .slice(i - lookback, i + lookback + 1)
        .every((c) => c.high <= currentHigh);
      if (isSwing) {
        swings.push(currentHigh);
      }
    }
    return swings;
  }

  private findSwingLows(candles: Candle[], lookback: number): number[] {
    const swings: number[] = [];
    for (let i = lookback; i < candles.length - lookback; i++) {
      const currentLow = candles[i].low;
      const isSwing = candles
        .slice(i - lookback, i + lookback + 1)
        .every((c) => c.low >= currentLow);
      if (isSwing) {
        swings.push(currentLow);
      }
    }
    return swings;
  }

  private calculateLiquidityStrength(
    candles: Candle[],
    type: 'high' | 'low'
  ): number {
    const touches = candles.filter((c) =>
      type === 'high' ? c.high >= candles[candles.length - 1].high : c.low <= candles[candles.length - 1].low
    ).length;
    return Math.min(touches / candles.length, 1);
  }

  private isLargeCandle(candle: Candle, allCandles: Candle[]): boolean {
    const avgRange =
      allCandles.reduce((sum, c) => sum + (c.high - c.low), 0) / allCandles.length;
    const currentRange = candle.high - candle.low;
    return currentRange > avgRange * 1.5;
  }

  private detectPinbar(candle: Candle, history: Candle[]): PriceActionPattern | null {
    const range = candle.high - candle.low;
    const body = Math.abs(candle.close - candle.open);
    const upperWick = candle.high - Math.max(candle.close, candle.open);
    const lowerWick = Math.min(candle.close, candle.open) - candle.low;

    const avgRange =
      history.reduce((sum, c) => sum + (c.high - c.low), 0) / history.length;

    if (range < avgRange * 0.8) return null;

    // Bullish pinbar
    if (lowerWick > range * 0.6 && upperWick < range * 0.2) {
      return {
        type: 'pinbar',
        candleIndex: history.length,
        strength: lowerWick / range,
        direction: 'bullish',
      };
    }

    // Bearish pinbar
    if (upperWick > range * 0.6 && lowerWick < range * 0.2) {
      return {
        type: 'pinbar',
        candleIndex: history.length,
        strength: upperWick / range,
        direction: 'bearish',
      };
    }

    return null;
  }

  private detectEngulfing(current: Candle, prev: Candle): PriceActionPattern | null {
    const currentBody = current.close - current.open;
    const prevBody = prev.close - prev.open;

    // Bullish engulfing
    if (currentBody > 0 && prevBody < 0 && Math.abs(currentBody) > Math.abs(prevBody)) {
      return {
        type: 'engulfing',
        candleIndex: 0,
        strength: Math.abs(currentBody) / (current.high - current.low),
        direction: 'bullish',
      };
    }

    // Bearish engulfing
    if (currentBody < 0 && prevBody > 0 && Math.abs(currentBody) > Math.abs(prevBody)) {
      return {
        type: 'engulfing',
        candleIndex: 0,
        strength: Math.abs(currentBody) / (current.high - current.low),
        direction: 'bearish',
      };
    }

    return null;
  }

  private detectInsideBar(current: Candle, prev: Candle): PriceActionPattern | null {
    if (current.high < prev.high && current.low > prev.low) {
      return {
        type: 'inside_bar',
        candleIndex: 0,
        strength: 0.5,
        direction: 'neutral',
      };
    }
    return null;
  }

  private calculateATR(candles: Candle[], period: number): number {
    if (candles.length < period + 1) return 0;

    const trueRanges: number[] = [];
    for (let i = 1; i < candles.length; i++) {
      const highLow = candles[i].high - candles[i].low;
      const highClose = Math.abs(candles[i].high - candles[i - 1].close);
      const lowClose = Math.abs(candles[i].low - candles[i - 1].close);
      trueRanges.push(Math.max(highLow, highClose, lowClose));
    }

    return trueRanges.slice(-period).reduce((a, b) => a + b, 0) / period;
  }
}

export const tradingStrategy = new TradingStrategy();
export default tradingStrategy;
