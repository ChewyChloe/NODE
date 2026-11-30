const stations = ['萬華','鶯歌','山佳','鳳鳴','中壢'];
const stationInfo = ['老街・寺廟・在地美食','陶瓷小鎮・手作・老街','河岸・鐵道・散步','街區・日常・慢走','市場・街景・小吃'];
const modes = [['火車沿線','train'],['公車','bus'],['U-Bike','bike'],['步行','walk']];
const cats = [['全部',''],['市集','bag'],['展覽','museum'],['散步','walk'],['咖啡','cup'],['任務','flag']];
const cards = [
 ['鶯歌陶瓷小鎮路線','town','散步','步行6分','停留40分'],
 ['大漢溪河濱散步','river','散步','步行8分','停留30分'],
 ['鶯歌週末市集','market','市集','01 月 27 日（日）','鶯歌陶瓷老街廣場'],
 ['陶藝新展：土與生活','exhibit','展覽','即日起～03 月 10 日','鶯歌陶瓷博物館'],
 ['老街咖啡小歇','coffee','咖啡','步行5分','紙巷街角']
];
const stats = [['pin','已收集站點','6/18','lime'],['task','完成任務','12','rose'],['star','獲得徽章','4','yellow']];
const snapshot = {
 source: 'fixture', date: '01 月 26 日（六）　11:24', weather: '22°C 多雲',
 journey: { time:'13:00', title:'中壢上課', transit:'台鐵正常 / 預計抵達 12:54' },
 progress: {current:6, total:10}, task: {current:2,total:3}
};

export { stations, stationInfo, modes, cats, cards, stats, snapshot };
