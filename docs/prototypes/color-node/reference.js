'use strict';

// Bounds measured in pixels on the uploaded 941 × 1672 images.
const views = {
    home: {
        file: '../pic/F3EC1FB0-8D02-49B2-97B0-40059EAA6255.png',
        alt: '節點首頁。嗨！今天想探索哪個節點？今日推薦鶯歌，45 分鐘陶瓷散步。示意下一個行程 13:00 中壢上課，本月探索 6/10。',
        navTop: 1494,
        actions: [
            ['去看看：鶯歌', [66, 1017, 281, 91], 'map'],
            ['下一個行程', [24, 1174, 433, 286], 'schedule'],
            ['本月探索', [477, 1174, 441, 286], 'passport']
        ]
    },
    map: {
        file: '../pic/4E6B5871-8F68-4E3A-AA54-44832BFC4EF3.png',
        alt: '節點地圖。示意鐵道路線連接萬華、鶯歌、山佳、鳳鳴、中壢，預設選擇鶯歌。',
        navTop: 1510,
        actions: [
            ['搜尋站點／景點／活動', [28, 229, 743, 113], 'search'],
            ['地圖篩選', [790, 226, 127, 120], 'filter'],
            ['火車沿線', [24, 371, 274, 93], 'transport:火車沿線'],
            ['公車', [312, 371, 191, 93], 'transport:公車'],
            ['U-Bike', [513, 371, 226, 93], 'transport:U-Bike'],
            ['步行', [748, 371, 173, 93], 'transport:步行'],
            ['萬華', [58, 738, 132, 138], 'station:0'],
            ['鶯歌', [222, 664, 131, 220], 'station:1'],
            ['山佳', [402, 737, 132, 133], 'station:2'],
            ['鳳鳴', [581, 744, 131, 128], 'station:3'],
            ['中壢', [762, 736, 131, 131], 'station:4'],
            ['收藏鶯歌', [798, 1089, 114, 113], 'save:1'],
            ['去探索', [31, 1368, 878, 106], 'explore']
        ]
    },
    explore: {
        file: '../pic/CF313084-4366-4349-9310-7BDF3CEDB0EF.png',
        alt: '節點探索。鶯歌晃晃推薦、兩條精選路線、今日任務 2/3 和兩項附近活動。',
        navTop: 1563,
        actions: [
            ['全部', [17, 188, 144, 89], 'all'],
            ['市集', [161, 188, 154, 89], 'category:市集'],
            ['展覽', [315, 188, 155, 89], 'category:展覽'],
            ['散步', [470, 188, 155, 89], 'category:散步'],
            ['咖啡', [625, 188, 154, 89], 'category:咖啡'],
            ['任務', [780, 188, 145, 89], 'task'],
            ['看路線：鶯歌', [58, 554, 277, 77], 'map'],
            ['看更多精選探索', [725, 648, 202, 77], 'category:散步'],
            ['鶯歌陶瓷小鎮路線', [17, 729, 448, 302], 'place:0'],
            ['大漢溪河濱散步', [477, 729, 447, 302], 'place:1'],
            ['今日探索任務', [17, 1048, 907, 195], 'task'],
            ['鶯歌週末市集', [17, 1302, 448, 250], 'place:2'],
            ['陶藝新展：土與生活', [477, 1302, 447, 250], 'place:3']
        ]
    },
    passport: {
        file: '../pic/0F3DCF2E-7932-42FC-AF0D-5F8A9629C2EA.png',
        alt: '我的護照。已收集站點 6/18、完成任務 12、徽章 4。沿線紀錄、站點印章及徽章為示意。',
        navTop: 1530,
        actions: [
            ['已收集站點 6/18', [514, 263, 385, 144], 'stats:stations'],
            ['完成任務 12', [514, 409, 385, 143], 'stats:tasks'],
            ['獲得徽章 4', [514, 552, 385, 147], 'stats:badges'],
            ['萬華沿線紀錄', [62, 821, 132, 128], 'record:0'],
            ['鶯歌沿線紀錄', [236, 821, 132, 128], 'record:1'],
            ['山佳沿線紀錄', [409, 821, 132, 128], 'record:2'],
            ['鳳鳴沿線紀錄', [580, 821, 132, 128], 'record:3'],
            ['中壢沿線紀錄', [753, 821, 132, 128], 'record:4'],
            ['鶯歌印章', [64, 1045, 205, 185], 'record:1'],
            ['山佳印章', [278, 1045, 205, 185], 'record:2'],
            ['萬華印章', [492, 1045, 205, 185], 'record:0'],
            ['未解鎖的印章', [708, 1045, 185, 185], 'record:3'],
            ['鐵道徽章', [125, 1324, 169, 175], 'badge:0'],
            ['探索徽章', [300, 1324, 169, 175], 'badge:1'],
            ['攝影徽章', [476, 1324, 169, 175], 'badge:2'],
            ['未解鎖的徽章', [652, 1324, 169, 175], 'badge:3']
        ]
    }
};
const pages = { home: '首頁', map: '地圖', explore: '探索', passport: '護照' };
const stations = ['萬華', '鶯歌', '山佳', '鳳鳴', '中壢'];
const stationInfo = [
    '老街・寺廟・在地美食', '陶瓷小鎮・手作・老街', '河岸・鐵道・散步',
    '街區・日常・慢走', '市場・街景・小吃'
];
const places = [
    ['鶯歌陶瓷小鎮路線', '散步', '步行 6 分・停留 40 分'],
    ['大漢溪河濱散步', '散步', '步行 8 分・停留 30 分'],
    ['鶯歌週末市集', '市集', '鶯歌陶瓷老街廣場'],
    ['陶藝新展：土與生活', '展覽', '鶯歌陶瓷博物館'],
    ['老街咖啡小歇', '咖啡', '街角咖啡與短暫休息']
];
const badges = ['鐵道徽章', '探索徽章', '攝影徽章', '未解鎖的徽章'];
const transportModes = ['火車沿線', '公車', 'U-Bike', '步行'];
const saved = new Set();
const screen = document.querySelector('#reference');
const controls = document.querySelector('#controls');
const tabs = document.querySelector('#tabs');
const sheet = document.querySelector('#sheet');
const sheetTitle = document.querySelector('#sheet-title');
const sheetContent = document.querySelector('#sheet-content');
let transport = transportModes[0];

function currentPage() {
    const page = location.hash.slice(1);
    return Object.hasOwn(views, page) ? page : 'home';
}
function render() {
    const page = currentPage();
    const view = views[page];
    document.title = `節點｜${pages[page]}`;
    screen.src = view.file;
    screen.alt = view.alt;
    controls.replaceChildren(
        ...[['通知', [654, 75, 132, 118], 'notices'], ['我的', [786, 73, 119, 120], 'profile'], ...view.actions]
            .map(([label, box, action]) => hotspot(label, box, action))
    );
    tabs.replaceChildren(...[...Object.keys(pages), 'profile'].map((key, index) => {
        const left = [19, 208, 386, 566, 744][index];
        const right = [198, 379, 556, 737, 930][index];
        const label = key === 'profile' ? '我的' : key === 'home' && page === 'home' ? '今天' : pages[key];
        const control = hotspot(label, [left, view.navTop, right - left, 1672 - view.navTop], key);
        if (key === page) control.setAttribute('aria-current', 'page');
        return control;
    }));
}
function hotspot(label, [x, y, width, height], action) {
    const isLink = Object.hasOwn(views, action);
    const control = document.createElement(isLink ? 'a' : 'button');
    if (isLink) control.href = '#' + action;
    else {
        control.type = 'button';
        control.addEventListener('click', () => dispatch(action));
    }
    control.className = 'hotspot';
    control.dataset.action = action;
    control.setAttribute('aria-label', label);
    control.style.left = (100 * x / 941) + '%';
    control.style.top = (100 * y / 1672) + '%';
    control.style.width = (100 * width / 941) + '%';
    control.style.height = (100 * height / 1672) + '%';
    if (action === 'save:1') {
        control.dataset.saved = String(saved.has(1));
        control.setAttribute('aria-pressed', String(saved.has(1)));
    }
    return control;
}
function paragraph(text) {
    const el = document.createElement('p');
    el.textContent = text;
    return el;
}
function option(label, action, selected = false) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    if (selected) el.className = 'selected';
    el.addEventListener('click', () => dispatch(action));
    return el;
}
function list(items) {
    const el = document.createElement('div');
    el.className = 'sheet-list';
    el.append(...items);
    return el;
}
function openSheet(title, ...content) {
    const wasOpen = sheet.open;
    sheetTitle.textContent = title;
    sheetContent.replaceChildren(...content);
    if (!wasOpen) sheet.showModal();
    else sheet.querySelector('.close').focus();
}
function search() {
    const input = document.createElement('input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.placeholder = '搜尋站點／景點／活動';
    input.setAttribute('aria-label', input.placeholder);
    const results = list([]);
    results.setAttribute('aria-live', 'polite');
    function update() {
        const term = input.value.trim();
        const matches = stations.flatMap((name, i) =>
            (name + stationInfo[i]).includes(term) ? [option(name, `station:${i}`)] : []
        );
        if (term) places.forEach(([name, category], i) => {
            if ((name + category).includes(term)) matches.push(option(name, `place:${i}`));
        });
        results.replaceChildren(...(matches.length ? matches : [paragraph('沒有符合的地點')]));
    }
    input.addEventListener('input', update);
    update();
    openSheet('搜尋', input, results);
    input.focus();
}
function stationDetail(index) {
    openSheet(stations[index],
        paragraph(stationInfo[index] + '（示意）'),
        list([option(saved.has(index) ? '取消收藏' : '收藏這個站點', `save:${index}`, saved.has(index)),
            option('前往探索', 'explore')])
    );
}
function updateSaveControl() {
    const control = controls.querySelector('[data-action="save:1"]');
    if (control) {
        control.dataset.saved = String(saved.has(1));
        control.setAttribute('aria-pressed', String(saved.has(1)));
    }
}
function dispatch(action) {
    const [kind, value] = action.split(':');
    const index = Number(value);
    if (Object.hasOwn(views, kind)) {
        sheet.close();
        location.hash = kind;
        return;
    }
    switch (kind) {
        case 'notices': openSheet('通知', paragraph('目前沒有新的通知。')); break;
        case 'schedule': openSheet('下一個行程', paragraph('13:00 中壢上課（示意）。')); break;
        case 'profile': openSheet('我的', paragraph('收藏站點'),
            saved.size ? list([...saved].map(i => option(stations[i], `station:${i}`))) : paragraph('收藏的站點會顯示在這裡。')); break;
        case 'search': search(); break;
        case 'filter': openSheet('地圖篩選', list(transportModes.map(mode => option(mode, `transport:${mode}`, mode === transport)))); break;
        case 'transport':
            transport = value;
            openSheet(value, paragraph('交通情境示意。'), list(stations.map((name, i) => option(name, `station:${i}`))));
            break;
        case 'station': stationDetail(index); break;
        case 'save':
            if (saved.has(index)) saved.delete(index);
            else saved.add(index);
            updateSaveControl();
            if (sheet.open) stationDetail(index);
            break;
        case 'all':
            if (sheet.open) sheet.close();
            break;
        case 'task': openSheet('今日探索任務', paragraph('在鶯歌完成 3 個節點打卡，目前 2/3（示意）。')); break;
        case 'category': openSheet(value, list(places.flatMap(([name, category], i) =>
            category === value ? [option(name, `place:${i}`)] : []
        ))); break;
        case 'place': {
            const [name, category, note] = places[index];
            openSheet(name, paragraph(`${category}・${note}（示意）`), option('開啟示意地圖', 'map'));
            break;
        }
        case 'record': openSheet(stations[index],
            paragraph(index < 3 ? '沿線紀錄與站點印章（示意）。' : '這個站點的印章尚未解鎖。')); break;
        case 'badge': openSheet(badges[index],
            paragraph(index < 3 ? '護照中的收藏示意。' : '完成對應探索後，會在護照中顯示。')); break;
        case 'stats': {
            const [title, detail] = {
                stations: ['已收集站點', '6/18'], tasks: ['完成任務', '12'], badges: ['獲得徽章', '4']
            }[value];
            openSheet(title, paragraph(detail + '（示意紀錄）'));
            break;
        }
    }
}
window.addEventListener('hashchange', () => {
    if (sheet.open) sheet.close();
    render();
    window.scrollTo(0, 0);
});
render();
