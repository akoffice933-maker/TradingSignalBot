import json  
replacements={  
    \"gpt-5\": \"Qwen/Qwen2.5-72B-Instruct\"  
}  
with open(\"Automated multi-agent trading analysis with GPT-5.json\",\"r\",encoding=\"utf-8\") as f:  
    w=json.load(f)  
w[\"name\"]=\"Multi-Agent Trading AI (Qwen/DeepSeek)\"  
for n in w[\"nodes\"]:  
    if n.get(\"type\")==\"n8n-nodes-base.openAi\" and \"model\" in n.get(\"parameters\",{}):  
        n[\"parameters\"][\"model\"]=\"Qwen/Qwen2.5-72B-Instruct\"  
        if \"options\" not in n[\"parameters\"]: n[\"parameters\"][\"options\"]={}  
        n[\"parameters\"][\"options\"][\"baseUrl\"]=\"https://api.deepinfra.com/v1/openai\"  
with open(\"Automated multi-agent trading with DeepInfra.json\",\"w\",encoding=\"utf-8\") as f:  
    json.dump(w,f,indent=2,ensure_ascii=False)  
print(\"Done!\")  
