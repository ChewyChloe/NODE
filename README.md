# 節點 NODE

熟悉的路上，還有沒去過的地方。

從原本的生活行程與通勤路線，找出不影響下一個行程的探索機會，打卡、集章、日誌與分享自己的旅遊生活！

## 產品圖像

<table>
  <tr>
    <th>通勤節點</th>
    <th>沿途體驗</th>
    <th>探索徽章</th>
  </tr>
  <tr>
    <td><img src="apps/web/assets/atlas/yingge-station.png" width="225" alt="NODE 地圖中的鶯歌車站插圖"></td>
    <td><img src="apps/web/assets/activity-pottery_workshop_v1.webp" width="225" alt="NODE 探索活動中的陶藝體驗插圖"></td>
    <td><img src="apps/web/assets/badge-0.png" width="225" alt="NODE 探索徽章素材"></td>
  </tr>
</table>

上圖是專案內的實際素材。[介面設計參考](docs/prototypes/pic)可另行查看，並非目前版本的操作截圖。

## 執行

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

開啟 `http://127.0.0.1:8080/apps/web/`。App 不需安裝 npm 套件；地理打卡需 HTTPS 或受信任的本機地址。

需要同源交通資料時改用 `python3 services/planning/server.py`。TDX 真實交通目前為 BLOCKED，未知資料一律標「待確認」。

## 測試

```bash
npm --prefix apps/web test
```

## 文件

- 產品：[PRODUCT.md](PRODUCT.md)・[PRD.md](PRD.md)・[REQUIREMENTS.md](REQUIREMENTS.md)・[BACKLOG.md](BACKLOG.md)・需求原文 [docs/source](docs/source)
- 設計：[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)・[參考圖](docs/prototypes/pic)・素材庫 [design](design)
- 技術：[ARCHITECTURE.md](ARCHITECTURE.md)・[DATA_MODEL.md](DATA_MODEL.md)・[DATABASE.md](DATABASE.md)・[specs](specs)
- 資料與安全：[API_REGISTRY.md](API_REGISTRY.md)・[DATA_SOURCES.md](DATA_SOURCES.md)・[PRIVACY.md](PRIVACY.md)・[SECURITY.md](SECURITY.md)
- 驗收紀錄：[TASKS.md](TASKS.md)・[docs/launch-review.md](docs/launch-review.md)・[docs/taoyuan-rollout.md](docs/taoyuan-rollout.md)
- 開發規範：[AGENTS.md](AGENTS.md)
