# AI字幕

選影片，選模型，開始辨識

校對字幕，刪嗯啊先預覽再確認，產生清單逐項確認，下載SRT

進階有詞庫、匯入字幕、章節、原話SRT、VTT、TXT

## 本機開啟

```bash
cd workspace/ai-subtitle-web
python3 -m http.server 8765
```

開 `http://127.0.0.1:8765/index.html`

辨識在瀏覽器本機跑，第一次下載Whisper模型，準確版約250MB，快速版約80MB，精準時間版較慢

SRT為UTF-8 with BOM

## 檔案

- `index.html`
- `styles.css`
- `app.js`
- `asr-worker.js`
- `lib.js`
- `tests.mjs`，執行 `node tests.mjs`
- `TEST-REPORT.md`
