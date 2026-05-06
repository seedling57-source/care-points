import urllib.request
import json

base_url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/'

for path in ['carePointsData', 'carePointsDataV2', 'carePointsDataV3']:
    try:
        url = f'{base_url}{path}/users.json'
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req) as response:
            data = json.loads(response.read().decode('utf-8'))
            if data:
                print(f'\n--- Users in {path} ---')
                if isinstance(data, dict):
                    for k, v in data.items():
                        print(f"User: {v.get('username')}, Role: {v.get('role')}")
                elif isinstance(data, list):
                    for v in data:
                        if v:
                            print(f"User: {v.get('username')}, Role: {v.get('role')}")
            else:
                print(f'\n--- No users in {path} ---')
    except Exception as e:
        print(f'Error fetching {path}: {e}')
