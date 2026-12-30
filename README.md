# AI字幕

選一支或多支影片，選模型，按自動完成

自動辨識、去重切句、照刪除詞與替換規則整理、產生確認清單、準備SRT，多支逐支跑，失敗繼續下一支，可中斷後繼續

完成後在匯出下載SRT，確認區逐項確認疑似口誤與專有名詞，不自動改

進階可改刪除詞與替換，刪除詞一行一個，替換一行一組原詞→新詞，按儲存後下一支沿用，也可清空

手動校對、預覽規則、詞庫、匯入字幕、章節、原話SRT、VTT、TXT都保留

## 本機開啟

```bash
cd workspace/ai-subtitle-web
python3 -m http.server 8765
```

開 `http://127.0.0.1:8765/index.html`

辨識在瀏覽器本機跑，第一次下載Whisper模型，準確版約250MB，快速版約80MB，精準時間版較慢

SRT為UTF-8 with BOM，檔名帶原影片名

## 檔案

- `index.html`
- `styles.css`
- `app.js`
- `asr-worker.js`
- `lib.js`
- `tests.mjs`，執行 `node tests.mjs`
- `TEST-REPORT.md`
