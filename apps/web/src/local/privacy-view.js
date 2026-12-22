import {card,node} from './ui.js';

// Licence texts open in a new tab, so the installed app keeps its own screen and its 返回.
function licence(host,label,href){
    const link=node('a',label+' ↗',host,'node-text');
    link.href=href;link.target='_blank';link.rel='noopener';
    return link;
}
export function privacyView(parent){
    const privacy=card(parent,'隱私權政策','臺灣測試版資料說明','cream');
    node('p','行事曆、收藏、打卡、照片和繪本保存在目前的瀏覽器或 App。不登入也能使用全部本機功能。',privacy);
    node('p','使用 Google 登入時，NODE 只取得 Google 提供的帳號識別碼和名稱，不會取得電子郵件或密碼。只有你按下「開始同步」後，行程、行事曆、收藏、打卡和日誌文字才會存到 NODE 的雲端資料庫（Cloudflare D1）；照片不會上傳。連接 Google 行事曆需要你另外同意：NODE 只能讀取主要行事曆未來 60 天的行程，行程內容只存在你的裝置，資料庫只存加密的讀取權限；可以隨時中斷連接。你可以隨時停止同步、刪除雲端紀錄或刪除帳號。',privacy);
    node('p','和朋友共遊時，你填的暱稱、有空的時段、提議的地點和投票會存到 NODE 的雲端資料庫，只有加入同一個共遊的人看得到。退出時會刪除你的暱稱、時段和投票；發起人刪除共遊，或共遊日期過後 7 天，全部資料都會刪除。',privacy);
    node('p','定位、相機和通知由你選擇是否開啟，也可以在瀏覽器或裝置設定撤銷。道路圖磚由國土測繪中心提供，地圖載入時會向該服務發送匿名請求。開啟外部導航時，由該服務處理查詢地點。',privacy);
    const storage=card(parent,'Cookie 與裝置儲存','登入與離線使用','cream');
    node('p','登入使用必要的 Cookie，最長保留 30 天，登出時清除。網站也使用裝置儲存保留紀錄與偏好，並快取離線畫面。',storage);
    const minor=card(parent,'未成年使用者','', 'cream');
    node('p','測試版目前尚未提供監護人同意及撤回流程。開啟定位或匯入行事曆前，請先與監護人確認。',minor);
    const terms=card(parent,'測試版使用條款','', 'cream');
    node('p','班表、票價和地方資訊可能更新。出發或購票前請核對官方公告。',terms);
    node('p','NODE 測試版目前不提供付費訂閱或售票，因此沒有 NODE 訂閱取消或退款流程。交通業者的購票與退票依其規則辦理。',terms);
    node('p','補資料清單會在這台裝置記下各景點被查看的次數，只有景點編號與次數，不含時間、位置或行程，也不會上傳；可在該頁清除。',terms);
    const data=card(parent,'刪除資料','', 'cream');
    node('p','可在本機資料管理清除工作區，在帳號頁刪除雲端紀錄或整個帳號。已下載的備份、照片和分享圖片請自行刪除。若要清除網站設定或其他留存資料，請使用瀏覽器的網站資料設定。',data);
    const link=node('a','前往本機資料管理',data,'node-text');
    link.href='#local-backup';
    const credits=card(parent,'素材授權','字型與地圖來源','cream');
    node('p','NODE 圓體衍生自 jf open 粉圓，漢字部分源自 Kosugi Maru。',credits);
    licence(credits,'粉圓字型授權（OFL 1.1）','assets/huninn-OFL.txt');
    node('p','大標題字型 NODE Display 為饅頭黑體（Mantou Sans）的子集，衍生自 Dela Gothic One。',credits);
    licence(credits,'饅頭黑體字型授權（OFL 1.1）','assets/mantou-sans-OFL.txt');
    licence(credits,'Apache 2.0 授權','assets/Apache-2.0.txt');
}
