import urllib.request
import json
import sys

# Windows console encoding fix
sys.stdout.reconfigure(encoding='utf-8')

try:
    url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/elders.json'
    with urllib.request.urlopen(url) as response:
        elders = json.loads(response.read().decode('utf-8'))

    target_id = None
    for e_id, e_data in elders.items():
        if e_data is None: continue
        name = e_data.get('name', '')
        if '張嘉男' in name:
            print(f"Found: {e_id}")
            target_id = e_id
            break

    if target_id:
        att_url = f'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/elders/{target_id}/attendance.json'
        patch_data = json.dumps({'2026-05-04': True}).encode('utf-8')
        req = urllib.request.Request(att_url, data=patch_data, method='PATCH')
        req.add_header('Content-Type', 'application/json')
        with urllib.request.urlopen(req) as resp:
            print('Update response:', resp.read().decode('utf-8'))
    else:
        print('Elder not found.')
except Exception as e:
    print('Error:', e)
