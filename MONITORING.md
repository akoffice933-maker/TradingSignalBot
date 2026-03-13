# TradingSignalBot - Monitoring Features  
  
## CSV Export - src/exporter.py  
  
Usage:  
```python  
from exporter import signal_exporter  
signal_exporter.export_signal(signal)  
stats = signal_exporter.get_stats()  
```  
  
## Web Dashboard  
  
Run: python dashboard.py  
Open: http://localhost:8080  
  
## Google Sheets (optional)  
  
1. Create Google Cloud project  
2. Enable Sheets API  
3. Get service account JSON  
4. Share sheet with service account email  
5. pip install gspread  
  
Ready! 
