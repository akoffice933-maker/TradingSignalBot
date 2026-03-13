import logging
from motor.motor_asyncio import AsyncIOMotorClient
from models import User
from config import config
logger=logging.getLogger(__name__)
client=None
db=None

async def connect():
    global client,db
    client=AsyncIOMotorClient(config.database.uri)
    db=client[config.database.db_name]
    logger.info("MongoDB connected")

async def disconnect():
    global client,db
    if client: client.close()

async def create_signal(signal):
    r=await db.signals.insert_one(signal.to_dict())
    return str(r.inserted_id)

async def get_active_signals(symbol=None):
    q={'status':'active'}
    if symbol: q['symbol']=symbol
    return await db.signals.find(q).sort('timestamp',-1).to_list(100)

async def get_user_by_chat_id(chat_id):
    u=await db.users.find_one({'chat_id':chat_id})
    if u:
        u.pop('_id', None)
        return User(**u)
    return None

async def create_user(user):
    r=await db.users.insert_one(user.to_dict())
    return str(r.inserted_id)

async def update_user_subscription(chat_id,sub):
    await db.users.update_one({'chat_id':chat_id},{'$set':{'subscribed':sub}})

async def get_subscribed_users():
    return await db.users.find({'subscribed':True}).to_list(1000)

async def create_trade(trade):
    r=await db.trades.insert_one(trade.to_dict())
    return str(r.inserted_id)

async def get_trade_history(limit=50):
    return await db.trades.find({}).sort('opened_at',-1).limit(limit).to_list(limit)