const fs = require('fs');

const data = JSON.parse(fs.readFileSync('full_db.json', 'utf8'));

function findUsers(node, path = '') {
    if (typeof node === 'object' && node !== null) {
        if (node.username && node.password) {
            console.log(`Found user at ${path}:`, node);
        }
        for (let key in node) {
            findUsers(node[key], `${path}/${key}`);
        }
    }
}

findUsers(data);
