import asyncio
from strategy import trading_strategy

async def test():
    print("Testing strategy...")
    result = await trading_strategy.analyze('BTCUSDT')
    if result and result.get('signal'):
        sig = result['signal']
        print(f"Signal: {sig.signal_type.value} {sig.symbol} @ {sig.entry_price}")
        print(f"Reason: {sig.reason}")
    else:
        print("No signal")

asyncio.run(test())
