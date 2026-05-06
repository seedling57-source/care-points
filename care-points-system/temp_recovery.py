import json
import urllib.request
import uuid

url = "https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV2.json"

# GET
req = urllib.request.Request(url)
try:
    with urllib.request.urlopen(req) as response:
        data = json.loads(response.read().decode('utf-8'))
except Exception as e:
    print("Error GET:", e)
    exit(1)

if not data:
    print("No data found")
    exit(1)

history = data.get('history', [])
if not isinstance(history, list):
    history = []
    
elders = data.get('elders', [])
if not isinstance(elders, list):
    elders = []

ts = "2026-05-04T12:00:00.000Z"
operator = "System"

count = 0
for elder in elders:
    # check if already has recovery
    already_recovered = False
    for h in history:
        if h.get('elderId') == elder.get('id') and h.get('timestamp') == ts:
            already_recovered = True
            break
    
    if not already_recovered:
        elder['points'] = elder.get('points', 0) + 1
        record = {
            "id": "rec_" + str(uuid.uuid4()).replace('-', '')[:15],
            "timestamp": ts,
            "elderId": elder.get('id'),
            "elderName": elder.get('name'),
            "type": "earn",
            "itemName": "系統補登 (System Recovery)",
            "points": 1,
            "operator": operator
        }
        history.append(record)
        count += 1

data['history'] = history
data['elders'] = elders

# PUT back
req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), method='PUT')
req.add_header('Content-Type', 'application/json')
try:
    with urllib.request.urlopen(req) as response:
        print("Success, updated elders:", count)
except Exception as e:
    print("Error PUT:", e)
