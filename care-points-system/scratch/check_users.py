import urllib.request
import json

url = "https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/users.json"
try:
    response = urllib.request.urlopen(url)
    data = json.loads(response.read())
    print(json.dumps(data, indent=2))
except Exception as e:
    print("Error:", e)
