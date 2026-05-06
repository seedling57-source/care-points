const fs = require('fs');

const data = JSON.parse(fs.readFileSync('full_db.json', 'utf8'));

const operators = new Set();

function findOperators(node) {
    if (typeof node === 'object' && node !== null) {
        if (node.operator) {
            operators.add(node.operator);
        }
        for (let key in node) {
            findOperators(node[key]);
        }
    }
}

findOperators(data);
console.log("Unique operators found in history:");
console.log(Array.from(operators));
