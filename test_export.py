import sys  
sys.path.insert(0, 'src')  
from exporter import signal_exporter  
print('Exporter loaded!')  
stats = signal_exporter.get_stats()  
print('Stats:', stats)  
