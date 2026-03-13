export type Timeframe = '15m' | '1h' | '4h' | '1d';

export type SignalType = 'long' | 'short';
export type SignalStatus = 'active' | 'executed' | 'cancelled' | 'stopped';

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketStructure {
  higherHighs: boolean;
  lowerLows: boolean;
  lastSwingHigh: number;
  lastSwingLow: number;
  trend: 'uptrend' | 'downtrend' | 'ranging';
}

export interface LiquidityLevel {
  price: number;
  type: 'high' | 'low';
  strength: number;
  swept: boolean;
}

export interface GapZone {
  high: number;
  low: number;
  midpoint: number;
  type: 'bullish' | 'bearish';
  tested: boolean;
  timestamp: number;
}

export interface PriceActionPattern {
  type: 'pinbar' | 'engulfing' | 'inside_bar' | string;
  candleIndex: number;
  strength: number;
  direction: 'bullish' | 'bearish' | 'neutral';
}

export interface TradingSignal {
  symbol: string;
  type: SignalType;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  timeframe: Timeframe;
  confidence: number;
  patterns: PriceActionPattern[];
  liquiditySwept: boolean;
  gapZoneTested: boolean;
  timestamp: Date;
  status: SignalStatus;
  reason: string;
}

export interface EntryPoint {
  price: number;
  type: 'market' | 'limit';
  confidence: number;
}

export interface RiskParams {
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  positionSize: number;
  riskPercent: number;
}

export interface AnalysisResult {
  symbol: string;
  signal: TradingSignal | null;
  marketStructure: MarketStructure;
  liquidityLevels: LiquidityLevel[];
  gapZones: GapZone[];
  patterns: PriceActionPattern[];
  analysisTime: Date;
}

export interface MarketData {
  candles: Candle[];
  timeframe: Timeframe;
  symbol: string;
}

export interface BinanceCandleResponse {
  openTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  closeTime: number;
}
