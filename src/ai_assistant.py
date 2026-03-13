import aiohttp  
import os  
  
class AITradingAssistant:  
    def __init__(self):  
        self.api_key = os.getenv('DEEPINFRA_API_KEY', '')  
        self.base_url = 'https://api.deepinfra.com/v1/openai/chat/completions'  
        self.model = 'Qwen/Qwen2.5-32B-Instruct'  
        self.enabled = bool(self.api_key)  
  
    async def analyze(self, signal):  
        if not self.enabled: return {'error': 'AI off'}  
        try:  
            async with aiohttp.ClientSession() as s:  
                async with s.post(self.base_url, json={'model': self.model, 'messages': [{'role': 'user', 'content': str(signal)}], 'temperature': 0.3}, headers={'Authorization': f'Bearer {self.api_key}'}) as r:  
                    return await r.json() if r.status == 200 else {'error': str(r.status)}  
        except Exception as e: return {'error': str(e)}  
  
ai_assistant = AITradingAssistant()  
