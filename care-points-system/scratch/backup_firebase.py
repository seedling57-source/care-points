import urllib.request
import json
import datetime
import os

url = "https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3.json"
backup_filename = f"carePointsData_Backup_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.json"

try:
    print("正在連線到 Firebase 雲端資料庫下載資料...")
    response = urllib.request.urlopen(url)
    data = response.read()
    
    with open(backup_filename, 'wb') as f:
        f.write(data)
        
    print(f"成功！已為您將雲端所有最新資料備份至: {os.path.abspath(backup_filename)}")
except Exception as e:
    print("下載備份時發生錯誤:", e)
