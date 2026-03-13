with open('d:/TradingSignalBot/src/logs/combined.log', 'r', encoding='utf-8') as f:
    lines = f.readlines()[-20:]
print(''.join(lines))
