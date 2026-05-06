const eldersData = `
A棟1樓
101-1 張蓁松（昨天有出來
101-2 廖文當
102-1 蔡鴻鑫
103-1 李黃阿梅（昨天有出來
103-2 賴芷芬
103-3 黃林晴（昨天有出來
103-5 翁麗明（昨天有出來
105-1 楊寶南（昨天有出來
105-2 鄭文成（昨天有出來
105-3 張嘉男
105-5 林樹根
106-1 吳岐山
106-2 葉菊湘（昨天有出來
106-3 黃寶雲（昨天有出來
106-5 袁致貞
107-1 周擇春（昨天有出來
107-2 洪鉊津（昨天有出來
107-3 王鴻達（昨天有出來
A棟2樓
201-1 丁忠田
201-2 簡茂吉
202-1 章珠良
202-2 蔡美月
203-1 劉盡妹
203-2 陳盈瑛
205-1 楊春美
205-2 吳李金枝
205-3 陳佩伶
206-1 周光澤
206-3 黃樹勳
207-1 蔡双喜
207-2 許菊
207-3 陳李百合
208-1 郭黃安代
208-2 鍾滿女
209-1 曲麗雲
210-1 林清功
210-2 黃貫一
210-3 蘇進興
B棟1樓
301-1 林惠珠
302-1 鄒愛蓮
302-2 林李玉霜
303-1 張芠察
303-2 洪世輝
305-1 黃傳校
305-2 黃大興
305-3 詹昭輝
305-5 衛錦城
306-2 蔡淑珍
306-3 張杏倫
307-1 高占梅
307-2 郭徐美蘭（昨天有出來
307-3 李惠美
308-1 翁芮崎
308-2 鄧黃玉妹
`;

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

window.runOneTimeImport = async function() {
    if (!confirm("Are you sure you want to import elders? This will clear existing elders and replace them.")) return;
    
    app.ui.showToast('正在匯入資料中... / Importing...');
    
    const lines = eldersData.trim().split('\n');
    let currentFloor = '';
    
    const updates = {};
    
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);
    const yesterdayISO = yesterday.toISOString();
    
    // First, clear existing elders
    const newElders = {};
    
    for (const line of lines) {
        const text = line.trim();
        if (!text) continue;
        
        if (text.includes('棟') && text.includes('樓')) {
            currentFloor = text;
            continue;
        }
        
        const parts = text.split(/\s+/);
        if (parts.length < 2) continue;
        
        const bed = parts[0];
        const rawName = parts[1];
        const cameYesterday = rawName.includes('昨天有出來');
        const name = rawName.replace('（昨天有出來', '').replace(')', '').replace('）', '').trim();
        
        const elderId = generateId();
        
        // Use basic translations for now to speed up import, or app.logic.generateTranslations
        const translations = {
            "zh-TW": name,
            "en": name,
            "vi": name,
            "id": name,
            "tl": name,
            "ja": name
        };
        
        const elder = {
            id: elderId,
            name: name,
            floor: currentFloor,
            bed: bed,
            points: cameYesterday ? 1 : 0,
            translations: translations,
            attendance: cameYesterday ? { [yesterdayStr]: true } : {}
        };
        
        newElders[elderId] = elder;
        
        if (cameYesterday) {
            const hId = generateId();
            updates[`history/${hId}`] = {
                id: hId,
                timestamp: yesterdayISO,
                elderId: elderId,
                elderName: name,
                type: 'earn',
                itemName: '系統初始化補點 (System Init)',
                points: 1,
                operator: 'admin'
            };
        }
    }
    
    updates['elders'] = newElders;
    
    try {
        if (typeof cloudUpdate === 'function') {
            cloudUpdate(updates);
        } else if (app.logic.dbRef) {
            app.logic.dbRef.update(updates);
        } else {
            console.error("Firebase dbRef not found");
        }
        alert('匯入完成！請重新整理頁面。 / Import complete! Please refresh.');
    } catch (e) {
        console.error("Import error", e);
        alert("匯入失敗 / Import failed: " + e.message);
    }
};
