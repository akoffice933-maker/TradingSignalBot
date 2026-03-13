import logging  
import sys  
from pathlib import Path  
import colorlog  
from config import config  
  
def setup_logger(name, log_file=None, level=None):  
    if level is None: level = config.logging.level  
    logger = logging.getLogger(name)  
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))  
    handler = logging.StreamHandler(sys.stdout)  
    formatter = colorlog.ColoredFormatter('%(log_color)s%(asctime)s [%(levelname)s] %(name)s: %(message)s', datefmt='%Y-%m-%d %H:%M:%S', log_colors={'DEBUG': 'cyan', 'INFO': 'green', 'WARNING': 'yellow', 'ERROR': 'red', 'CRITICAL': 'bold_red'})  
    handler.setFormatter(formatter)  
    logger.addHandler(handler)  
    if log_file:  
        Path('logs').mkdir(exist_ok=True)  
        file_handler = logging.FileHandler(Path('logs') / log_file, encoding='utf-8')  
        file_handler.setFormatter(logging.Formatter('%(asctime)s [%(levelname)s] %(name)s: %(message)s', datefmt='%Y-%m-%d %H:%M:%S'))  
        logger.addHandler(file_handler)  
    return logger  
  
logger = setup_logger('trading-bot', 'combined.log')  
trading_logger = setup_logger('trading', 'trading.log')  
bot_logger = setup_logger('bot', 'bot.log')  
