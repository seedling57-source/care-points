import urllib.request
import json

v2_url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV2/users.json'
v3_url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/users.json'

print("Fetching V2 users...")
req = urllib.request.Request(v2_url)
with urllib.request.urlopen(req) as response:
    v2_users = json.loads(response.read().decode('utf-8'))

if v2_users:
    print(f"Found {len(v2_users)} users in V2.")
    print("Writing to V3...")
    data = json.dumps(v2_users).encode('utf-8')
    req_put = urllib.request.Request(v3_url, data=data, method='PUT')
    req_put.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req_put) as response:
            print("Successfully recovered users to V3!")
    except Exception as e:
        print("Error writing to V3:", e)
else:
    print("No users found in V2.")
