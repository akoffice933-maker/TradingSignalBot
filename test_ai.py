import sys  
sys.path.insert(0, 'src')  
from ai_assistant import ai_assistant  
print('AI Status:', 'ENABLED' if ai_assistant.enabled else 'DISABLED')  
