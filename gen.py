import os, textwrap  
  
files = {  
    \"src/models.py\": '''  
\\\"\\\"\\\" >> gen.py && echo Модели данных >> gen.py && echo \\\"\\\"\\\"  
from dataclasses import dataclass, field  
from datetime import datetime  
from typing import List, Optional  
from enum import Enum  
  
class SignalType(str, Enum):  
    LONG = \"long\"  
    SHORT = \"short\"  
  
class SignalStatus(str, Enum):  
    ACTIVE = \"active\"  
    EXECUTED = \"executed\"  
    CANCELLED = \"cancelled\"  
    STOPPED = \"stopped\" 
