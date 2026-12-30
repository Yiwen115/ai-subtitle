# AI字幕

選一支或多支影片，選模型與中英、中泰，按自動完成

也可直接匯入中文SRT或TXT，不用影片，選中英或中泰後按自動完成或產生翻譯，保留原時間軸

自動辨識、去重切句、照刪除詞與替換規則整理、逐句翻譯、產生確認清單、準備SRT，多支逐支跑，失敗繼續下一支，可中斷後繼續

完成後下載中文SRT、中英SRT或中泰SRT，雙語為中文上、譯文下，UTF-8 with BOM，檔名標中英或中泰

校對區可改中文與譯文，改中文後可重翻該句或全部，翻譯失敗標未翻譯並保留中文

進階可改刪除詞與替換，刪除詞一行一個，替換一行一組原詞→新詞，按儲存後下一支沿用，也可清空

詞庫一行一個專有名詞，也可寫「書法e動=Calligraphy e-Movement」固定譯法，沒寫譯法時盡量保留原詞

翻譯逐句檢查專有名詞、數字年份單位、否定詞、條件句、空白、照抄中文與長度異常，有風險的句子再回譯核對，檢查不過集中列翻譯待確認，不宣稱100%正確

手動校對、預覽規則、詞庫、匯入字幕、章節、原話SRT、VTT、TXT都保留

## 本機開啟

```bash
cd workspace/ai-subtitle-web
python3 -m http.server 8765
```

開 `http://127.0.0.1:8765/index.html`

辨識在瀏覽器本機跑，第一次下載Whisper模型，準確版約250MB，快速版約80MB，精準時間版較慢

翻譯優先用Chrome內建Translator API，桌機Chrome138以上較有機會可用，第一次下載語言包並顯示進度

Chrome不可用時改用免費瀏覽器端模型，英文用Xenova/opus-mt-zh-en量化版約119MB，回譯核對可能再下載Xenova/opus-mt-en-zh約119MB

泰文用Xenova/nllb-200-distilled-600M量化版約912MB，第一次下載很久且吃記憶體，手機不建議，授權為CC-BY-NC-4.0，商用前需另外確認

模型下載後存進瀏覽器快取，文字不綁付費API，翻譯品質仍需人工確認

## 檔案

- `index.html`
- `styles.css`
- `app.js`
- `asr-worker.js`
- `translation-worker.js`
- `lib.js`
- `tests.mjs`，執行 `node tests.mjs`
- `TEST-REPORT.md`
