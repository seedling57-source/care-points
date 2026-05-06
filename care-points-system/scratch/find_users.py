import json

with open('full_db.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

def find_users(node, path=""):
    if isinstance(node, dict):
        if 'username' in node and 'password' in node:
            print(f"Found user at {path}: {node}")
        for k, v in node.items():
            find_users(v, f"{path}/{k}")
    elif isinstance(node, list):
        for i, item in enumerate(node):
            find_users(item, f"{path}[{i}]")

find_users(data)
