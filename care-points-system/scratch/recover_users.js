const https = require('https');

const v2Url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV2/users.json';
const v3Url = 'https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app/carePointsDataV3/users.json';

https.get(v2Url, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
        if (data && data !== 'null') {
            console.log("Found V2 users, writing to V3...");
            const options = {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(data)
                }
            };
            const req = https.request(v3Url, options, (res3) => {
                let resData = '';
                res3.on('data', chunk => { resData += chunk; });
                res3.on('end', () => {
                    console.log("Successfully recovered to V3!", resData);
                });
            });
            req.on('error', (e) => console.error(e));
            req.write(data);
            req.end();
        } else {
            console.log("No users found in V2.");
        }
    });
}).on('error', (e) => console.error(e));
