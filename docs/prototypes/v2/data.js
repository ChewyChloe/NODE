// Phase 0 design fixtures. No live transport, weather, location, or user records.
export const screens=[['home','今天'],['map','地圖 / Time Lens'],['detail','探索詳情'],['journey','Journey Mode'],['passport','城市護照'],['share','限動分享']];
export const directions={
 pocket:{letter:'A',name:'口袋散步簿',subtitle:'把今天的一小段路，收進自己的繪本。',concept:'日記式構圖・手繪場景・翻閱收藏',colors:['#81C784','#FFF9C4','#FF8A65'],character:'spirit',homeTitle:'今天，留一點空白\n給沒去過的地方。',material:'鉛筆線、暖紙纖維、手帳貼角',reason:'角色住在今天的生活場景裡，推薦像一張夾在頁邊的小紙條。閱讀順序由陪伴走向一個具體行動。',advantage:'溫暖且容易理解；單一推薦與清楚的生活狀態，適合日常打開。',tradeoff:'頁面太像手帳時容易降低操作辨識；地圖與 Journey 刻意減少材質。',cost:'中：原創 SVG 場景與印章可逐步增加，不需要 3D；需維護紙感與資訊對比。'},
 garden:{letter:'B',name:'街角共生園',subtitle:'每次認識一個地方，日常就多一點生長。',concept:'探索式構圖・地景路徑・生長圖鑑',colors:['#80CBC4','#81D4FA','#FFD54F'],character:'roamer',homeTitle:'日常的路上，\n長出一點新發現。',material:'色鉛筆地景、剪紙色塊、圓潤壓印',reason:'以一小片正在生長的城市地景包住角色與節點，地圖的探索感自然延伸到收藏圖鑑。',advantage:'探索與累積最鮮明，角色和可操作節點共享同一世界。',tradeoff:'避免把植物長大綁成連續打卡壓力；圖鑑生長不能冒充真實步數或造訪。',cost:'中高：需維護節點與圖鑑的場景狀態；先以 SVG 分層，不加入 WebGL。'},
 post:{letter:'C',name:'城市來信',subtitle:'城市寄來一封信，邀你寫下自己的那一頁。',concept:'書信式構圖・地方小誌・郵票索引',colors:['#FF8A65','#FFF9C4','#F48FB1'],character:'bird',homeTitle:'有一封來自城市\n的小小邀請。',material:'未塗佈信紙、折痕、有限套色印泥',reason:'角色是傳遞地方消息的陪伴者；一封當日來信只留一個推薦，收藏與分享成為同一段故事的下一頁。',advantage:'地方敘事與分享辨識度強，內容較多時仍能維持閱讀層次。',tradeoff:'不能把所有控制做成難辨認的郵票；交通資料必須離開裝飾信封，使用直接標籤。',cost:'中：需要信件與地方章的原創版式；可離線完整閱讀，不依賴大型媒體。'}
};
export const characters={
 spirit:{name:'節點精靈型',nickname:'接接（暫名）',summary:'由兩個紙環相扣而成的小精靈，像路線相遇時留在頁上的記號。沒有葉芽頭頂或既有角色輪廓。',role:'讓「選了哪個節點、接上哪段路」變得可見。',interaction:'點一下給當日一句問候；選站時扣環朝向新路線；資料不明時攤開空白紙環，不用哭臉或催促。',surfaces:'首頁：在頁邊探頭；地圖：只在選中站旁短暫出現；任務：替使用者夾書籤；護照：壓印環形章；分享：署名小圖。',risk:'抽象度較高，需測試是否能被理解為陪伴者；不能靠動作才讓人看懂狀態。'},
 roamer:{name:'小旅伴型生物',nickname:'路米（暫名）',summary:'圓潤的紙石小生物，四隻短腳、側邊小口袋與不對稱布片耳。形體中性，不借用既有角色比例。',role:'陪使用者走過路線、整理探索所得，重點是一起看見，而非養成要求。',interaction:'問候、翻出收藏、收好一片地方圖像；使用者略過任務時照樣平靜相伴，不扣成長或連續紀錄。',surfaces:'首頁：坐在今日地景；地圖：角落的小比例定位提示；任務：拿出一張便箋；護照：整理圖鑑；分享：在照片旁留下足跡。',risk:'最有陪伴感，也最容易滑向黏土玩具風；限制厚陰影、腮紅及幼態比例。'},
 bird:{name:'城市小動物型',nickname:'巷雀（暫名）',summary:'以常見城市小鳥為起點的原創紙感角色，略歪的翅膀與短尾，頸側帶一小條路線布帶。',role:'把地方故事、活動與使用者自己的紀錄串起來，不是替使用者決定行程。',interaction:'在來信旁停留、啄出一個可選地點、遞上印章；交通警示時安靜退到頁外，不以可愛動作淡化風險。',surfaces:'首頁：當日信件旁；地圖：站點故事入口；任務：找一個街角細節；護照：地方鳥瞰章；分享：小型寄件標記。',risk:'可能被看成郵務 App，需用地圖與探索行動保持城市產品定位。'}
};
export const places=[
 {id:'book',name:'河岸小書屋',station:'紙巷站',category:'閱讀 / 地方小誌',minimum:25,walk:6,stay:20,tag:'在紙巷轉個彎',copy:'一扇朝向河岸的小窗，幾本關於地方的書。今天不用看完什麼，找到一頁想留下的故事就好。',task:'找一本和這座城市有關的書，記下一句你想帶走的話。',stamp:'書屋章'},
 {id:'park',name:'風庭口袋公園',station:'風庭站',category:'散步 / 街角觀察',minimum:40,walk:8,stay:15,tag:'走進街區的空白',copy:'穿過一小段樹蔭，看看平常沒注意到的窗、花台與長椅。停下來，也是一種探索。',task:'找到一個讓你想多看一眼的街角細節。',stamp:'風庭章'},
 {id:'atelier',name:'橋邊小展間',station:'橋邊站',category:'地方工藝 / 小展覽',minimum:65,walk:10,stay:30,tag:'多認識一種日常',copy:'一間虛構的地方展間，把城市裡的材料、工藝與生活片段放在一起。',task:'選一件你喜歡的作品，想想它和日常生活的關係。',stamp:'橋邊章'}
];
export const specimenNotice='設計模擬：虛構地點、班次、天氣與收藏；非交通建議。';
