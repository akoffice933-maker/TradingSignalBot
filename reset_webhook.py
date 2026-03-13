import aiohttp
import asyncio
import os

async def main():
    token = os.getenv("TELEGRAM_BOT_TOKEN", "")
    if not token:
        raise RuntimeError("TELEGRAM_BOT_TOKEN is not set")
    async with aiohttp.ClientSession() as session:
        async with session.get(f"https://api.telegram.org/bot{token}/deleteWebhook") as r:
            print("Delete webhook:", await r.json())
        async with session.get(f"https://api.telegram.org/bot{token}/getWebhookInfo") as r:
            print("Webhook info:", await r.json())

asyncio.run(main())
