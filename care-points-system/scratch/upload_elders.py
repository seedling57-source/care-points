import urllib.request
import json
import uuid
import re
from datetime import datetime, timedelta

data_str = """
A棟1樓
101-1 張蓁松（昨天有出來
101-2 廖文當
102-1 蔡鴻鑫
103-1 李黃阿梅（昨天有出來
103-2 賴芷芬
103-3 黃林晴（昨天有出來
103-5 翁麗明（昨天有出來
105-1 楊寶南（昨天有出來
105-2 鄭文成（昨天有出來
105-3 張嘉男
105-5 林樹根
106-1 吳岐山
106-2 葉菊湘（昨天有出來
106-3 黃寶雲（昨天有出來
106-5 袁致貞
107-1 周擇春（昨天有出來
107-2 洪鉊津（昨天有出來
107-3 王鴻達（昨天有出來
A棟2樓
201-1 丁忠田
201-2 簡茂吉
202-1 章珠良
202-2 蔡美月
203-1 劉盡妹
203-2 陳盈瑛
205-1 楊春美
205-2 吳李金枝
205-3 陳佩伶
206-1 周光澤
206-3 黃樹勳
207-1 蔡双喜
207-2 許菊
207-3 陳李百合
208-1 郭黃安代
208-2 鍾滿女
209-1 曲麗雲
210-1 林清功
210-2 黃貫一
210-3 蘇進興
B棟1樓
301-1 林惠珠
302-1 鄒愛蓮
302-2 林李玉霜
303-1 張芠察
303-2 洪世輝
305-1 黃傳校
305-2 黃大興
305-3 詹昭辉
305-5 衛錦城
306-2 蔡淑珍
306-3 張杏倫
307-1 高占梅
307-2 郭徐美蘭（昨天有出來
307-3 李惠美
308-1 翁芮崎
308-2 鄧黃玉妹
"""

def generate_id():
    return uuid.uuid4().hex[:12]

current_floor = ""
updates = {}
elders = {}

today = datetime.now()
yesterday = today - timedelta(days=1)
yesterday_str = yesterday.strftime("%Y-%m-%d")

lines = data_str.strip().split('\n')
for line in lines:
    line = line.strip()
    if not line: continue
    
    if "棟" in line and "樓" in line:
        current_floor = line
        continue
    
    parts = line.split(' ', 1)
    if len(parts) < 2: continue
    bed = parts[0]
    name_str = parts[1]
    
    came_yesterday = "昨天有出來" in name_str
    name = re.sub(r'（昨天有出來.*', '', name_str).strip()
    
    elder_id = generate_id()
    elder = {
        "id": elder_id,
        "name": name,
        "floor": current_floor,
        "bed": bed,
        "points": 1 if came_yesterday else 0,
        "attendance": { yesterday_str: True } if came_yesterday else {},
        "translations": {
            "zh-TW": name,
            "en": name,
            "vi": name,
            "id": name,
            "tl": name,
            "ja": name
        }
    }
    elders[elder_id] = elder
    
    if came_yesterday:
        history_id = generate_id()
        updates[f"history/{history_id}"] = {
            "id": history_id,
            "timestamp": yesterday.isoformat() + "Z",
            "elderId": elder_id,
            "elderName": name,
            "type": "earn",
            "itemName": "系統初始化補點 (System Init)",
            "points": 1,
            "operator": "admin"
        }

updates["elders"] = elders

# Send to Firebase
url = "https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3.json"

req = urllib.request.Request(url, data=json.dumps(updates).encode('utf-8'), method='PATCH')
req.add_header('Content-Type', 'application/json')

try:
    response = urllib.request.urlopen(req)
    print("Status:", response.getcode())
    print("Success")
except Exception as e:
    print("Error:", e)
