\"\"\" > exporter.py && echo Модуль для экспорта сигналов в CSV >> exporter.py && echo \"\"\"  
import csv  
import os  
from datetime import datetime  
from pathlib import Path  
  
class SignalExporter:  
    def __init__(self, filename='signals_export.csv'):  
        self.filename = filename  
        self.filepath = Path('exports') / filename  
        self._ensure_dir()  
        self._init_csv()  
  
    def _ensure_dir(self):  
        self.filepath.parent.mkdir(exist_ok=True)  
  
    def _init_csv(self):  
        if not self.filepath.exists():  
            with open(self.filepath, 'w', newline='', encoding='utf-8') as f:  
                writer = csv.writer(f)  
                writer.writerow(['Timestamp', 'Symbol', 'Type', 'Entry', 'SL', 'TP', 'Timeframe', 'Confidence', 'Reason', 'Status'])  
  
    def export_signal(self, signal):  
        with open(self.filepath, 'a', newline='', encoding='utf-8') as f:  
            writer = csv.writer(f)  
            writer.writerow([  
                signal.timestamp.strftime('%Y-%m-%d %H:%M:%S'),  
                signal.symbol,  
                signal.signal_type.value,  
                f\"{signal.entry_price:.2f}\",  
                f\"{signal.stop_loss:.2f}\",  
                f\"{signal.take_profit:.2f}\",  
                signal.timeframe,  
                f\"{signal.confidence:.2f}\",  
                signal.reason,  
                signal.status.value  
            ])  
  
    def get_stats(self):  
        signals = self.get_all_signals()  
        if not signals: return {'total': 0}  
        total = len(signals)  
        return {  
            'total': total,  
            'long': sum(1 for s in signals if s['Type'] == 'long'),  
            'short': total - sum(1 for s in signals if s['Type'] == 'long'),  
            'avg_confidence': sum(float(s['Confidence']) for s in signals) / total  
        }  
  
    def get_all_signals(self):  
        signals = []  
        if self.filepath.exists():  
            with open(self.filepath, 'r', encoding='utf-8') as f:  
                reader = csv.DictReader(f)  
                for row in reader:  
                    signals.append(row)  
        return signals  
  
signal_exporter = SignalExporter()  
print(\"Exporter module created!\") 
