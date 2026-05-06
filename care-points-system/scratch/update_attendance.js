const https = require('https');

const dbUrl = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/elders.json';

https.get(dbUrl, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        const elders = JSON.parse(data);
        let targetId = null;
        for (const id in elders) {
            if (elders[id] && elders[id].name && elders[id].name.includes('張嘉男')) {
                targetId = id;
                console.log(`Found: ${id} -> ${elders[id].name}`);
                break;
            }
        }
        
        if (targetId) {
            const patchData = JSON.stringify({ "2026-05-04": true });
            const patchUrl = new URL(`https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/elders/${targetId}/attendance.json`);
            
            const options = {
                hostname: patchUrl.hostname,
                path: patchUrl.pathname,
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(patchData)
                }
            };
            
            const req = https.request(options, (res2) => {
                let respData = '';
                res2.on('data', chunk => respData += chunk);
                res2.on('end', () => {
                    console.log('Update response:', respData);
                });
            });
            
            req.on('error', e => console.error(e));
            req.write(patchData);
            req.end();
        } else {
            console.log('Elder not found.');
        }
    });
}).on('error', e => console.error(e));
