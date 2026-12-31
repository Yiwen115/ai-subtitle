import { Converter } from './opencc-cn2t.js';
// 純函式邏輯：字幕清理、切句、去重、疑似問題偵測、匯出格式
// 這個檔案同時被瀏覽器 app.js 與 Node 測試 tests.mjs 使用

let uidCounter = 1;
export function uid(prefix = 'cue') {
  return `${prefix}-${Date.now().toString(36)}-${(uidCounter++).toString(36)}`;
}

// 本機打包OpenCC簡轉繁，靜態載入完成才執行，避免雲端簡體在轉換器未就緒時外洩
const openccConvert = Converter({ from: 'cn', to: 'tw' });
export function basicSimplifiedToTraditional(text) {
  return openccConvert(String(text || '')).replaceAll('點贊', '點讚');
}
export const toTraditionalText = basicSimplifiedToTraditional;

// 字幕清理：不要句號、英文與數字前後不加空格、去掉多餘空白與標點
// 只做格式清理，不改原意；專有名詞同音字不在這裡自動改
export function cleanCueText(text) {
  let t = basicSimplifiedToTraditional(String(text || '')).trim();
  t = t.replace(/。/g, '，');
  t = t.replace(/\s+/g, ' ');
  // 中文與英文/數字之間不留空格
  t = t.replace(/([\u4e00-\u9fff])\s+([A-Za-z0-9])/g, '$1$2');
  t = t.replace(/([A-Za-z0-9])\s+([\u4e00-\u9fff])/g, '$1$2');
  t = t.replace(/\s+([，。、；：？！,.!?;:])/g, '$1');
  t = t.replace(/([，。、；：])\s+/g, '$1');
  t = t.replace(/，{2,}/g, '，').replace(/、{2,}/g, '、');
  t = t.replace(/^[，。、；：\s]+/, '').replace(/[，、；：\s]+$/, '');
  return t.trim();
}

export function formatClock(sec, withMs = false) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const base = h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (!withMs) return base;
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  return `${base}.${String(ms).padStart(3, '0')}`;
}

export function formatSrtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  const carry = ms === 1000 ? 1 : 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s + carry).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

export function formatVttTime(sec) {
  return formatSrtTime(sec).replace(',', '.');
}

export function parseClock(str) {
  const t = String(str || '').trim().replace(',', '.');
  const parts = t.split(':').map((p) => Number(p));
  if (parts.some((p) => isNaN(p))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

export function cuesToSrt(cues) {
  return cues
    .filter((c) => c.text && c.text.trim())
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(Math.max(c.end, c.start + 0.1))}\n${wrapChineseText(c.text)}`)
    .join('\n\n') + '\n';
}

export function cuesToVtt(cues) {
  return 'WEBVTT\n\n' + cues
    .filter((c) => c.text && c.text.trim())
    .map((c) => `${formatVttTime(c.start)} --> ${formatVttTime(Math.max(c.end, c.start + 0.1))}\n${wrapChineseText(c.text)}`)
    .join('\n\n') + '\n';
}

export function cuesToTxt(cues, withTime = true) {
  return cues
    .filter((c) => c.text && c.text.trim())
    .map((c) => (withTime ? `[${formatClock(c.start)}] ${cleanCueText(c.text)}` : cleanCueText(c.text)))
    .join('\n') + '\n';
}


// ---------- 格式轉換（概念參考SubtitleEdit的多格式匯入匯出，只借概念未複製程式碼） ----------
export function formatAssTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const cs = Math.round(sec * 100);
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
function assColor(hex, alpha = '00') {
  const m = String(hex || '#ffffff').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return `&H${alpha}FFFFFF`;
  const [r, g, b] = [0, 2, 4].map((i) => m[1].slice(i, i + 2).toUpperCase());
  return `&H${alpha}${b}${g}${r}`;
}
export function cuesToAss(cues, style = {}) {
  const st = normalizeSubtitleStyle(typeof style === 'string' ? { preset: style } : style);
  const alignment = st.position === 'top' ? 8 : st.position === 'middle' ? 5 : 2;
  const back = st.background && st.background !== 'transparent' ? assColor(st.background, '40') : '&H00000000';
  const borderStyle = st.background && st.background !== 'transparent' ? 3 : 1;
  const lines = [
    '[Script Info]', 'Title: AI字幕', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 0', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Noto Sans TC,${Math.round(st.size * 1.6)},${assColor(st.fill)},${assColor(st.fill)},${assColor(st.outline)},${back},${st.bold ? -1 : 0},0,0,0,100,100,0,0,${borderStyle},3,1,${alignment},40,40,48,1`,
    '', '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  for (const c of cues || []) {
    if (!c.text?.trim()) continue;
    const text = wrapChineseText(subtitleDisplayText(c.text, st)).replace(/\n/g, '\\N').replace(/[{}]/g, '');
    lines.push(`Dialogue: 0,${formatAssTime(c.start)},${formatAssTime(Math.max(c.end, c.start + 0.1))},Default,,0,0,0,,${text}`);
  }
  return lines.join('\n') + '\n';
}
export function assDownload(cues, fileName = '字幕', style = {}) {
  const base = String(fileName).replace(/\.[^.]+$/, '');
  return { filename: `${base}-字幕.ass`, text: '\ufeff' + cuesToAss(cues, style), mime: 'text/plain;charset=utf-8' };
}
export function convertSubtitleFormat(cues, format = 'srt', style = {}) {
  const fmt = String(format).toLowerCase();
  if (fmt === 'ass') return { format: 'ass', ext: 'ass', mime: 'text/plain;charset=utf-8', text: '\ufeff' + cuesToAss(cues, style) };
  if (fmt === 'vtt') return { format: 'vtt', ext: 'vtt', mime: 'text/vtt;charset=utf-8', text: '\ufeff' + cuesToVtt(cues) };
  if (fmt === 'txt') return { format: 'txt', ext: 'txt', mime: 'text/plain;charset=utf-8', text: '\ufeff' + cuesToTxt(cues) };
  return { format: 'srt', ext: 'srt', mime: 'text/plain;charset=utf-8', text: '\ufeff' + cuesToSrt(cues) };
}
export function parseAss(text) {
  const cues = [];
  for (const line of String(text || '').replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (!/^Dialogue:/i.test(line.trim())) continue;
    const parts = line.trim().slice(line.indexOf(':') + 1).split(',');
    if (parts.length < 10) continue;
    const start = parseClock(parts[1].trim());
    const end = parseClock(parts[2].trim());
    const body = parts.slice(9).join(',').replace(/\\N/gi, ' ').replace(/\{[^}]*\}/g, '');
    if (start == null || !body.trim()) continue;
    cues.push({ id: uid(), start, end: end == null ? start + 3 : Math.max(end, start + 0.1), text: cleanCueText(body) });
  }
  return cues.sort((a, b) => a.start - b.start);
}
export function parseSubtitleFile(text, fileName = '') {
  const name = String(fileName).toLowerCase();
  if (name.endsWith('.ass') || name.endsWith('.ssa') || /\[Events\]/i.test(text)) return parseAss(text);
  if (name.endsWith('.srt') || name.endsWith('.vtt') || /-->/.test(text)) return parseSrt(text);
  return parseTxtTranscript(text);
}

export function parseSrt(text) {
  const cues = [];
  const blocks = String(text || '').replace(/^\ufeff/, '').trim().split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;
    const [a, b] = timeLine.split('-->').map((s) => s.trim());
    const start = parseClock(a);
    const end = parseClock(b);
    const idx = lines.indexOf(timeLine);
    const bodyLines = lines.slice(idx + 1);
    const body = bodyLines.join(' ');
    if (start == null || !body) continue;
    const cue = { id: uid(), start, end: end == null ? start + 3 : end, text: cleanCueText(body) };
    // 匯入既有雙語SRT時保留第二行譯文，中文時間軸不變
    if (bodyLines.length >= 2 && /[\u3400-\u9fff]/.test(bodyLines[0])) {
      const second = bodyLines.slice(1).join(' ').trim();
      const thaiCount = (second.match(/[\u0e00-\u0e7f]/g) || []).length;
      const latinCount = (second.match(/[A-Za-z]/g) || []).length;
      const cjkCount = (second.match(/[\u3400-\u9fff]/g) || []).length;
      const lang = thaiCount >= 2 ? 'th' : (latinCount >= 3 && latinCount > cjkCount ? 'en' : '');
      if (lang) {
        cue.text = cleanCueText(bodyLines[0]);
        cue.translations = { [lang]: second };
        cue.translationStatus = { [lang]: 'check' };
        cue.translationChecks = { [lang]: validateTranslation(cue.text, second, lang) };
        if (!cue.translationChecks[lang].length) cue.translationStatus[lang] = 'ok';
      }
    }
    cues.push(cue);
  }
  return cues;
}

export function parseTxtTranscript(text) {
  const lines = String(text || '').replace(/^\ufeff/, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const cues = [];
  let cursor = 0;
  for (const line of lines) {
    const m = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\]?\s*(.+)$/);
    if (m) {
      const start = parseClock(m[1]);
      cues.push({ id: uid(), start, end: start + 3, text: cleanCueText(m[2]) });
      cursor = start + 3;
    } else {
      cues.push({ id: uid(), start: cursor, end: cursor + 3, text: cleanCueText(line) });
      cursor += 3;
    }
  }
  // 讓每一句結束時間接到下一句開始，避免重疊
  for (let i = 0; i < cues.length - 1; i++) {
    if (cues[i].end > cues[i + 1].start) cues[i].end = Math.max(cues[i].start + 0.5, cues[i + 1].start);
  }
  return cues;
}

function similarity(a, b) {
  const x = a.replace(/[\s，。、；：？！]/g, '');
  const y = b.replace(/[\s，。、；：？！]/g, '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  const shorter = x.length <= y.length ? x : y;
  const longer = x.length <= y.length ? y : x;
  if (longer.includes(shorter)) return shorter.length / longer.length;
  // bigram Dice
  const grams = (s) => {
    const set = new Set();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const gx = grams(x); const gy = grams(y);
  let hit = 0;
  for (const g of gx) if (gy.has(g)) hit++;
  return (2 * hit) / (gx.size + gy.size || 1);
}

// 去掉分段辨識在邊界產生的重複句：與前一句高度相似、或整句是前後句拼接的重複
export function dedupeCues(cues) {
  const out = [];
  for (const cue of cues) {
    const text = cleanCueText(cue.text);
    if (!text) continue;
    const prev = out[out.length - 1];
    if (prev && similarity(prev.text, text) > 0.85) {
      prev.end = Math.max(prev.end, cue.end);
      continue;
    }
    // 這句以「前一句的完整版」開頭時，保留較完整的這句，取代前一句
    if (prev && text.startsWith(prev.text) && text.length > prev.text.length) {
      prev.text = text;
      prev.end = Math.max(prev.end, cue.end);
      continue;
    }
    // 分段邊界重複：這句中段開始重播前面的內容，只保留重複開始前的新內容
    if (prev && text.length > 12) {
      const probe = prev.text.slice(0, Math.min(10, prev.text.length));
      const repeatAt = text.indexOf(probe);
      if (repeatAt > 0) {
        const fresh = cleanCueText(text.slice(0, repeatAt));
        if (fresh.length >= 4 && similarity(prev.text, fresh) <= 0.85) {
          out.push({ ...cue, text: fresh });
        }
        continue;
      }
      if (repeatAt === 0) {
        // 同開頭但後半不同：保留較完整的一句，避免把新內容整句丟掉
        if (text.length >= prev.text.length - 4) {
          prev.text = text;
          prev.end = Math.max(prev.end, cue.end);
        }
        continue;
      }
    }
    out.push({ ...cue, text });
  }
  return out;
}

// 太長的字幕依標點或長度拆句，時間依字數比例分配
export function splitLongCues(cues, maxChars = MAX_CHINESE_LINE_CHARS) {
  const out = [];
  for (const cue of cues) {
    const text = cleanCueText(cue.text);
    if (text.length <= maxChars) { out.push({ ...cue, text }); continue; }
    const parts = [];
    let rest = text;
    while (rest.length > maxChars) {
      let cut = -1;
      for (const sep of ['，', '、', '；', '：']) {
        const idx = rest.lastIndexOf(sep, maxChars);
        if (idx > maxChars * 0.4) { cut = idx; break; }
      }
      if (cut < 0) cut = maxChars - 1;
      parts.push(rest.slice(0, cut + 1).replace(/[，、；：]$/, ''));
      rest = rest.slice(cut + 1);
    }
    if (rest) parts.push(rest);
    const total = parts.reduce((a, p) => a + p.length, 0) || 1;
    let t = cue.start;
    parts.forEach((p, i) => {
      const dur = (cue.end - cue.start) * (p.length / total);
      out.push({ id: i === 0 ? cue.id : uid(), start: t, end: i === parts.length - 1 ? cue.end : t + dur, text: p });
      t += dur;
    });
  }
  return out;
}


// ---------- 輕量參考模型：邊界機率、詞庫、修正、翻譯記憶（非大模型訓練） ----------
let referenceModel = null;
export function setReferenceModel(model) {
  referenceModel = model && model.segmentation?.boundary ? model : null;
  return Boolean(referenceModel);
}
export function getReferenceModel() { return referenceModel; }
export function referenceGlossaryEntries(lang = 'en') {
  return (referenceModel?.glossary || []).map((g) => ({ term: g.term, translation: g[lang] || g.en || '' }));
}
export function referenceCorrectionSuggestions(text) {
  const source = String(text || '');
  return (referenceModel?.corrections || [])
    .filter((c) => c.from && c.to && source.includes(c.from) && !source.includes(c.to))
    .map((c) => ({ found: c.from, suggestion: c.to }));
}
export function referenceTranslationMemoryLookup(text, lang = 'en') {
  const key = String(text || '').replace(/\s+/g, '').replace(/[，。、；：]$/g, '');
  const hit = (referenceModel?.translationMemory || []).find((t) => t.zh === key);
  return hit?.[lang] || '';
}
export function referenceBoundaryScore(text, pos, segLen) {
  const boundary = referenceModel?.segmentation?.boundary;
  if (!boundary) return 0;
  const source = String(text || '').replace(/\s+/g, '');
  const L = source.slice(Math.max(0, pos - 3), pos);
  const R = source.slice(pos, pos + 3);
  const feats = [];
  if (L) feats.push('L1=' + L.slice(-1));
  if (L.length >= 2) feats.push('L2=' + L.slice(-2));
  if (R) feats.push('R1=' + R[0]);
  if (R.length >= 2) feats.push('R2=' + R.slice(0, 2));
  if (R.length >= 3) feats.push('R3=' + R.slice(0, 3));
  if (L && R) feats.push('X=' + L.slice(-1) + '|' + R[0]);
  feats.push('LEN=' + Math.min(segLen, 16));
  return boundary.bias + feats.reduce((sum, f) => sum + (boundary.weights[f] || 0), 0);
}

// ---------- 自然斷句：先接碎句，再依語意重切，中文一行最多15字 ----------
export const MAX_CHINESE_LINE_CHARS = 15;
const BREAK_BEFORE_WORDS = ['可是', '但是', '所以', '因此', '因為', '後來', '然後', '而且', '如果', '接下來', '最後', '之後', '不過', '只是', '其實', '另外', '同時', '於是', '結果', '這時', '當時', '剛剛', '這是', '這一節', '這個單元', '我們這', '那主要', '組成', '進行這個'];
const ORPHAN_SEGMENTS = new Set(['的', '了', '之後', '所以', '因此', '可是', '但是', '因為', '後來', '然後', '而且', '如果', '這個', '那個', '就是', '還有', '或是']);
const BAD_START_CHARS = new Set(['的', '了', '嗎', '呢', '吧', '啊', '喔', '哦', '嗯', '呃', '欸', '性', '化', '者', '們']);
const BAD_END_WORDS = ['所以', '因此', '可是', '但是', '因為', '而且', '如果', '然後', '後來', '這個', '那個', '一個', '是', '在', '有', '把', '被', '給', '跟', '和', '與', '或', '而', '就', '也', '都', '還', '更', '很', '最', '不', '沒', '未', '對', '由', '剛剛', '到', '從', '向', '為', '讓', '將', '跟', '著', '過'];

const COMMON_WORDS = '重要 直接 完成 課程 影片 上傳 平台 方法 同學 常常 忘記 練習 討論 問題 內容 單元 生命 律動 文字 今天 大家 我們 你們 他們 這個 那個 已經 可以 應該 需要 開始 結束 介紹 說明 觀察 記錄 學習 學生 老師 學校 政府 公司 價值 財寶 歸屬 西班牙 奧德賽 船艦 船東 認為 宣稱 找到 屬於 課堂 教學 研究 資料 結果 原因 影響 關係 過程 方式 目標 活動 作業 考試 成績 時間 地方 東西 事情 情況 環境 文化 歷史 社會 經濟 科技 教育 科學 藝術 音樂 電影 故事 人物 世界 國家 城市 生活 工作 家庭 朋友 孩子 父母 回答 提問 思考 理解 記憶 注意 選擇 決定 改變 增加 減少 提高 降低 發展 進步 成功 失敗 機會 挑戰 困難 簡單 複雜 清楚 明白 知道 覺得 希望 喜歡 想要 必須 能夠 將會 正在 之後 之前 現在 未來 過去 每年 每天 每週 第一 第二 第三 最後 接下來 首先 然後 所以 因此 可是 但是 因為 而且 如果 雖然 儘管 不過 只是 其實 另外 同時 於是 結果 這時 當時 後來 裡面 外面 上面 下面 前面 後面 應該屬於 可以找到 纏訟 纏送 五年 書法 文字生命 摩課師 專有名詞 字幕 翻譯 辨識 自然斷句 水下文化資產 水下文化資產保存法 水下考古 水下博物館 臺灣四周海域 澎湖海域 馬公港 博卡喇號 廣丙艦 將軍一號 中央研究院 中山大學 深層海水 溫差發電 微量元素 東部海域 沉船 文物 海床 人工智慧 生成式AI 大型語言模型 機器學習 深度學習 神經網路 自然語言 電腦視覺 情緒辨識 提示詞 提示策略 多模態 檢索增強生成 知識庫 向量資料庫 資料分析 多媒體 影像生成 有系統性 水下文化調查 水下科技 海科院 臧振華'.split(' ');
const REPORTING_VERBS = ['宣稱', '認為', '表示', '指出', '說明', '提到', '強調', '發現', '說'];
const ACTION_VERBS = ['找到', '屬於', '歸屬', '完成', '開始', '結束', '介紹', '討論', '觀察', '記錄', '學習', '使用', '進行', '處理', '選擇', '決定', '改變', '增加', '減少', '提高', '發展', '知道', '覺得', '希望', '喜歡', '想要', '需要', '應該', '可以', '能夠', '必須'];
const SUBJECT_START = /^(他們|我們|你們|大家|這個|這是|那是|這裡|那裡|老師|同學|學生|他|她|它)/;
const INSTITUTION_START = /^[^，。、；：]{2,7}(公司|政府|學校|大學|研究所|博物館|銀行|醫院|平台)/;

function wordBoundaries(text) {
  const bounds = new Set([0, text.length]);
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
      for (const part of seg.segment(text)) {
        bounds.add(part.index);
        bounds.add(part.index + part.segment.length);
      }
    }
  } catch { /* 分詞不可用時只用詞組評分 */ }
  return bounds;
}
function protectedSpans(text, glossary = []) {
  const spans = [];
  const terms = (glossary || []).map((g) => (typeof g === 'string' ? g : g?.term) || '')
    .map((t) => String(t).split(/[=→]/)[0].trim()).filter((t) => t.length >= 2);
  for (const term of [...terms, ...(referenceModel?.glossary || []).map((g) => g.term), ...COMMON_WORDS]) {
    let at = text.indexOf(term);
    while (at >= 0) { spans.push([at, at + term.length]); at = text.indexOf(term, at + term.length); }
  }
  const patterns = [
    /《[^》]{1,30}》/g,
    /\d+(?:[.,]\d+)?\s*(?:%|％|億|萬|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒|公斤|公尺|公里)?/g,
    /[A-Za-z][A-Za-z0-9]*(?:[-'][A-Za-z0-9]+)*/g,
    /[一二三四五六七八九十百千萬億]+(?:年|月|日|天|週|分鐘|小時|次|人|個|學分|分|秒|元|億|萬)/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text)) !== null) if (m[0]) spans.push([m.index, m.index + m[0].length]);
  }
  return spans;
}

function segmentTextCost(text, start, end, spans, boundaries) {
  const raw = text.slice(start, end);
  const seg = cleanCueText(raw);
  const len = [...seg].length;
  if (!len || len > MAX_CHINESE_LINE_CHARS) return Infinity;
  const isLast = end >= text.length;
  const rest = text.slice(end);
  // 目標約10字：太短碎、塞滿15字都貴，但語意斷點可以抵銷
  let cost = 8 + Math.pow(len - 10, 2) * 2.6;
  if (len >= 8 && len <= 14) cost -= 7;
  if (len < 6) cost += (6 - len) * 24;
  if (len <= 3) cost += 130;
  if (len === 15) cost += 55;
  if (['接下來', '首先', '最後', '然後呢', '所以呢', '因此呢', '不過後來', '這一節', '做一個介紹', '那主要是由', '進行這個調查'].includes(seg)) cost -= 230;
  if (!isLast && referenceModel) cost -= Math.max(-6, Math.min(6, referenceBoundaryScore(text, end, len))) * 7;
  if (ORPHAN_SEGMENTS.has(seg)) cost += 320;
  if (start > 0 && BAD_START_CHARS.has(seg[0])) cost += 200;
  if (start > 0 && /^是/.test(seg)) cost += 80;
  if (!isLast && BAD_START_CHARS.has(rest[0])) cost += 200;
  if (!isLast && /^(公司|政府|大學|學校|研究所|博物館|銀行|醫院)/.test(rest)) cost += 140;
  // 語意斷點加分：轉折詞前、主詞前、機構主詞前
  if (start > 0 && BREAK_BEFORE_WORDS.some((w) => seg.startsWith(w))) cost -= 30;
  if (start > 0 && SUBJECT_START.test(seg) && len >= 6) cost -= 14;
  if (start > 0 && /^(這個|這些|那個|這是|跟|我們這一節|這一節)/.test(seg)) cost -= 18;
  if (/^接下來我就/.test(seg)) cost += 160;
  if (!isLast && seg.endsWith('水下')) cost += 120;
  if (start > 0 && /^開始(我們|我|大家)/.test(seg)) cost += 170;
  if (start > 0 && /^(自\d|就對|就從)/.test(seg)) cost += 95;
  if (!isLast && /(因為剛剛|因為剛)$/.test(seg)) cost += 130;
  if (!isLast && /(因為|所以|但是|可是)/.test(seg.slice(2))) cost += 95;
  if (!isLast && /(年開始|開始著手)$/.test(seg)) cost -= 24;
  if (start > 0 && INSTITUTION_START.test(seg)) cost -= 20;
  // 轉述動詞後接完整子句可斷：奧德賽公司宣稱／這是他們找到的
  if (!isLast && REPORTING_VERBS.some((v) => seg.endsWith(v)) && (SUBJECT_START.test(rest) || BREAK_BEFORE_WORDS.some((w) => rest.startsWith(w)))) cost -= 26;
  // 的字片語收尾後接轉折或主詞可斷：這是他們找到的／所以
  if (!isLast && seg.endsWith('的') && (BREAK_BEFORE_WORDS.some((w) => rest.startsWith(w)) || SUBJECT_START.test(rest))) cost -= 18;
  if (!isLast && /(價值|財寶|政府|公司|船艦|船東|學校|課程|內容|方法|問題|結果|時間|地方|東西|西班牙|海域|成果|介紹|調查|團隊|結合|資產|博物館|海水|發電|模型|影像|影片|資料|事情|工作|任務|單元|主題|一起|提到)$/.test(seg)) cost -= 16;
  if (/[，、；：]$/.test(raw)) cost -= 34;
  if (/[？！]$/.test(raw)) cost -= 40;
  if (!isLast && /[，。、；：？！]/.test(rest[0] || '')) cost += 90;
  // 強烈避免切開：修飾語、助動詞、動詞加受詞、的字片語
  if (!isLast && BAD_END_WORDS.some((w) => seg.endsWith(w))) cost += 120;
  if (!isLast && /(已經|正在|將會|能夠|必須)$/.test(seg)) cost += 85;
  if (!isLast && /(應該|可以)$/.test(seg) && !/^(所以|因此|可是|但是)/.test(seg)) cost += 55;
  if (!isLast && ACTION_VERBS.some((v) => seg.endsWith(v)) && !REPORTING_VERBS.some((v) => seg.endsWith(v)) && !/(應該|可以|介紹|調查)$/.test(seg)) cost += 70;
  if (!isLast && seg.endsWith('的') && /^(這個|那個|一個|這些|那些)/.test(rest)) cost += 95;
  else if (!isLast && seg.endsWith('的') && !(BREAK_BEFORE_WORDS.some((w) => rest.startsWith(w)) || SUBJECT_START.test(rest))) cost += 72;
  if (!isLast && /(之後|後來|再來|接下來)$/.test(seg) && start > 0) cost += 58;
  if (!isLast && /^\d/.test(rest)) cost += 65;
  if (!isLast && /(億|萬|元|分鐘|小時|學分)$/.test(seg)) cost -= 16;
  if (!isLast && /^(有|是)/.test(rest) && start > 0) cost += 46;
  if (!isLast && /(不能|不要|沒有|不是|不會|不可|都要|也要|還要)$/.test(seg)) cost += 78;
  if (!isLast && /(這個|那個|一個|這些|那些|每|各|某)$/.test(seg)) cost += 110;
  // Intl.Segmenter詞界：不在詞界斷開要付代價
  if (!isLast && boundaries && !boundaries.has(end)) cost += 58;
  for (const [a, b] of spans) {
    if (end > a && end < b) { cost += 240; break; }
  }
  if (isLast && len < 5 && text.length > MAX_CHINESE_LINE_CHARS) cost += (5 - len) * 26;
  return cost;
}

// 把一整段中文切成每段最多15字的自然片段（不改字、不刪字，只去段首尾標點）
function naturalSplitParts(text, glossary = []) {
  const source = cleanCueText(String(text || '').replace(/\n+/g, ''));
  if (!source) return [];
  if ([...source].length <= MAX_CHINESE_LINE_CHARS && !ORPHAN_SEGMENTS.has(source)) {
    return [{ text: source, start: 0, end: source.length }];
  }
  const chars = [...source];
  const spans = protectedSpans(source, glossary);
  const boundaries = wordBoundaries(source);
  const n = chars.length;
  const dp = new Array(n + 1).fill(Infinity);
  const next = new Array(n + 1).fill(-1);
  dp[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j <= Math.min(n, i + MAX_CHINESE_LINE_CHARS + 2); j++) {
      if (dp[j] === Infinity && j < n) continue;
      const segLen = [...cleanCueText(chars.slice(i, j).join(''))].length;
      if (segLen > MAX_CHINESE_LINE_CHARS) continue;
      const cost = segmentTextCost(source, i, j, spans, boundaries) + (j < n ? dp[j] : 0);
      if (cost < dp[i]) { dp[i] = cost; next[i] = j; }
    }
  }
  const parts = [];
  let i = 0;
  while (i < n && next[i] > i) {
    const part = cleanCueText(chars.slice(i, next[i]).join(''));
    if (part) parts.push({ text: part, start: i, end: next[i] });
    i = next[i];
  }
  if (i < n) {
    const rest = cleanCueText(chars.slice(i).join(''));
    if (rest) parts.push({ text: rest, start: i, end: n });
  }
  // 保底：任何一段仍超過15字就硬切，確保硬上限
  return parts.flatMap((part) => {
    const c = [...part.text];
    if (c.length <= MAX_CHINESE_LINE_CHARS) return [part];
    const out = [];
    for (let k = 0; k < c.length; k += MAX_CHINESE_LINE_CHARS) {
      out.push({ text: c.slice(k, k + MAX_CHINESE_LINE_CHARS).join(''), start: part.start + k, end: Math.min(part.end, part.start + k + MAX_CHINESE_LINE_CHARS) });
    }
    return out;
  });
}

export function naturalSplitText(text, glossary = []) {
  return naturalSplitParts(text, glossary).map((part) => part.text);
}

// 匯出時中文逐行不超過15字
export function wrapChineseText(text, glossary = []) {
  const cleaned = cleanCueText(String(text || '').replace(/\n+/g, ''));
  if (!/[\u3400-\u9fff]/.test(cleaned)) return cleaned;
  return naturalSplitText(cleaned, glossary).join('\n');
}

function cueNeedsResegment(cue) {
  const text = cleanCueText(cue.text);
  const len = [...text].length;
  return len > MAX_CHINESE_LINE_CHARS
    || ORPHAN_SEGMENTS.has(text)
    || BAD_START_CHARS.has(text[0])
    || BAD_END_WORDS.some((w) => text.endsWith(w) && len <= 6);
}

function allocateDurations(lengths, totalDuration) {
  const n = lengths.length;
  if (!n) return [];
  const total = Math.max(0.1, totalDuration);
  if (total < n) return lengths.map(() => total / n);
  const durations = new Array(n).fill(null);
  let remaining = total;
  let active = lengths.map((len, i) => ({ len, i }));
  while (active.length) {
    const sumLen = active.reduce((a, x) => a + x.len, 0) || 1;
    const tooShort = active.filter((x) => remaining * x.len / sumLen < 1);
    if (!tooShort.length) {
      for (const x of active) durations[x.i] = remaining * x.len / sumLen;
      break;
    }
    for (const x of tooShort) { durations[x.i] = 1; remaining -= 1; }
    active = active.filter((x) => durations[x.i] == null);
  }
  return durations;
}


export const GAP_THRESHOLD_SECONDS = 1.5;
export function detectCueGaps(cues, threshold = GAP_THRESHOLD_SECONDS) {
  const sorted = [...(cues || [])].sort((a, b) => a.start - b.start);
  const gaps = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const seconds = sorted[i + 1].start - sorted[i].end;
    if (seconds > 0.05) {
      gaps.push({
        afterCueId: sorted[i].id,
        beforeCueId: sorted[i + 1].id,
        start: sorted[i].end,
        end: sorted[i + 1].start,
        seconds: Math.round(seconds * 1000) / 1000,
        large: seconds > threshold,
      });
    }
  }
  return gaps;
}

// 相鄰碎句先接成完整語意，再自然重切；時間依字數比例分配，總起訖不變
export function naturalSegmentCues(cues, glossary = [], options = {}) {
  const sorted = (cues || [])
    .map((cue) => ({ ...cue, text: cleanCueText(String(cue.text || '').replace(/\n+/g, '')) }))
    .filter((cue) => cue.text)
    .sort((a, b) => a.start - b.start);
  if (!sorted.length) return [];
  const blocks = [];
  for (const cue of sorted) {
    const block = blocks[blocks.length - 1];
    const prev = block?.[block.length - 1];
    const gap = prev ? cue.start - prev.end : 0;
    const sentenceEnd = prev && /[？！]$/.test(prev.text);
    const fragment = ORPHAN_SEGMENTS.has(cue.text) || [...cue.text].length < 5 || BAD_START_CHARS.has(cue.text[0]);
    if (!block || ((gap > GAP_THRESHOLD_SECONDS || sentenceEnd) && !fragment)) blocks.push([cue]);
    else block.push(cue);
  }
  const out = [];
  for (const block of blocks) {
    // 中英泰已對齊的句不合併不重切，維持同句數同時間，長句匯出時逐行斷
    if (!options.force && (options.preserveAligned || block.some((c) => c.translations && Object.values(c.translations).some(Boolean)))) {
      out.push(...block); continue;
    }
    const needs = options.force || block.some(cueNeedsResegment)
      || block.some((cue) => [...cue.text].length < 5 && block.length > 1);
    if (!needs) { out.push(...block); continue; }
    let joined = '';
    for (const cue of block) {
      if (joined && /[A-Za-z]$/.test(joined) && /^[A-Za-z]/.test(cue.text)) joined += ' ';
      joined += cue.text;
    }
    const cjkCount = (joined.match(/[\u3400-\u9fff]/g) || []).length;
    if (cjkCount < joined.length * 0.3) { out.push(...block); continue; }
    const splitParts = naturalSplitParts(joined, glossary);
    const parts = splitParts.map((part) => part.text);
    if (!parts.length) continue;
    const blockStart = block[0].start;
    const blockEnd = Math.max(block[block.length - 1].end, blockStart + parts.length * 0.5);
    // 時間自動對齊：每個字元對回原字幕時間位置，比例分配且保留原空檔，不重疊
    const ranges = [];
    {
      let offset = 0;
      for (const cue of block) {
        if (offset > 0 && /[A-Za-z]$/.test(joined.slice(0, offset)) && /^[A-Za-z]/.test(cue.text)) offset += 1;
        ranges.push({ from: offset, to: offset + cue.text.length, start: cue.start, end: cue.end });
        offset += cue.text.length;
      }
    }
    const timeAt = (offset, isEnd) => {
      if (offset <= 0) return blockStart;
      if (offset >= joined.length) return blockEnd;
      for (const r of ranges) {
        if (offset > r.from && offset < r.to) {
          return r.start + (r.end - r.start) * ((offset - r.from) / Math.max(1, r.to - r.from));
        }
        if (offset === r.to) return isEnd ? r.end : (ranges[ranges.indexOf(r) + 1]?.start ?? r.end);
        if (offset === r.from) return isEnd ? (ranges[ranges.indexOf(r) - 1]?.end ?? r.start) : r.start;
      }
      return blockEnd;
    };
    const unusedOld = [...block];
    let cursor = blockStart;
    splitParts.forEach((splitPart, i) => {
      const part = splitPart.text;
      const start = i === 0 ? blockStart : Math.max(cursor, timeAt(splitPart.start, false));
      const end = i === parts.length - 1 ? blockEnd : Math.max(start + 0.1, timeAt(splitPart.end, true));
      const oldIndex = unusedOld.findIndex((cue) => cue.text === part);
      const old = oldIndex >= 0 ? unusedOld.splice(oldIndex, 1)[0] : null;
      const cue = {
        id: block[i]?.id || uid(),
        start,
        end: Math.max(end, start + 0.1),
        text: part,
      };
      if (old?.translations && Object.keys(old.translations).length) {
        cue.translations = { ...old.translations };
        cue.translationStatus = { ...(old.translationStatus || {}) };
        cue.translationChecks = { ...(old.translationChecks || {}) };
        cue.backTranslations = { ...(old.backTranslations || {}) };
      } else if (block.some((c) => c.translations && Object.values(c.translations).some(Boolean))) {
        // 中文已重切，舊譯文對不上新句，標待重翻，不冒充已翻譯
        cue.translations = {};
        cue.translationStatus = {};
        for (const lang of ['en', 'th']) {
          if (block.some((c) => c.translations?.[lang])) cue.translationStatus[lang] = 'stale';
        }
        cue.translationChecks = {};
        cue.backTranslations = {};
      }
      out.push(cue);
      cursor = cue.end;
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

// 顯示／編輯前強制自然斷句：只拆超過15字的長句，短句與譯文不動，時間依原句比例分配
export function segmentLongCues(cues, glossary = [], options = {}) {
  const out = [];
  for (const cue of cues || []) {
    const text = cleanCueText(String(cue.text || '').replace(/\n+/g, ''));
    const aligned = options.preserveAligned || (cue.translations && Object.values(cue.translations).some(Boolean));
    if (cue.keepLong || aligned || !text || [...text].length <= MAX_CHINESE_LINE_CHARS || !/[\u3400-\u9fff]/.test(text)) {
      out.push({ ...cue, text: text || cue.text }); continue;
    }
    out.push(...naturalSegmentCues([{ ...cue, text }], glossary, { force: true }));
  }
  return out.sort((a, b) => a.start - b.start);
}

// 游標處拆句（CapCut式Enter拆句）：時間依字數比例分，兩邊都至少留0.3秒，邊界不拆
export function splitCueAtOffset(cues, index, offset) {
  const list = (cues || []).map((cue) => ({ ...cue }));
  const cue = list[index];
  if (!cue) return null;
  const raw = String(cue.text || '');
  const at = Math.max(0, Math.min(raw.length, Math.round(offset ?? raw.length / 2)));
  const first = cleanCueText(raw.slice(0, at));
  const second = cleanCueText(raw.slice(at));
  if (!first || !second) return null;
  const dur = Math.max(0.6, cue.end - cue.start);
  const ratio = Math.max(0.15, Math.min(0.85, at / Math.max(1, raw.length)));
  const mid = Math.round((cue.start + Math.max(0.3, Math.min(dur - 0.3, dur * ratio))) * 1000) / 1000;
  const hadTranslations = cue.translations && Object.values(cue.translations).some(Boolean);
  const stale = {};
  if (hadTranslations) for (const lang of Object.keys(cue.translations)) if (cue.translations[lang]) stale[lang] = 'stale';
  list[index] = { ...cue, text: first, end: mid, keepLong: false,
    ...(hadTranslations ? { translationStatus: { ...(cue.translationStatus || {}), ...stale } } : {}) };
  const next = { id: uid(), start: mid, end: cue.start + dur, text: second,
    ...(hadTranslations ? { translations: {}, translationStatus: { ...stale }, translationChecks: {}, backTranslations: {} } : {}) };
  list.splice(index + 1, 0, next);
  return { cues: list, focusIndex: index + 1, cursor: 0, splitAt: mid };
}

// 句首Backspace合併上一句：直接接回原句不硬加逗號，keepLong讓它不被自動斷句立刻拆回去
export function mergeCueWithPrevious(cues, index) {
  const list = (cues || []).map((cue) => ({ ...cue }));
  if (index <= 0 || index >= list.length) return null;
  const prev = list[index - 1];
  const cue = list[index];
  const junction = String(prev.text || '').length;
  const joined = cleanCueText(String(prev.text || '') + String(cue.text || ''));
  const hadTranslations = [prev, cue].some((c) => c.translations && Object.values(c.translations).some(Boolean));
  const stale = {};
  if (hadTranslations) for (const c of [prev, cue]) for (const lang of Object.keys(c.translations || {})) if (c.translations[lang]) stale[lang] = 'stale';
  list[index - 1] = { ...prev, text: joined, end: Math.max(prev.end, cue.end), keepLong: true,
    ...(hadTranslations ? { translationStatus: { ...(prev.translationStatus || {}), ...stale } } : {}) };
  list.splice(index, 1);
  return { cues: list, focusIndex: index - 1, cursor: junction };
}

export function normalizeCues(rawChunks) {
  let cues = rawChunks
    .map((c) => ({
      id: uid(),
      start: Math.max(0, c.start ?? c.timestamp?.[0] ?? 0),
      end: Math.max(0, c.end ?? c.timestamp?.[1] ?? 0),
      text: cleanCueText(c.text),
    }))
    .filter((c) => c.text)
    .sort((a, b) => a.start - b.start);
  for (const c of cues) if (c.end <= c.start) c.end = c.start + 2;
  cues = dedupeCues(cues);
  cues = splitLongCues(cues, 28);
  // 修正重疊：下一句開始早於上一句結束時，縮短上一句
  for (let i = 0; i < cues.length - 1; i++) {
    if (cues[i].end > cues[i + 1].start) cues[i].end = Math.max(cues[i].start + 0.4, cues[i + 1].start);
  }
  return cues;
}

// ---------- 專有名詞標示 ----------
export function parseGlossary(text) {
  return parseGlossaryEntries(text).map((entry) => entry.term);
}

const TERM_PATTERNS = [
  { type: '書名', re: /《[^》]{1,30}》/g },
  { type: '年份', re: /(?:19|20)\d{2}\s*年/g },
  { type: '數字', re: /\d+(?:[.,]\d+)?\s*(?:%|％|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒)?/g },
  { type: '英文', re: /[A-Za-z][A-Za-z0-9]*(?:\s[A-Za-z][A-Za-z0-9]*){0,3}/g },
  { type: '數字', re: /[一二三四五六七八九十百千萬]+(?:年|月|日|天|週|分鐘|小時|次|人|個|學分|分|秒|元)/g },
];

// 回傳標示片段：[{text, mark: null|'glossary'|'near'|'term'|'filler', label}]
// 詞庫專有名詞、疑同音聽錯、數字年份英文、單獨贅詞都在同一句標出來，校對時一眼看到
export function highlightSegments(text, glossary = []) {
  const spans = [];
  for (const term of glossary) {
    let idx = text.indexOf(term);
    while (idx >= 0) {
      spans.push({ start: idx, end: idx + term.length, mark: 'glossary', label: '專有名詞' });
      idx = text.indexOf(term, idx + term.length);
    }
  }
  for (const hit of glossaryNearMisses(text, glossary)) {
    spans.push({ start: hit.index, end: hit.index + hit.found.length, mark: 'near', label: `疑聽錯，應為${hit.suggestion}` });
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!'嗯啊呃欸喔哦好'.includes(ch)) continue;
    if (ch === '啊' && !/(^|[，。、；：？！\s])$/.test(text.slice(0, i)) && !/^[，。、；：？！\s]|^$/.test(text.slice(i + 1))) continue;
    if (isStandaloneFillerAt(text, i, ch)) {
      spans.push({ start: i, end: i + 1, mark: 'filler', label: '贅詞' });
    }
  }
  for (const { type, re } of TERM_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].trim().length < 1) continue;
      spans.push({ start: m.index, end: m.index + m[0].length, mark: 'term', label: type });
    }
  }
  spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const merged = [];
  for (const s of spans) {
    if (merged.length && s.start < merged[merged.length - 1].end) continue;
    merged.push(s);
  }
  const segments = [];
  let pos = 0;
  for (const s of merged) {
    if (s.start > pos) segments.push({ text: text.slice(pos, s.start), mark: null });
    segments.push({ text: text.slice(s.start, s.end), mark: s.mark, label: s.label });
    pos = s.end;
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), mark: null });
  return segments;
}

function editDistance(a, b) {
  const m = a.length; const n = b.length;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[m][n];
}

// 詞庫近似比對：句中出現與詞庫詞長度相同、只差1到2個字的片段，可能是同音聽錯
export function glossaryNearMisses(text, glossary = []) {
  const hits = [];
  for (const term of glossary) {
    if (term.length < 2 || text.includes(term)) continue;
    const maxDist = term.length >= 4 ? 2 : 1;
    for (let i = 0; i + term.length <= text.length; i++) {
      const window = text.slice(i, i + term.length);
      if (!/^[\u4e00-\u9fff]+$/.test(window)) continue;
      const dist = editDistance(window, term);
      if (dist > 0 && dist <= maxDist) {
        hits.push({ found: window, suggestion: term, index: i, distance: dist });
        break;
      }
    }
  }
  return hits;
}

// ---------- 贅詞清理（排除法） ----------
// 單獨出現的「好」是轉場贅詞可以刪，組成詞的「好」有意思不能刪
// 好，我們開始／好接下來看 刪，好多／好像／好看／好不好／這樣好 保留
// 同一原則套到使用者自訂的單字刪除詞，嗯呃欸這類純語氣詞才到處刪，啊哈、嗯哼這類詞組也保留
export const FILLER_COMPOUND_EXCLUSIONS = {
  好: ['好多', '好像', '好好', '好不好', '好嗎', '好了', '好啦', '好呢', '好看', '好吃', '好喝', '好玩', '好聽', '好用', '好處', '好奇', '好久', '好快', '好慢', '好難', '好容易', '好簡單', '好重要', '好厲害', '好漂亮', '好棒', '好忙', '好累', '好熱', '好冷', '好貴', '好朋友', '好天氣', '好消息', '好機會', '好習慣', '好方法'],
  嗯: ['嗯哼'],
  啊: ['啊哈', '啊呀', '啊喲', '啊唷'],
  欸: ['欸嘿'],
  喔: ['喔唷', '喔喲'],
  哦: ['哦唷', '哦喲'],
  唉: ['唉聲'],
};
// 純語氣詞，夾在句中也是贅詞
const PURE_INTERJECTIONS = new Set(['嗯', '呃', '欸', '唔', 'ㄣ']);
// 語氣助詞，刪掉不影響意思，但詞組保留
const PARTICLE_FILLERS = new Set(['啊', '喔', '哦', 'ㄚ', '唉']);
// 「好」後面接這些轉場開頭，代表它是單獨的轉場詞，不是詞組的一部分
const STANDALONE_TRANSITIONS = [
  '接下來', '現在', '我們', '大家', '同學們', '你們', '今天', '繼續', '往下',
  '下一個', '第一個', '第二個', '第三個', '最後一個', '首先', '然後', '所以',
  '那麼', '那我們', '那就', '那接下來', '回到', '謝謝',
  '來看', '來看看', '來聽', '來想', '來複習', '來整理', '來回顧',
  '請看', '請大家', '請同學', '請注意', '請記得',
  '先看', '先來', '先聽', '先想', '先這樣', '再來', '再看',
  '開始上課', '開始講', '開始看', '注意', '記得',
];
const FILLER_CLUSTER_CHARS = new Set(['嗯', '啊', '呃', '欸', '喔', '哦', '唉', '好']);
const HAN_RE = /[\u4e00-\u9fff]/;

function startsCompoundExclusion(text, index, word) {
  return (FILLER_COMPOUND_EXCLUSIONS[word] || []).some((compound) => text.startsWith(compound, index));
}

// 判斷text[index]的單字是不是單獨出現的贅詞，組成詞或接在別的字後面成詞就不是
export function isStandaloneFillerAt(text, index, word) {
  const t = String(text || '');
  if (!word || t.slice(index, index + word.length) !== word) return false;
  if (word.length > 1) return true;
  if (PURE_INTERJECTIONS.has(word) || PARTICLE_FILLERS.has(word)) {
    return !startsCompoundExclusion(t, index, word);
  }
  if (!HAN_RE.test(word)) return true;
  // 前面接著中文字就是詞組的一部分，例如這樣好、不好、對不對的第二個對
  const prev = index > 0 ? t[index - 1] : '';
  if (prev && HAN_RE.test(prev) && !FILLER_CLUSTER_CHARS.has(prev)) return false;
  if (startsCompoundExclusion(t, index, word)) {
    // 好好，我們開始的「好好」是連續單獨出現，不算詞組，交給下面看後面接什麼判斷
    if (!(word === '好' && t[index + 1] === '好')) return false;
  }
  // 跳過連續同字與後面黏著的語氣詞，看整串後面接什麼，好啊，我們／好嗯接下來都算單獨
  let end = index + 1;
  let run = 1;
  while (t[end] === word) { end += 1; run += 1; }
  while (end < t.length && FILLER_CLUSTER_CHARS.has(t[end]) && t[end] !== word) end += 1;
  const next = end < t.length ? t[end] : '';
  // 後面是標點、空白、英文數字或句尾，整串是單獨出現
  if (!next || !HAN_RE.test(next)) return true;
  // 好好學習這類連續同字接內容是詞組，只刪有標點隔開的，好好，我們開始才刪
  if (run >= 2) return false;
  // 沒標點時只認轉場開頭，好接下來刪，好天氣、好多同學保留
  const rest = t.slice(end);
  return STANDALONE_TRANSITIONS.some((transition) => rest.startsWith(transition));
}

function removeStandaloneFillers(text, word, removed) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === word && isStandaloneFillerAt(text, i, word)) {
      removed.push({ word, count: 1 });
      continue;
    }
    out += text[i];
  }
  return out;
}

export const FILLER_CATEGORIES = {
  interjection: { label: '嗯啊好', words: ['嗯', '啊', '呃', '欸', '喔', '哦', '唔', 'ㄣ', 'ㄚ', '好'] },
  repeat: { label: '重複', words: [] },
  connector: { label: '口語', words: ['那個', '然後', '就是說', '就是', '其實就是'] },
};

export function cleanFillersFromText(text, categories = ['interjection']) {
  let t = text;
  const removed = [];
  if (categories.includes('interjection')) {
    // 排除法先處理「好」，單獨出現才刪，好多、好像、好好學習這類詞組保留
    t = removeStandaloneFillers(t, '好', removed);
    // 嗯、呃、欸幾乎都是語氣贅詞，直接刪，嗯哼、欸嘿這類詞組保留
    for (const w of ['嗯', '呃', '欸', '唔', 'ㄣ']) {
      const compoundNext = (FILLER_COMPOUND_EXCLUSIONS[w] || []).map((c) => c[1]).join('');
      const re = new RegExp(compoundNext ? `${w}+(?![${compoundNext}])` : `${w}+`, 'g');
      t = t.replace(re, (match) => { removed.push({ word: w, count: match.length }); return ''; });
    }
    // 啊、喔只刪獨立出現或標點前後，啊哈這類詞組保留，避免刪掉正常用字
    for (const w of ['啊', '喔', '哦', 'ㄚ']) {
      const compoundNext = (FILLER_COMPOUND_EXCLUSIONS[w] || []).map((c) => c[1]).join('');
      const guard = compoundNext ? `(?![${compoundNext}])` : '';
      const re = new RegExp(`${w}+${guard}(?=[，。、；：？！\\s]|$)`, 'g');
      t = t.replace(re, (match) => { removed.push({ word: w, count: match.length }); return ''; });
    }
    for (const w of FILLER_CATEGORIES.interjection.words) {
      if (w === '好') continue;
      const compoundNext = (FILLER_COMPOUND_EXCLUSIONS[w] || []).map((c) => c[1]).join('');
      const guard = compoundNext ? `(?![${compoundNext}])` : '';
      // 連續出現或夾在標點/句首句尾的語氣詞才刪，避免刪掉正常用字
      const patterns = [
        new RegExp(`${w}{2,}${guard}`, 'g'),
        new RegExp(`(^|[，。、；：？！\\s])${w}+${guard}(?=[，。、；：？！\\s]|$)`, 'g'),
        new RegExp(`(^)${w}+${guard}(?=[\\u4e00-\\u9fff])`, 'g'),
      ];
      for (const re of patterns) {
        t = t.replace(re, (match, p1) => {
          removed.push({ word: w, count: (match.match(new RegExp(w, 'g')) || []).length });
          return p1 && /[，。、；：？！\s]/.test(p1) ? p1 : '';
        });
      }
    }
  }
  if (categories.includes('connector')) {
    for (const w of FILLER_CATEGORIES.connector.words) {
      const re = new RegExp(`(^|[，。；：])\\s*${w}(?=[，。、；：\\s]|$)`, 'g');
      t = t.replace(re, (match, p1) => { removed.push({ word: w, count: 1 }); return p1 || ''; });
      const re2 = new RegExp(`^${w}(?=[\\u4e00-\\u9fff])`, 'g');
      t = t.replace(re2, () => { removed.push({ word: w, count: 1 }); return ''; });
    }
  }
  if (categories.includes('repeat')) {
    // 連續重複的2到4字詞只留一次
    t = t.replace(/([\u4e00-\u9fff]{2,4})\1+/g, (match, p1) => {
      removed.push({ word: p1, count: match.length / p1.length - 1 });
      return p1;
    });
  }
  t = cleanCueText(t.replace(/([，。、；：])\1+/g, '$1'));
  return { text: t, removed };
}

export function fillerPreview(cues, categories = ['interjection']) {
  const affected = [];
  const counts = {};
  let total = 0;
  for (const cue of cues) {
    const { text, removed } = cleanFillersFromText(cue.text, categories);
    if (removed.length && text !== cue.text) {
      affected.push({ cueId: cue.id, start: cue.start, before: cue.text, after: text, removed });
      for (const r of removed) { counts[r.word] = (counts[r.word] || 0) + r.count; total += r.count; }
    }
  }
  return { affected, counts, total };
}

// ---------- 後段集中確認清單（規則候選標記，不是確定判斷） ----------
const SELF_CORRECTION = ['不對', '我是說', '更正', '啊不', '講錯', '說錯', '重講', '再說一次', '應該是說'];
const SIMPLIFIED_CHARS = '这们为与时现国学习课讲说话语认识让过还进远运动开关闭问题该对错点线网络计规养宠记录预渐检数据资讯电书读写听见观觉发达选择变产业务员师长门阳阴难简单复杂历经济环境态统结构图显示内容页节总论证实验测试结果较优势趋势响视频图画质量确误异类别种属层级阶范围广处处置备档案储存读取输入输转换翻译词汇总库专业术语称谓义务责任权利规则规范';

export function detectIssues(cues, glossary = []) {
  const issues = [];
  const push = (category, cue, fields) => issues.push({
    id: uid('issue'), category, cueId: cue.id, start: cue.start, original: cue.text,
    term: '', suggestion: '', reason: '', status: 'pending', ...fields,
  });

  cues.forEach((cue, i) => {
    const text = cue.text;
    const dur = cue.end - cue.start;

    for (const hit of referenceCorrectionSuggestions(text)) {
      push('term', cue, {
        term: hit.found, suggestion: text.replace(hit.found, hit.suggestion),
        reason: '參考詞庫疑同音聽錯',
      });
    }
    // 疑似專有名詞錯誤：詞庫近似比對
    for (const hit of glossaryNearMisses(text, glossary)) {
      push('term', cue, {
        term: hit.found, suggestion: text.replace(hit.found, hit.suggestion),
        reason: `疑AI同音聽錯`,
      });
    }
    // 專有名詞、數字、年份、英文術語：標示確認，不代表有錯
    const segments = highlightSegments(text, glossary).filter((s) => s.mark);
    const checkTerms = segments.filter((s) => s.mark !== 'filler' && s.mark !== 'near' && (s.label !== '數字' || /\d{3,}/.test(s.text)));
    if (checkTerms.length) {
      push('term-check', cue, {
        term: checkTerms.map((s) => s.text).join('、'),
        reason: [...new Set(checkTerms.map((s) => s.label))].join('、'),
      });
    }

    // 疑似老師口誤：自己改口
    for (const marker of SELF_CORRECTION) {
      if (text.includes(marker)) {
        push('slip', cue, { term: marker, reason: '疑改口' });
        break;
      }
    }
    // 句子突然中斷：以連接詞或未完成語氣結尾，下一句又重新開始
    if (/(因為|所以|但是|然後|就是|那個|如果|而且|或是|還有)$/.test(text) && i < cues.length - 1) {
      push('slip', cue, { reason: '疑中斷' });
    }
    // 重複：同一句內詞彙重複，或與下一句開頭重複
    const repeatMatch = text.match(/([\u4e00-\u9fff]{2,4})\1/);
    if (repeatMatch) {
      push('filler', cue, { term: repeatMatch[0], reason: '重複' });
    }
    const next = cues[i + 1];
    if (next && text.length >= 6 && next.text.startsWith(text.slice(0, 6))) {
      push('slip', cue, { reason: '疑重講' });
    }

    // 贅詞與長停頓，單獨出現的好也算，好多、好像不算
    const fillerCount = (text.match(/[嗯啊呃欸喔]/g) || []).length
      + [...text].filter((ch, idx) => ch === '好' && isStandaloneFillerAt(text, idx, '好')).length;
    if (fillerCount >= 2) {
      push('filler', cue, { term: `嗯啊好${fillerCount}個`, reason: '贅詞多' });
    }
    if (next && next.start - cue.end > GAP_THRESHOLD_SECONDS) {
      const gapSeconds = next.start - cue.end;
      issues.push({
        id: uid('issue'), category: 'gap', cueId: cue.id, nextCueId: next.id,
        start: cue.end, original: cue.text, term: `空檔${gapSeconds.toFixed(1)}秒`,
        suggestion: '', status: 'pending',
        reason: `${formatClock(cue.end, true)}到${formatClock(next.start, true)}，空${gapSeconds.toFixed(1)}秒`,
        gapStart: cue.end, gapEnd: next.start, gapSeconds: Math.round(gapSeconds * 1000) / 1000,
      });
    }

    // 字幕品質
    if (!text.trim()) push('quality', cue, { reason: '空白' });
    if (text.length > MAX_CHINESE_LINE_CHARS) push('quality', cue, { reason: `${text.length}字，超過15字` });
    if (dur > 0 && dur < 0.8) push('quality', cue, { reason: `${dur.toFixed(1)}秒，太短` });
    if (dur > 8) push('quality', cue, { reason: `${dur.toFixed(1)}秒，太久` });
    if (dur > 0 && text.length / dur > 12) push('quality', cue, { reason: `每秒${(text.length / dur).toFixed(0)}字，太快` });
    if (next && cue.end > next.start) push('quality', cue, { reason: '時間重疊' });

    // 數字、標點、繁體不一致
    if (/。/.test(text)) push('format', cue, { suggestion: cleanCueText(text), reason: '句號' });
    const simplified = [...text].filter((ch) => SIMPLIFIED_CHARS.includes(ch));
    if (simplified.length) {
      push('format', cue, { term: [...new Set(simplified)].join(''), reason: '疑簡體' });
    }
    if (/\d/.test(text) && /[一二三四五六七八九十]+(?:年|月|天|次|人|個|分鐘|小時)/.test(text)) {
      push('format', cue, { reason: '數字寫法不一' });
    }
  });

  // 前後數字不一致候選：相鄰5句內同一單位出現不同數字
  const numRe = /(\d+|[一二三四五六七八九十百]+)\s*(天|週|分鐘|小時|年|次|學分|元)/g;
  const numHits = [];
  cues.forEach((cue, i) => {
    numRe.lastIndex = 0;
    let m;
    while ((m = numRe.exec(cue.text)) !== null) numHits.push({ i, cue, value: m[1], unit: m[2], raw: m[0] });
  });
  for (let a = 0; a < numHits.length; a++) {
    for (let b = a + 1; b < numHits.length && numHits[b].i - numHits[a].i <= 5; b++) {
      if (numHits[a].unit === numHits[b].unit && numHits[a].value !== numHits[b].value) {
        push('slip', numHits[b].cue, {
          term: numHits[b].raw,
          reason: `數字不一：${numHits[a].raw}／${numHits[b].raw}`,
        });
        break;
      }
    }
  }

  // 刪嗯啊候選集中列在後面，強力整句只標記逐項確認
  for (const item of trimPreview(cues, 'strong', glossary).items) {
    const cue = cues.find((c) => c.id === item.cueId);
    if (!cue) continue;
    push('trim', cue, {
      term: item.label, suggestion: item.wholeSentence ? '' : item.after,
      action: item.wholeSentence ? 'delete-cue' : (item.after ? 'replace' : 'delete-cue'),
      reason: item.reason,
    });
  }
  const order = { term: 0, slip: 1, 'term-check': 2, trim: 3, filler: 4, quality: 5, gap: 6, format: 7 };
  return issues.sort((x, y) => order[x.category] - order[y.category] || x.start - y.start);
}

export const ISSUE_CATEGORY_LABELS = {
  term: '專有名詞',
  slip: '疑似口誤',
  'term-check': '數字確認',
  trim: '重複句',
  filler: '嗯啊停頓',
  quality: '字幕品質',
  gap: '空檔',
  format: '格式',
  translation: '翻譯待確認',
};

export function issuesToTxt(issues, fileName = '') {
  const lines = [`確認清單${fileName ? `：${fileName}` : ''}`, ''];
  let current = '';
  for (const issue of issues) {
    const label = ISSUE_CATEGORY_LABELS[issue.category] || issue.category;
    if (label !== current) { lines.push(`【${label}】`); current = label; }
    lines.push(`${formatClock(issue.start)}｜${basicSimplifiedToTraditional(issue.original || '')}`);
    if (issue.term) lines.push(`　${basicSimplifiedToTraditional(issue.term)}`);
    if (issue.translated) lines.push(`　譯文：${issue.translated}`);
    if (issue.backTranslation) lines.push(`　回譯：${basicSimplifiedToTraditional(issue.backTranslation)}`);
    if (issue.suggestion) lines.push(`　→${basicSimplifiedToTraditional(issue.suggestion)}`);
    if (issue.reason) lines.push(`　${issue.reason}`);
    lines.push(`　${issue.statusLabel || '未確認'}`);
    lines.push('');
  }
  return lines.join('\n');
}

// 章節候選：長停頓或明顯段落開頭詞
export function chapterCandidates(cues) {
  const chapters = [];
  const markers = /^(首先|第一|第二|第三|接下來|再來|然後我們|最後|總結|第[一二三四五六七八九十\d]+[章節部分單元]|今天|這一節|這節課)/;
  cues.forEach((cue, i) => {
    const prev = cues[i - 1];
    const longGap = prev && cue.start - prev.end > 3;
    if (i === 0 || longGap || markers.test(cue.text)) {
      chapters.push({
        id: uid('chapter'), start: cue.start,
        title: cue.text.slice(0, 24),
        reason: i === 0 ? '開頭' : longGap ? `停頓${(cue.start - prev.end).toFixed(1)}秒` : '段落',
      });
    }
  });
  return chapters;
}

export function chaptersToTxt(chapters) {
  return chapters.map((c) => `${formatClock(c.start)} ${basicSimplifiedToTraditional(c.title || '')}`).join('\n') + '\n';
}

// 逐字時間戳模式：把逐字結果依停頓與長度組成字幕句，時間比段落模式準但辨識慢很多
export function wordsToCues(words, maxChars = MAX_CHINESE_LINE_CHARS, pauseSec = 0.7) {
  const cues = [];
  let current = null;
  for (const w of words) {
    const text = cleanCueText(w.text);
    if (!text) continue;
    if (!current) {
      current = { id: uid(), start: w.start, end: w.end, text };
      continue;
    }
    const gap = w.start - current.end;
    if (gap > pauseSec || current.text.length + text.length > maxChars) {
      cues.push(current);
      current = { id: uid(), start: w.start, end: w.end, text };
    } else {
      current.text += text;
      current.end = w.end;
    }
  }
  if (current) cues.push(current);
  return cues;
}

// ---------- 刪嗯啊（只刪字幕文字，不剪影片聲音） ----------
export const TRIM_LEVELS = {
  conservative: { label: '保守', desc: '' },
  concise: { label: '精簡', desc: '' },
  strong: { label: '強力', desc: '' },
};

const NEGATION_WORDS = ['沒有', '不要', '不能', '不是', '不會', '不可', '不該', '沒', '未', '無', '別', '勿', '不'];
const CONDITION_WORDS = ['如果', '假如', '假設', '只要', '除非', '一旦', '若是', '要是'];
const TAG_PHRASES = ['你知道嗎', '對不對', '是不是', '好不好', '懂不懂', '了解嗎'];
const OFF_TOPIC_MARKERS = ['題外話', '順便一提', '順便說', '開玩笑', '哈哈', '我跟你們說', '我昨天', '昨天我', '我女兒', '我兒子', '我太太', '我先生', '吃飯', '喝咖啡', '天氣真', '塞車', '停車位'];

function stripTagPhrases(text) {
  let t = text;
  for (const tag of TAG_PHRASES) t = t.split(tag).join('');
  return t;
}

// 受保護內容：詞庫專有名詞、數字、年份、否定詞、條件句關鍵詞，精簡不可刪掉
export function protectedTokens(text, glossary = []) {
  const tokens = [];
  for (const term of glossary) if (term && text.includes(term)) tokens.push(term);
  const numRe = /(?:19|20)\d{2}\s*年|\d+(?:[.,]\d+)?\s*(?:%|％|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒)?|[一二三四五六七八九十百千萬]+(?:年|月|日|天|週|分鐘|小時|次|人|個|學分|分|秒|元)/g;
  let m;
  while ((m = numRe.exec(text)) !== null) if (m[0].trim()) tokens.push(m[0].trim());
  const noTags = stripTagPhrases(text);
  for (const w of [...NEGATION_WORDS, ...CONDITION_WORDS]) {
    const count = noTags.split(w).length - 1;
    for (let i = 0; i < count; i++) tokens.push(w);
  }
  return tokens;
}

function protectedPreserved(before, after, glossary = []) {
  const need = protectedTokens(before, glossary);
  const pool = protectedTokens(after, glossary);
  for (const token of need) {
    const idx = pool.indexOf(token);
    if (idx < 0) return false;
    pool.splice(idx, 1);
  }
  return true;
}

function removeRestartPrefix(text, removed) {
  const segments = text.split('，');
  if (segments.length < 2) return text;
  const kept = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i].trim();
    const later = segments.slice(i + 1).join('，');
    const probe = seg.slice(0, Math.min(8, seg.length));
    // 講到一半重講：前半句是後面完整句子的開頭，刪前半句
    if (seg.length >= 4 && later.startsWith(probe) && later.length > seg.length) {
      removed.push({ word: seg, count: 1, category: 'restart' });
      continue;
    }
    kept.push(segments[i]);
  }
  return kept.join('，');
}

export function trimText(text, level = 'conservative', glossary = []) {
  const original = cleanCueText(text);
  const removed = [];
  // 第一階段：保守（嗯啊呃欸＋重複詞）
  let stage = cleanFillersFromText(original, ['interjection', 'repeat']);
  let current = stage.text;
  removed.push(...stage.removed.map((r) => ({ ...r, category: r.category || 'filler' })));
  if (!protectedPreserved(original, current, glossary)) { current = original; removed.length = 0; }
  if (level === 'conservative') return { text: current, removed };

  // 第二階段：精簡（句首口語、贅句標籤、重講前半句）
  const beforeStage2 = current;
  const stage2Removed = [];
  let t = current;
  t = removeRestartPrefix(t, stage2Removed);
  const connectorStage = cleanFillersFromText(t, ['connector']);
  t = connectorStage.text;
  stage2Removed.push(...connectorStage.removed.map((r) => ({ ...r, category: 'connector' })));
  for (const phrase of ['你知道嗎', '我跟你講', '我跟你們說', '就是說', '其實就是', '基本上', '反正']) {
    const re = new RegExp(`(^|[，。；：])\\s*${phrase}[，、]?`, 'g');
    t = t.replace(re, (match, p1) => { stage2Removed.push({ word: phrase, count: 1, category: 'connector' }); return p1 || ''; });
  }
  for (const tag of TAG_PHRASES) {
    const re = new RegExp(`[，、]?\\s*${tag}(?=[，。？！]|$)`, 'g');
    t = t.replace(re, () => { stage2Removed.push({ word: tag, count: 1, category: 'tag' }); return ''; });
    const reHead = new RegExp(`^${tag}[，、]`, 'g');
    t = t.replace(reHead, () => { stage2Removed.push({ word: tag, count: 1, category: 'tag' }); return ''; });
  }
  // 句首那個/然後後面直接接內容（既有connector只處理標點結尾，這裡補句首）
  for (const w of ['那個', '然後']) {
    const re = new RegExp(`^${w}(?=[\\u4e00-\\u9fff0-9])`);
    if (re.test(t)) { t = t.replace(re, ''); stage2Removed.push({ word: w, count: 1, category: 'connector' }); }
  }
  t = cleanCueText(t);
  if (protectedPreserved(original, t, glossary)) {
    current = t;
    removed.push(...stage2Removed);
  } else {
    current = beforeStage2;
  }
  return { text: current, removed };
}

const TRIM_CATEGORY_LABELS = {
  filler: '嗯啊', connector: '口語', tag: '口語', restart: '重講',
  'duplicate-sentence': '整句重複', paraphrase: '意思重複', 'off-topic': '疑離題',
};
export { TRIM_CATEGORY_LABELS };

// 刪除預覽：items逐項列出，autoApply=false的是強力整句候選，必須逐項確認
export function trimPreview(cues, level = 'conservative', glossary = []) {
  const items = [];
  let wordCount = 0;
  let charBefore = 0;
  let charAfter = 0;
  const restartCueIds = new Set();

  // 跨句重講前半句（精簡以上）：前一句是下一句的開頭
  if (level !== 'conservative') {
    for (let i = 0; i < cues.length - 1; i++) {
      const a = cleanCueText(cues[i].text);
      const b = cleanCueText(cues[i + 1].text);
      const probe = a.slice(0, Math.min(8, a.length));
      if (a.length >= 4 && b.length > a.length && b.startsWith(probe) && protectedPreserved(a, b, glossary)) {
        restartCueIds.add(cues[i].id);
        items.push({
          cueId: cues[i].id, start: cues[i].start, original: a, after: '',
          category: 'restart', label: TRIM_CATEGORY_LABELS.restart,
          reason: '重講',
          wholeSentence: false, autoApply: true, removedWords: [a],
        });
        wordCount += 1;
      }
    }
  }

  for (const cue of cues) {
    charBefore += cleanCueText(cue.text).length;
    if (restartCueIds.has(cue.id)) continue;
    const { text: after, removed } = trimText(cue.text, level, glossary);
    charAfter += after.length;
    if (removed.length && after !== cleanCueText(cue.text)) {
      const cats = [...new Set(removed.map((r) => r.category || 'filler'))];
      items.push({
        cueId: cue.id, start: cue.start, original: cleanCueText(cue.text), after,
        category: cats[0], label: cats.map((c) => TRIM_CATEGORY_LABELS[c] || c).join('、'),
        reason: `刪${removed.map((r) => r.word).join('、')}`,
        wholeSentence: false, autoApply: true, removedWords: removed.map((r) => r.word),
      });
      wordCount += removed.reduce((sum, r) => sum + (r.count || 1), 0);
    }
  }
  // 重講前半句刪掉的字數也算進減少
  for (const id of restartCueIds) {
    const cue = cues.find((c) => c.id === id);
    if (cue) charAfter += 0;
  }

  // 強力精簡：整句候選，只標記不自動刪
  if (level === 'strong') {
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const text = cleanCueText(cue.text);
      if (!text || restartCueIds.has(cue.id)) continue;
      let flagged = false;
      for (let j = Math.max(0, i - 2); j < i && !flagged; j++) {
        const prev = cleanCueText(cues[j].text);
        const sim = similarity(prev, text);
        if (sim >= 0.9 && protectedPreserved(text, prev, glossary)) {
          items.push({
            cueId: cue.id, start: cue.start, original: text, after: '',
            category: 'duplicate-sentence', label: TRIM_CATEGORY_LABELS['duplicate-sentence'],
            reason: `同${formatClock(cues[j].start)}`,
            wholeSentence: true, autoApply: false, removedWords: [text],
          });
          flagged = true;
        } else if (sim >= 0.62 && text.length >= 8 && protectedPreserved(text, prev, glossary)) {
          items.push({
            cueId: cue.id, start: cue.start, original: text, after: '',
            category: 'paraphrase', label: TRIM_CATEGORY_LABELS.paraphrase,
            reason: `同${formatClock(cues[j].start)}`,
            wholeSentence: true, autoApply: false, removedWords: [text],
          });
          flagged = true;
        }
      }
      if (!flagged) {
        const marker = OFF_TOPIC_MARKERS.find((mk) => text.includes(mk));
        const hasProtected = protectedTokens(text, glossary).length > 0;
        if (marker && !hasProtected) {
          items.push({
            cueId: cue.id, start: cue.start, original: text, after: '',
            category: 'off-topic', label: TRIM_CATEGORY_LABELS['off-topic'],
            reason: `疑離題：${marker}`,
            wholeSentence: true, autoApply: false, removedWords: [text],
          });
        }
      }
    }
  }

  items.sort((a, b) => a.start - b.start);
  const autoItems = items.filter((it) => it.autoApply);
  const wholeCandidates = items.filter((it) => it.wholeSentence);
  return {
    level, items, autoItems, wholeCandidates,
    wordCount,
    sentenceCount: new Set(autoItems.map((it) => it.cueId)).size,
    wholeSentenceCount: wholeCandidates.length,
    charBefore, charAfter, charSaved: Math.max(0, charBefore - charAfter),
  };
}

// 套用一鍵精簡：只套用autoApply項目，強力整句候選不動
export function applyTrim(cues, preview) {
  const byId = new Map(preview.autoItems.map((it) => [it.cueId, it]));
  return cues
    .map((cue) => {
      const item = byId.get(cue.id);
      return item ? { ...cue, text: item.after } : cue;
    })
    .filter((cue) => cue.text && cue.text.trim());
}


// ---------- 使用者自訂刪除與替換 ----------
// 順序固定為先替換、再刪除：替換結果若命中刪除詞，也會依使用者規則刪掉
// 預設含「好」，但排除法只刪單獨出現的好，好多、好像這類詞組不刪
export const DEFAULT_DELETE_WORDS = ['嗯', '啊', '呃', '欸', '好'];
export const DEFAULT_USER_RULES = { deleteWords: [...DEFAULT_DELETE_WORDS], replacements: [] };

export function parseDeleteWords(text) {
  return [...new Set(String(text || '').split(/\r?\n/).map((word) => word.trim()).filter(Boolean))];
}

export function parseReplaceRules(text) {
  const byFrom = new Map();
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(.+?)\s*(?:→|->|=>)\s*(.*)$/);
    if (!match) continue;
    const from = match[1].trim();
    const to = match[2].trim();
    if (from) byFrom.set(from, { from, to });
  }
  return [...byFrom.values()];
}

export function parseUserRules(deleteText = '', replaceText = '') {
  return {
    deleteWords: parseDeleteWords(deleteText),
    replacements: parseReplaceRules(replaceText),
  };
}

export function normalizeUserRules(rules = DEFAULT_USER_RULES) {
  if (!rules) return { deleteWords: [], replacements: [] };
  const deleteWords = Array.isArray(rules.deleteWords)
    ? [...new Set(rules.deleteWords.map((word) => String(word || '').trim()).filter(Boolean))]
    : parseDeleteWords(rules.deleteText || '');
  const rawReplacements = Array.isArray(rules.replacements)
    ? rules.replacements
    : parseReplaceRules(rules.replaceText || '');
  const byFrom = new Map();
  for (const rule of rawReplacements) {
    const from = String(rule?.from || '').trim();
    const to = String(rule?.to ?? '').trim();
    if (from) byFrom.set(from, { from, to });
  }
  return { deleteWords, replacements: [...byFrom.values()] };
}

function applyLiteralRules(text, rules, getFrom, getTo, canApply = null) {
  const ordered = [...rules]
    .filter((rule) => getFrom(rule))
    .sort((a, b) => getFrom(b).length - getFrom(a).length);
  if (!ordered.length || !text) return { text, hits: [] };
  let output = '';
  let index = 0;
  const hits = [];
  while (index < text.length) {
    const rule = ordered.find((candidate) => text.startsWith(getFrom(candidate), index)
      && (!canApply || canApply(text, index, candidate)));
    if (!rule) {
      output += text[index];
      index += 1;
      continue;
    }
    const from = getFrom(rule);
    output += getTo(rule);
    hits.push({ word: from, from, to: getTo(rule), count: 1 });
    index += from.length;
  }
  return { text: output, hits };
}

function splitProtectedSegments(text, glossary = []) {
  const terms = [...new Set((glossary || []).map((term) => String(term || '').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!terms.length || !text) return [{ text, protected: false, start: 0 }];
  const segments = [];
  let buffer = '';
  let bufferStart = 0;
  let index = 0;
  while (index < text.length) {
    const term = terms.find((candidate) => text.startsWith(candidate, index));
    if (!term) {
      if (!buffer) bufferStart = index;
      buffer += text[index];
      index += 1;
      continue;
    }
    if (buffer) segments.push({ text: buffer, protected: false, start: bufferStart });
    segments.push({ text: term, protected: true, start: index });
    buffer = '';
    index += term.length;
  }
  if (buffer) segments.push({ text: buffer, protected: false, start: bufferStart });
  return segments;
}

export function applyUserRulesToText(text, rules = DEFAULT_USER_RULES, glossary = []) {
  const normalized = normalizeUserRules(rules);
  const original = cleanCueText(text);
  // 先替換，同一位置取最長原詞，且替換結果不再連鎖套用其他替換規則
  const replaced = applyLiteralRules(
    original,
    normalized.replacements,
    (rule) => rule.from,
    (rule) => rule.to,
  );
  // 再刪除；詞庫專有名詞整段保護，刪除詞即使是專有名詞的一部分也不刪
  // 排除法，單字刪除詞只刪單獨出現的，好多、好像、對不對這類詞組保留，嗯啊這類語氣詞與多字詞照刪
  const deleteRules = normalized.deleteWords.map((word) => ({ from: word, to: '' }));
  const deleted = [];
  const afterDelete = splitProtectedSegments(replaced.text, glossary).map((segment) => {
    if (segment.protected) return segment.text;
    const result = applyLiteralRules(segment.text, deleteRules, (rule) => rule.from, () => '',
      // 用整句上下文判斷，貼著詞庫專有名詞的「好」也看得出是不是詞組
      (segmentText, index, rule) => isStandaloneFillerAt(replaced.text, (segment.start || 0) + index, rule.from));
    deleted.push(...result.hits);
    return result.text;
  }).join('');
  return {
    text: cleanCueText(afterDelete.replace(/([，。、；：])\1+/g, '$1')),
    replaced: replaced.hits,
    deleted,
    replacedCount: replaced.hits.length,
    deletedCount: deleted.length,
  };
}

export function userRulesPreview(cues, rules = DEFAULT_USER_RULES, glossary = []) {
  const normalized = normalizeUserRules(rules);
  const items = [];
  let deletedCount = 0;
  let replacedCount = 0;
  for (const cue of cues || []) {
    const original = cleanCueText(cue.text);
    const result = applyUserRulesToText(original, normalized, glossary);
    deletedCount += result.deletedCount;
    replacedCount += result.replacedCount;
    if (result.text !== original) {
      items.push({
        cueId: cue.id,
        start: cue.start,
        original,
        after: result.text,
        deleted: result.deleted,
        replaced: result.replaced,
        deletedCount: result.deletedCount,
        replacedCount: result.replacedCount,
        autoApply: true,
      });
    }
  }
  return {
    rules: normalized,
    items,
    autoItems: items,
    deletedCount,
    replacedCount,
    sentenceCount: items.length,
  };
}

export function applyUserRules(cues, previewOrRules = DEFAULT_USER_RULES, glossary = []) {
  const preview = Array.isArray(previewOrRules?.items)
    ? previewOrRules
    : userRulesPreview(cues, previewOrRules, glossary);
  const byId = new Map(preview.items.map((item) => [item.cueId, item]));
  return (cues || [])
    .map((cue) => {
      const item = byId.get(cue.id);
      return item ? { ...cue, text: item.after } : cue;
    })
    .filter((cue) => cue.text && cue.text.trim());
}

// ---------- 一鍵自動完成 ----------
export function autoProcessCues(rawCues, glossary = [], rules = DEFAULT_USER_RULES) {
  const normalized = normalizeCues(rawCues || []);
  const originalCues = JSON.parse(JSON.stringify(normalized));
  const plan = userRulesPreview(normalized, rules, glossary);
  const cues = naturalSegmentCues(applyUserRules(normalized, plan), glossary);
  const issues = detectIssues(cues, glossary);
  return {
    cues,
    originalCues,
    preTrimCues: originalCues,
    issues,
    removedCount: plan.deletedCount,
    deletedCount: plan.deletedCount,
    replacedCount: plan.replacedCount,
    affectedCount: plan.sentenceCount,
    rulePlan: plan,
  };
}

export function srtDownload(cues, fileName = '字幕') {
  const base = String(fileName || '字幕').replace(/\.[^.]+$/, '') || '字幕';
  return {
    filename: `${base}-字幕.srt`,
    text: '\ufeff' + cuesToSrt(cues || []),
  };
}


export function estimateEtaSeconds({ done = 0, total = 0, elapsedMs = 0 } = {}) {
  if (!total || done <= 0 || done >= total || elapsedMs < 800) return null;
  const perUnit = elapsedMs / 1000 / done;
  const eta = perUnit * (total - done);
  return Number.isFinite(eta) ? Math.max(1, Math.round(eta)) : null;
}
export function formatEta(etaSeconds) {
  if (etaSeconds == null) return '預計計算中';
  if (etaSeconds < 60) return `預計${etaSeconds}秒`;
  const minutes = Math.round(etaSeconds / 60);
  return `預計${minutes}分鐘`;
}

export function formatAutoProgress({ index = 0, total = 1, phase = '辨識中', percent = null, block = null, totalBlocks = null, etaSeconds = undefined, unit = '段' } = {}) {
  const parts = [];
  if (total > 1) parts.push(`${index + 1}/${total}支`);
  parts.push(phase);
  if (block != null && totalBlocks) parts.push(`${block}/${totalBlocks}${unit}`);
  if (percent != null) parts.push(`${Math.min(100, Math.max(0, Math.round(percent)))}%`);
  if (etaSeconds !== undefined && percent != null && percent < 100) parts.push(formatEta(etaSeconds));
  return parts.join(' ');
}

// 逐支排隊：單支失敗記錄後繼續下一支，暫停時回傳可繼續的位置
export async function runAutoQueue(items, processItem, options = {}) {
  const { startIndex = 0, shouldPause = () => false, onUpdate = () => {} } = options;
  const results = new Array(items.length).fill(null);
  let completed = 0;
  let failed = 0;
  for (let index = startIndex; index < items.length; index++) {
    if (shouldPause()) return { results, nextIndex: index, paused: true, completed, failed };
    onUpdate(index, 'running', null);
    try {
      const result = await processItem(items[index], index);
      if (result && result.status === 'paused') {
        results[index] = result;
        onUpdate(index, 'paused', result);
        return { results, nextIndex: index, paused: true, completed, failed };
      }
      if (result && result.status === 'failed') {
        results[index] = result;
        failed++;
        onUpdate(index, 'failed', result);
        continue;
      }
      results[index] = { ...(result || {}), status: 'complete' };
      completed++;
      onUpdate(index, 'complete', results[index]);
    } catch (err) {
      results[index] = { status: 'failed', error: String(err && err.message ? err.message : err) };
      failed++;
      onUpdate(index, 'failed', results[index]);
    }
  }
  return { results, nextIndex: items.length, paused: false, completed, failed };
}

// ---------- 中英／中泰雙語翻譯 ----------
export const TRANSLATION_LANGUAGES = {
  en: { label: '英文', pairLabel: '中英', chrome: 'en', nllb: 'eng_Latn' },
  th: { label: '泰文', pairLabel: '中泰', chrome: 'th', nllb: 'tha_Thai' },
};

export function normalizeTranslationTargets(targets = []) {
  const values = Array.isArray(targets) ? targets : String(targets || '').split(/[,\s]+/);
  return [...new Set(values.map((v) => String(v || '').trim().toLowerCase()).filter((v) => TRANSLATION_LANGUAGES[v]))];
}

// 詞庫可寫「書法e動」或「書法e動=Calligraphy e-Movement」，後者固定譯法
export function parseGlossaryEntries(text) {
  const byTerm = new Map();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // 相容舊版一行多詞，但有固定譯法時整行只放一組
    const mapped = line.match(/^(.+?)\s*(?:=|→|->|=>|\t)\s*(.+)$/);
    if (mapped) {
      const term = mapped[1].trim();
      const translation = mapped[2].trim();
      if (term.length >= 2 && translation) byTerm.set(term, { term, translation });
      continue;
    }
    for (const term of line.split(/[,，、;；]+/).map((s) => s.trim()).filter((s) => s.length >= 2)) {
      if (!byTerm.has(term)) byTerm.set(term, { term, translation: '' });
    }
  }
  return [...byTerm.values()];
}

function glossaryEntries(glossary = []) {
  if (typeof glossary === 'string') return parseGlossaryEntries(glossary);
  return (glossary || []).map((item) => {
    if (typeof item === 'string') {
      const parsed = parseGlossaryEntries(item);
      return parsed[0] || { term: item.trim(), translation: '' };
    }
    return { term: String(item?.term || '').trim(), translation: String(item?.translation || '').trim() };
  }).filter((item) => item.term.length >= 2);
}

const NUMBER_UNIT_RE = /(?:19|20)\d{2}\s*年|\d+(?:[.,]\d+)?\s*(?:%|％|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒|公斤|公克|公尺|公里|歲|頁|題|組|支|句)?/g;

export function extractProtectedTokens(text, glossary = []) {
  const source = String(text || '');
  const found = [];
  for (const entry of glossaryEntries(glossary)) {
    let from = 0;
    while (true) {
      const at = source.indexOf(entry.term, from);
      if (at < 0) break;
      found.push({ text: entry.term, replacement: entry.translation || entry.term, kind: 'term', start: at, end: at + entry.term.length });
      from = at + entry.term.length;
    }
  }
  for (const match of source.matchAll(NUMBER_UNIT_RE)) {
    const value = match[0].trim();
    if (!value || !/\d/.test(value)) continue;
    found.push({ text: match[0], replacement: value, kind: 'number', start: match.index, end: match.index + match[0].length });
  }
  // 英文專名與縮寫也保留，避免模型改寫
  for (const match of source.matchAll(/[A-Za-z][A-Za-z0-9]*(?:[-'][A-Za-z0-9]+)*/g)) {
    found.push({ text: match[0], replacement: match[0], kind: 'term', start: match.index, end: match.index + match[0].length });
  }
  found.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const chosen = [];
  for (const item of found) {
    if (chosen.some((c) => item.start < c.end && item.end > c.start)) continue;
    chosen.push(item);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

export function protectTranslationText(text, glossary = []) {
  const source = cleanCueText(text);
  const tokens = extractProtectedTokens(source, glossary);
  if (!tokens.length) return { text: source, tokens: [] };
  let output = '';
  let cursor = 0;
  const protectedTokens = tokens.map((token, i) => ({ ...token, placeholder: `X${i}X` }));
  for (const token of protectedTokens) {
    output += source.slice(cursor, token.start) + ` ${token.placeholder} `;
    cursor = token.end;
  }
  output += source.slice(cursor);
  return { text: output.replace(/\s+/g, ' ').trim(), tokens: protectedTokens };
}

export function restoreProtectedText(text, tokens = []) {
  let output = String(text || '');
  const missing = [];
  for (const token of tokens || []) {
    const index = token.placeholder.replace(/\D/g, '');
    const variants = [
      token.placeholder,
      token.placeholder.toLowerCase(),
      `X ${index} X`,
      `x ${index} x`,
      `[${index}]`,
      `(${index})`,
    ];
    let restored = false;
    for (const variant of [...new Set(variants)]) {
      if (variant && output.includes(variant)) {
        output = output.split(variant).join(token.replacement);
        restored = true;
        break;
      }
    }
    if (!restored && !output.includes(token.replacement)) missing.push(token);
  }
  return { text: output, missing };
}

export function cleanTranslationText(text, lang = 'en') {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[「『"']+|[」』"']+$/g, '').trim();
  t = t.replace(/[。．]+$/g, '').trim();
  if (lang === 'en') t = t.replace(/\s+([,.!?;:])/g, '$1').replace(/([.!?])\s*$/, '');
  if (lang === 'th') t = t.replace(/\s+([,.!?;:])/g, '$1');
  return t;
}

const NEGATION_SOURCE = ['不可以', '不能', '不要', '不會', '不是', '沒有', '不准', '禁止', '未完成', '尚未', '無需', '不用', '不', '沒', '未', '無'];
const CONDITION_SOURCE = ['如果', '假如', '只要', '除非', '若是', '若', '一旦', '才可以', '才會'];
const NEGATION_TARGET = {
  en: /\b(not|no|never|without|cannot|can't|cant|don't|dont|doesn't|doesnt|isn't|isnt|aren't|arent|won't|wont|must not|do not|does not|is not|are not|will not|prohibited|forbidden|unfinished|not yet)\b/i,
  th: /(ไม่|ไม่มี|ห้าม|อย่า|ไม่สามารถ|จะไม่|ไม่ใช่|ยังไม่|ไม่ต้อง|ไม่ควร|มิได้)/,
};
const CONDITION_TARGET = {
  en: /\b(if|unless|only if|when|once|provided that|as long as)\b/i,
  th: /(ถ้า|หาก|เมื่อ|ยกเว้น|เว้นแต่|เพียง|ตราบใด|ในกรณี)/,
};

function sourceHasAny(text, words) {
  return words.filter((word) => text.includes(word));
}

export function validateTranslation(source, translated, lang = 'en', glossary = []) {
  glossary = [...glossaryEntries(glossary), ...referenceGlossaryEntries(lang)]
    .filter((e, i, arr) => arr.findIndex((x) => x.term === e.term) === i);
  const src = cleanCueText(source);
  const out = cleanTranslationText(translated, lang);
  const issues = [];
  const add = (code, label, detail = '') => issues.push({ code, label, detail });
  if (!out) {
    add('blank', '譯文空白');
    return issues;
  }
  const cjk = (out.match(/[\u3400-\u9fff]/g) || []).length;
  const glossaryCjk = glossaryEntries(glossary)
    .filter((entry) => src.includes(entry.term))
    .reduce((sum, entry) => sum + ((entry.translation || entry.term).match(/[\u3400-\u9fff]/g) || []).length, 0);
  if (cjk > glossaryCjk && cjk / Math.max(1, out.replace(/\s/g, '').length) > 0.25) {
    add('copied-chinese', '疑似照抄中文');
  }
  if (lang === 'th' && !/[\u0e00-\u0e7f]/.test(out)) add('wrong-language', '疑似不是泰文');
  if (lang === 'en' && !/[A-Za-z]/.test(out)) add('wrong-language', '疑似不是英文');

  for (const token of extractProtectedTokens(src, glossary)) {
    if (!out.includes(token.replacement)) {
      add(token.kind === 'number' ? 'missing-number' : 'missing-term',
        token.kind === 'number' ? '數字年份單位不一致' : '專有名詞不一致', token.replacement);
    }
  }
  const negations = sourceHasAny(src, NEGATION_SOURCE);
  // 避免「不錯、不少」等非否定語意誤報；只抓較明確的否定組合，單獨「不」仍列待確認
  if (negations.length && !(NEGATION_TARGET[lang]?.test(out))) {
    add('missing-negation', '疑似漏否定詞', negations[0]);
  }
  const conditions = sourceHasAny(src, CONDITION_SOURCE);
  if (conditions.length && !(CONDITION_TARGET[lang]?.test(out))) {
    add('missing-condition', '疑似漏條件句', conditions[0]);
  }
  const srcLen = src.replace(/[\s，。、；：？！,.!?;:]/g, '').length;
  const outLen = out.replace(/\s/g, '').length;
  if (srcLen >= 8) {
    const ratio = outLen / srcLen;
    const min = lang === 'th' ? 0.45 : 0.55;
    const max = lang === 'th' ? 4.2 : 5.5;
    if (ratio < min || ratio > max) add('length', '譯文長度異常', `${outLen}/${srcLen}`);
  }
  // 同一問題只留一次，數字與專名逐項保留
  const seen = new Set();
  return issues.filter((issue) => {
    const key = `${issue.code}|${issue.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function validateBackTranslation(source, backTranslated, glossary = []) {
  const src = cleanCueText(source);
  const back = cleanCueText(backTranslated);
  const issues = [];
  if (!back) return [{ code: 'back-blank', label: '回譯空白', detail: '' }];
  for (const token of extractProtectedTokens(src, glossary)) {
    const expected = token.kind === 'term' ? token.text : token.replacement;
    if (!back.includes(expected)) {
      issues.push({
        code: token.kind === 'number' ? 'back-number' : 'back-term',
        label: '回譯核對不一致', detail: expected,
      });
    }
  }
  if (sourceHasAny(src, NEGATION_SOURCE).length && !sourceHasAny(back, NEGATION_SOURCE).length) {
    issues.push({ code: 'back-negation', label: '回譯疑似漏否定', detail: '' });
  }
  if (sourceHasAny(src, CONDITION_SOURCE).length && !sourceHasAny(back, CONDITION_SOURCE).length) {
    issues.push({ code: 'back-condition', label: '回譯疑似漏條件', detail: '' });
  }
  return issues;
}

function needsBackCheck(source, glossary, checks) {
  // 加速：專有名詞、數字、否定、條件已由validateTranslation逐句檢查，
  // 只有檢查出問題的句子才回譯，不全查
  return checks.length > 0;
}

// translator(text, lang, cue)；backTranslator(text, lang, cue) 可選
// 失敗保留中文與未翻譯狀態，不中斷整批；檢查不過標待確認
export async function translateCues(cues, targets, translator, options = {}) {
  const langs = normalizeTranslationTargets(targets);
  const glossary = options.glossary || [];
  const force = Boolean(options.force);
  const onlyCueId = options.onlyCueId || null;
  const onProgress = options.onProgress || (() => {});
  const shouldPause = options.shouldPause || (() => false);
  const output = (cues || []).map((cue) => ({
    ...cue,
    translations: { ...(cue.translations || {}) },
    translationStatus: { ...(cue.translationStatus || {}) },
    translationChecks: { ...(cue.translationChecks || {}) },
    backTranslations: { ...(cue.backTranslations || {}) },
  }));
  const jobs = [];
  output.forEach((cue, cueIndex) => {
    if (onlyCueId && cue.id !== onlyCueId) return;
    for (const lang of langs) {
      const existing = cleanTranslationText(cue.translations[lang], lang);
      const status = cue.translationStatus[lang];
      if (!force && existing && status && status !== 'failed' && status !== 'stale') continue;
      jobs.push({ cue, cueIndex, lang });
    }
  });
  // 翻譯記憶精確命中直接用參考譯文，不打雲端
  let tmHits = 0;
  for (let i = jobs.length - 1; i >= 0; i--) {
    const hit = referenceTranslationMemoryLookup(jobs[i].cue.text, jobs[i].lang);
    if (hit) {
      jobs[i].cue.translations[jobs[i].lang] = cleanTranslationText(hit, jobs[i].lang);
      jobs[i].cue.translationChecks[jobs[i].lang] = validateTranslation(jobs[i].cue.text, hit, jobs[i].lang, glossary);
      jobs[i].cue.translationStatus[jobs[i].lang] = jobs[i].cue.translationChecks[jobs[i].lang].length ? 'check' : 'ok';
      jobs.splice(i, 1); tmHits++;
    }
  }
  let done = 0;
  let translated = tmHits;
  let failed = 0;
  let checkCount = 0;
  // 批次預翻：同語言每批8句一起送，失敗的批次退回逐句，不中斷整批
  const batchResults = new Map();
  if (options.batchTranslator && jobs.length > 1) {
    const byLang = new Map();
    for (const job of jobs) {
      if (!byLang.has(job.lang)) byLang.set(job.lang, []);
      byLang.get(job.lang).push(job);
    }
    for (const [lang, langJobs] of byLang) {
      for (let i = 0; i < langJobs.length; i += 8) {
        if (shouldPause()) break;
        const chunk = langJobs.slice(i, i + 8);
        try {
          const texts = chunk.map((job) => protectTranslationText(job.cue.text, [...glossaryEntries(glossary), ...referenceGlossaryEntries(lang)]).text);
          const results = await options.batchTranslator(texts, lang);
          if (Array.isArray(results) && results.length === chunk.length) {
            chunk.forEach((job, k) => batchResults.set(job, results[k]));
          }
        } catch { /* 批次失敗就逐句翻 */ }
      }
    }
  }
  for (const job of jobs) {
    if (shouldPause()) {
      return { cues: output, paused: true, total: jobs.length, done, translated, failed, checkCount };
    }
    const { cue, lang } = job;
    onProgress({ done, total: jobs.length, percent: jobs.length ? done / jobs.length * 100 : 100, lang, cue });
    try {
      const protectedText = protectTranslationText(cue.text, [...glossaryEntries(glossary), ...referenceGlossaryEntries(lang)]);
      const raw = batchResults.has(job) ? batchResults.get(job) : await translator(protectedText.text, lang, cue);
      const restored = restoreProtectedText(raw, protectedText.tokens);
      const text = cleanTranslationText(restored.text, lang);
      if (!text) throw new Error('譯文空白');
      cue.translations[lang] = text;
      let checks = validateTranslation(cue.text, text, lang, glossary);
      for (const token of restored.missing) {
        if (!checks.some((c) => c.detail === token.replacement)) {
          checks.push({ code: 'missing-protected', label: '專有名詞或數字遺失', detail: token.replacement });
        }
      }
      if (options.backTranslator && needsBackCheck(cue.text, glossary, checks)) {
        try {
          const backRaw = await options.backTranslator(text, lang, cue);
          const back = cleanCueText(backRaw);
          cue.backTranslations[lang] = back;
          checks = [...checks, ...validateBackTranslation(cue.text, back, glossary)];
        } catch {
          checks.push({ code: 'back-failed', label: '回譯核對失敗', detail: '' });
        }
      }
      cue.translationChecks[lang] = checks;
      cue.translationStatus[lang] = checks.length ? 'check' : 'ok';
      if (checks.length) checkCount++;
      translated++;
    } catch (err) {
      cue.translations[lang] = '';
      cue.translationStatus[lang] = 'failed';
      cue.translationChecks[lang] = [{ code: 'failed', label: '未翻譯', detail: String(err?.message || err || '') }];
      failed++;
      checkCount++;
    }
    done++;
    onProgress({ done, total: jobs.length, percent: jobs.length ? done / jobs.length * 100 : 100, lang, cue });
    if (options.onCue) options.onCue(cue, lang);
  }
  return { cues: output, paused: false, total: jobs.length, done, translated, failed, checkCount };
}


// ---------- 處理位置、術語萃取與翻譯反思 ----------
// 處理位置講清楚，雲端會送音訊片段就不宣稱完全不上傳，影片本身不被本站保存
export function processingLocationNotice(options = {}) {
  const cloudUrl = String(options.cloudUrl || '').trim();
  const mode = options.mode || (cloudUrl ? 'cloud' : 'local');
  if (mode === 'fallback-local') {
    return {
      mode,
      label: '目前用本機辨識',
      detail: '雲端免費辨識失敗或額度用完，已改在這台裝置的瀏覽器裡辨識，影片不會被本站保存',
    };
  }
  if (mode === 'cloud' && cloudUrl) {
    return {
      mode: 'cloud',
      label: '目前用雲端免費辨識',
      detail: '只把音訊片段送到免費雲端處理，影片不會被本站保存，雲端失敗或額度用完會自動改本機辨識',
    };
  }
  return {
    mode: 'local',
    label: '目前用本機辨識',
    detail: '在這台裝置的瀏覽器裡辨識，影片不會被本站保存',
  };
}

const TERM_STOP_CHARS = '的了是在和與及或就都也還把被讓從到對為以於之其這那個們麼嗎呢吧啊嗯喔哦欸';
const TERM_STOP_PHRASES = [
  '我們', '你們', '他們', '自己', '什麼', '怎麼', '這樣', '那樣', '因為', '所以', '如果', '但是',
  '然後', '接下來', '可以', '沒有', '不是', '就是', '一個', '這個', '那個', '時候', '現在',
  '今天', '大家', '老師', '同學', '課程', '影片', '字幕', '內容', '部分', '方式', '問題',
  '進行', '使用', '透過', '相關', '重要', '主要', '不同', '其他', '以及', '還有', '已經',
  '需要', '希望', '知道', '看到', '聽到', '覺得', '認為', '介紹', '說明', '學習', '教學',
];
const ENGLISH_STOP_WORDS = new Set([
  'the', 'this', 'that', 'these', 'those', 'there', 'here', 'what', 'when', 'where', 'which',
  'with', 'from', 'into', 'about', 'after', 'before', 'because', 'however', 'therefore',
  'please', 'thank', 'thanks', 'welcome', 'today', 'first', 'second', 'third', 'next',
]);

function termCandidateScore(item) {
  return item.count * 10 + Math.min(item.term.length, 12) + (item.kind === '英文術語' ? 4 : item.kind === '數字單位' ? 2 : 0);
}

// 從目前字幕萃取專有名詞候選，英文術語、數字單位、重複出現的中文詞組，已在詞庫的不再列
export function extractTermCandidates(cues, existingGlossary = [], options = {}) {
  const limit = Math.max(1, Math.min(80, Number(options.limit) || 40));
  const existing = new Set(glossaryEntries(existingGlossary).map((entry) => entry.term.toLowerCase()));
  const found = new Map();
  const add = (term, kind, cueIndex, cueText) => {
    const clean = basicSimplifiedToTraditional(String(term || '').replace(/\s+/g, ' ').trim());
    if (clean.length < 2 || existing.has(clean.toLowerCase())) return;
    const key = clean.toLowerCase();
    const item = found.get(key) || { term: clean, kind, count: 0, cueCount: 0, example: '', lastCue: -1 };
    item.count++;
    if (item.lastCue !== cueIndex) { item.cueCount++; item.lastCue = cueIndex; }
    if (!item.example) item.example = basicSimplifiedToTraditional(String(cueText || ''));
    if (kind === '英文術語') item.kind = kind;
    found.set(key, item);
  };
  const chineseCounts = new Map();
  (cues || []).forEach((cue, cueIndex) => {
    const text = basicSimplifiedToTraditional(cleanCueText(cue?.text || ''));
    if (!text) return;
    for (const match of text.matchAll(/[A-Za-z][A-Za-z0-9]*(?:[-'][A-Za-z0-9]+)*(?:\s+(?:[A-Z][A-Za-z0-9]*|[A-Z]{2,})(?:[-'][A-Za-z0-9]+)*){0,3}/g)) {
      const term = match[0].trim();
      const words = term.split(/\s+/);
      const lower = term.toLowerCase();
      const isAcronym = /^[A-Z]{2,}[0-9]*$/.test(term);
      const hasDigit = /\d/.test(term);
      const isCapitalized = words.every((word) => /^[A-Z]/.test(word));
      if (ENGLISH_STOP_WORDS.has(lower)) continue;
      if (!isAcronym && !hasDigit && !isCapitalized && !term.includes('-') && words.length === 1 && term.length < 5) continue;
      add(term, '英文術語', cueIndex, text);
    }
    for (const match of text.matchAll(/(?:19|20)\d{2}\s*年|\d+(?:[.,]\d+)?\s*(?:%|％|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒|公斤|公克|公尺|公里|歲|頁|題|組|支|句)/g)) {
      add(match[0].replace(/\s+/g, ''), '數字單位', cueIndex, text);
    }
    for (const segment of text.split(/[^\u3400-\u9fff]+/)) {
      if (segment.length < 2) continue;
      for (let len = 2; len <= Math.min(6, segment.length); len++) {
        for (let i = 0; i + len <= segment.length; i++) {
          const phrase = segment.slice(i, i + len);
          if ([...phrase].some((ch) => TERM_STOP_CHARS.includes(ch))) continue;
          if (TERM_STOP_PHRASES.some((stop) => phrase.includes(stop))) continue;
          const item = chineseCounts.get(phrase) || { term: phrase, count: 0, cues: new Set(), example: text };
          item.count++;
          item.cues.add(cueIndex);
          chineseCounts.set(phrase, item);
        }
      }
    }
  });
  const chinese = [...chineseCounts.values()]
    .filter((item) => item.cues.size >= 2 && (item.term.length >= 3 || item.cues.size >= 3))
    .sort((a, b) => b.term.length - a.term.length || b.cues.size - a.cues.size || b.count - a.count);
  const selectedChinese = [];
  for (const item of chinese) {
    if (existing.has(item.term.toLowerCase())) continue;
    // 長詞已選時，裡面的短詞不重複列，短詞明顯更常出現才保留
    const covered = selectedChinese.some((chosen) => chosen.term.includes(item.term)
      && item.cues.size <= chosen.cues.size + 1);
    if (covered) continue;
    selectedChinese.push(item);
    if (selectedChinese.length >= limit) break;
  }
  for (const item of selectedChinese) {
    const key = item.term.toLowerCase();
    if (!found.has(key)) {
      found.set(key, {
        term: item.term, kind: '中文詞組', count: item.count,
        cueCount: item.cues.size, example: item.example, lastCue: -1,
      });
    }
  }
  return [...found.values()]
    .map(({ lastCue, ...item }) => item)
    .sort((a, b) => termCandidateScore(b) - termCandidateScore(a) || b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, limit);
}

// 把勾選的術語併進詞庫文字，已有的不重複加
export function mergeGlossaryTerms(existingText, terms = []) {
  const existing = parseGlossaryEntries(existingText);
  const seen = new Set(existing.map((entry) => entry.term.toLowerCase()));
  const lines = String(existingText || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let added = 0;
  for (const raw of terms || []) {
    const term = basicSimplifiedToTraditional(String(raw?.term || raw || '').trim());
    if (term.length < 2 || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    lines.push(term);
    added++;
  }
  return { text: lines.join('\n'), added };
}

const ENGLISH_SHORTEN_RULES = [
  [/\bit is important to note that\b/gi, ''],
  [/\bplease note that\b/gi, ''],
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bin spite of the fact that\b/gi, 'although'],
  [/\ba large number of\b/gi, 'many'],
  [/\ba lot of\b/gi, 'many'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bin the process of\b/gi, 'while'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bis able to\b/gi, 'can'],
  [/\bmake use of\b/gi, 'use'],
  [/\bin addition to this\b/gi, 'also'],
  [/\bas a result of this\b/gi, 'so'],
  [/\bvery\s+(?=\w)/gi, ''],
  [/\breally\s+(?=\w)/gi, ''],
  [/\bjust\s+(?=\w)/gi, ''],
];
const THAI_SHORTEN_RULES = [
  [/ในเรื่องของ/g, 'เรื่อง'],
  [/ทำการ/g, ''],
  [/เป็นอย่างมาก/g, 'มาก'],
  [/อย่างมากมาย/g, 'มาก'],
  [/ในขณะเดียวกัน/g, 'ขณะเดียวกัน'],
  [/เนื่องจากว่า/g, 'เพราะ'],
  [/เพื่อที่จะ/g, 'เพื่อ'],
];

function reflectionPreserves(source, before, after, lang, glossary) {
  for (const token of extractProtectedTokens(source, glossary)) {
    if (before.includes(token.replacement) && !after.includes(token.replacement)) return false;
  }
  if (NEGATION_TARGET[lang]?.test(before) && !NEGATION_TARGET[lang].test(after)) return false;
  return true;
}

function shortenTranslation(source, translated, lang, glossary) {
  let text = cleanTranslationText(translated, lang);
  const rules = lang === 'th' ? THAI_SHORTEN_RULES : ENGLISH_SHORTEN_RULES;
  for (const [re, replacement] of rules) text = text.replace(re, replacement);
  text = text.replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1').replace(/\s+/g, ' ').trim();
  text = text.replace(/^[,;:\s]+/, '').replace(/\s+([,.!?;:])/g, '$1');
  if (text) text = text[0].toUpperCase() + text.slice(1);
  const srcLen = Math.max(1, cleanCueText(source).replace(/[\s，。、；：？！,.!?;:]/g, '').length);
  const maxLen = Math.floor(srcLen * (lang === 'th' ? 3.4 : 4));
  if (text.replace(/\s/g, '').length > maxLen && maxLen >= 24) {
    const clauses = text.split(lang === 'th' ? /\s+/ : /(?<=[,;:])\s+/).filter(Boolean);
    let kept = '';
    for (const clause of clauses) {
      const next = kept ? `${kept}${lang === 'th' ? ' ' : ' '}${clause}` : clause;
      if (next.replace(/\s/g, '').length > maxLen && kept) break;
      kept = next;
    }
    if (kept && kept.length < text.length) text = kept.replace(/[,;:\s]+$/, '');
  }
  text = cleanTranslationText(text, lang);
  if (!text || text === cleanTranslationText(translated, lang)) return '';
  return reflectionPreserves(source, translated, text, lang, glossary) ? text : '';
}

// 翻譯反思，過長、照抄、術語不一致給改寫建議，只建議不自動改掉使用者譯文
export function translationReflection(source, translated, lang = 'en', glossary = []) {
  const src = cleanCueText(source);
  const out = cleanTranslationText(translated, lang);
  if (!src || !out) return [];
  const entries = [...glossaryEntries(glossary), ...referenceGlossaryEntries(lang)]
    .filter((entry, i, arr) => arr.findIndex((x) => x.term === entry.term) === i);
  const reflections = [];
  const srcLen = Math.max(1, src.replace(/[\s，。、；：？！,.!?;:]/g, '').length);
  const outLen = out.replace(/\s/g, '').length;
  const longRatio = lang === 'th' ? 3.2 : 3.6;
  if (srcLen >= 8 && outLen > 48 && outLen / srcLen > longRatio) {
    reflections.push({
      kind: 'too-long', label: '譯文過長，反思建議縮短',
      suggestion: shortenTranslation(src, out, lang, entries),
    });
  }
  const cjk = (out.match(/[\u3400-\u9fff]/g) || []).length;
  if (cjk / Math.max(1, outLen) > 0.25) {
    let suggestion = out;
    for (const entry of entries) {
      if (entry.translation && suggestion.includes(entry.term)) {
        suggestion = suggestion.split(entry.term).join(entry.translation);
      }
    }
    reflections.push({
      kind: 'copied', label: '疑似照抄中文，反思建議重翻或套用術語譯法',
      suggestion: suggestion !== out ? cleanTranslationText(suggestion, lang) : '',
    });
  }
  for (const token of extractProtectedTokens(src, entries)) {
    if (out.includes(token.replacement)) continue;
    let suggestion = '';
    if (token.text !== token.replacement && out.includes(token.text)) {
      suggestion = cleanTranslationText(out.split(token.text).join(token.replacement), lang);
    } else if (token.kind === 'term') {
      suggestion = cleanTranslationText(`${out} (${token.replacement})`, lang);
    }
    reflections.push({
      kind: 'term', label: `術語不一致，反思建議補上${token.replacement}`,
      suggestion, term: token.replacement,
    });
  }
  return reflections;
}

export function translationCheckIssues(cues, targets = ['en', 'th'], glossary = []) {
  const langs = normalizeTranslationTargets(targets);
  const issues = [];
  for (const cue of cues || []) {
    for (const lang of langs) {
      const status = cue.translationStatus?.[lang];
      const translated = cue.translations?.[lang] || '';
      if (!status && !translated) continue;
      let checks = cue.translationChecks?.[lang];
      if (!Array.isArray(checks)) checks = validateTranslation(cue.text, translated, lang, glossary);
      if (status === 'stale') checks = [{ code: 'stale', label: '中文已改，待重翻', detail: '' }, ...checks];
      if (status === 'failed' && !checks.length) checks = [{ code: 'failed', label: '未翻譯', detail: '' }];
      const reflections = translated ? translationReflection(cue.text, translated, lang, glossary) : [];
      const reflectionExisting = { 'too-long': ['length'], copied: ['copied-chinese'], term: ['missing-term', 'missing-protected'] };
      for (const reflection of reflections) {
        const code = `reflection-${reflection.kind}`;
        const already = checks.some((check) => check.code === code
          || (reflectionExisting[reflection.kind] || []).includes(check.code));
        if (!already) {
          checks = [...checks, { code, label: reflection.label, detail: reflection.term || '' }];
        }
      }
      if (!checks.length) continue;
      issues.push({
        id: uid('issue'),
        category: 'translation',
        cueId: cue.id,
        start: cue.start,
        lang,
        term: TRANSLATION_LANGUAGES[lang].pairLabel,
        original: cue.text,
        translated,
        backTranslation: cue.backTranslations?.[lang] || '',
        suggestion: reflections.find((reflection) => reflection.suggestion)?.suggestion || '',
        reflections,
        reason: checks.map((c) => c.detail ? `${c.label}：${c.detail}` : c.label).join('，'),
        checks,
        status: 'pending',
      });
    }
  }
  return issues;
}

export function cuesToBilingualSrt(cues, lang) {
  const target = normalizeTranslationTargets([lang])[0];
  if (!target) return cuesToSrt(cues);
  return (cues || [])
    .filter((cue) => cue.text && cue.text.trim())
    .map((cue, i) => {
      const translated = cleanTranslationText(cue.translations?.[target], target);
      const chinese = wrapChineseText(cue.text);
      const body = translated ? `${chinese}\n${translated}` : chinese;
      return `${i + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(Math.max(cue.end, cue.start + 0.1))}\n${body}`;
    })
    .join('\n\n') + '\n';
}

export function bilingualSrtDownload(cues, fileName = '字幕', lang = 'en') {
  const target = normalizeTranslationTargets([lang])[0] || 'en';
  const base = String(fileName || '字幕').replace(/\.[^.]+$/, '') || '字幕';
  return {
    filename: `${base}-${TRANSLATION_LANGUAGES[target].pairLabel}.srt`,
    text: '\ufeff' + cuesToBilingualSrt(cues || [], target),
    lang: target,
  };
}

// ---------- 波形時間軸、燒字幕樣式、修正記憶、防閃爍顯示 ----------
export const MIN_CUE_SECONDS = 0.4;
export const DISPLAY_BRIDGE_GAP_SECONDS = 0.6;
export const DISPLAY_MIN_SECONDS = 0.8;

export function waveformPeaks(samples, buckets = 2000) {
  const data = samples || [];
  const count = Math.max(1, Math.floor(buckets) || 1);
  const peaks = new Array(count).fill(0);
  if (!data.length) return peaks;
  const per = data.length / count;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * per);
    const to = Math.max(from + 1, Math.floor((i + 1) * per));
    let peak = 0;
    const step = Math.max(1, Math.floor((to - from) / 64));
    for (let j = from; j < Math.min(to, data.length); j += step) {
      peak = Math.max(peak, Math.abs(data[j] || 0));
    }
    peaks[i] = Math.min(1, peak);
  }
  return peaks;
}

// mode: move | start | end；回傳夾在鄰居與影片範圍內的新時間，不改原陣列
export function clampCueDrag(cues, index, mode, draft, duration = Infinity) {
  const list = cues || [];
  const cue = list[index];
  if (!cue) return null;
  const dur = isFinite(duration) && duration > 0 ? duration : Infinity;
  const prevEnd = index > 0 ? list[index - 1].end : 0;
  const nextStart = index < list.length - 1 ? list[index + 1].start : dur;
  let start = Number(draft?.start ?? cue.start);
  let end = Number(draft?.end ?? cue.end);
  if (!isFinite(start)) start = cue.start;
  if (!isFinite(end)) end = cue.end;
  if (mode === 'move') {
    const length = Math.max(MIN_CUE_SECONDS, cue.end - cue.start);
    start = Math.min(Math.max(start, prevEnd), Math.max(prevEnd, nextStart - length));
    end = start + length;
  } else if (mode === 'start') {
    start = Math.min(Math.max(start, prevEnd), end - MIN_CUE_SECONDS);
    end = Math.min(end, nextStart);
    if (end - start < MIN_CUE_SECONDS) start = end - MIN_CUE_SECONDS;
  } else {
    end = Math.max(Math.min(end, nextStart), start + MIN_CUE_SECONDS);
    start = Math.max(start, prevEnd);
    if (end - start < MIN_CUE_SECONDS) end = start + MIN_CUE_SECONDS;
  }
  start = Math.max(0, start);
  if (isFinite(dur)) end = Math.min(end, dur);
  return { start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000 };
}

// 顯示用選句：小空檔橋接上一句、最短顯示時間，避免一閃一閃；不改字幕本身時間
export function displayCueAt(cues, time, options = {}) {
  const bridge = options.bridgeGap ?? DISPLAY_BRIDGE_GAP_SECONDS;
  const minShow = options.minDuration ?? DISPLAY_MIN_SECONDS;
  const list = [...(cues || [])].filter((c) => c && c.text && c.text.trim())
    .sort((a, b) => a.start - b.start);
  if (!list.length || !isFinite(time)) return null;
  for (let i = 0; i < list.length; i++) {
    const cue = list[i];
    const next = list[i + 1];
    if (time >= cue.start && time < cue.end) return cue;
    if (time >= cue.end) {
      const gapToNext = next ? next.start - cue.end : Infinity;
      const bridgeUntil = gapToNext <= bridge && next ? next.start : cue.end;
      const minUntil = Math.min(cue.start + minShow, next ? next.start : Infinity);
      if (time < Math.max(bridgeUntil, minUntil)) return cue;
    }
    if (next && time >= cue.end && time < next.start) return null;
  }
  return null;
}

export const SUBTITLE_COLORS = {
  white: { fill: '#ffffff', outline: '#000000' },
  yellow: { fill: '#ffe45c', outline: '#000000' },
  black: { fill: '#111111', outline: '#ffffff' },
};
// 樣式預設（概念參考auto-subs的字幕樣式預設，只借概念未複製程式碼）
export const SUBTITLE_STYLE_PRESETS = {
  clean: { label: '乾淨白字', size: 30, position: 'bottom', color: 'white', fill: '#ffffff', outline: '#000000', background: 'transparent', bold: false, noPunctuation: true },
  yellow: { label: '字幕黃', size: 34, position: 'bottom', color: 'yellow', fill: '#ffd21f', outline: '#111111', background: '#111111', bold: true, noPunctuation: true },
};
export function subtitleStylePreset(name) {
  return { ...(SUBTITLE_STYLE_PRESETS[name] || SUBTITLE_STYLE_PRESETS.clean), preset: SUBTITLE_STYLE_PRESETS[name] ? name : 'clean' };
}
export function normalizeSubtitleStyle(style = {}) {
  const preset = SUBTITLE_STYLE_PRESETS[style.preset] ? style.preset : null;
  const base = preset ? SUBTITLE_STYLE_PRESETS[preset] : {};
  const size = Math.min(64, Math.max(14, Number(style.size) || base.size || 28));
  const position = ['top', 'middle', 'bottom'].includes(style.position) ? style.position : (base.position || 'bottom');
  const color = SUBTITLE_COLORS[style.color] ? style.color : (base.color || 'white');
  return {
    preset, size, position, color,
    fill: style.fill || (preset && color === base.color ? base.fill : SUBTITLE_COLORS[color].fill),
    outline: style.outline || (preset && color === base.color ? base.outline : SUBTITLE_COLORS[color].outline),
    background: style.background || base.background || 'transparent',
    bold: style.bold ?? base.bold ?? false,
    noPunctuation: style.noPunctuation !== undefined ? style.noPunctuation !== false : base.noPunctuation !== false,
    yRatio: position === 'top' ? 0.1 : position === 'middle' ? 0.5 : 0.9,
  };
}
export function stripSubtitlePunctuation(text) {
  return cleanCueText(text).replace(/[，。、；：！？,.!?;:…「」『』（）()]/g, '').replace(/\s+/g, ' ').trim();
}
export function subtitleDisplayText(text, style = {}) {
  const s = normalizeSubtitleStyle(style);
  return s.noPunctuation ? stripSubtitlePunctuation(text) : cleanCueText(text);
}

// 由一次改字萃取可重用的替換規則（只取差異片段，太長不記）
export function correctionRule(before, after) {
  const a = cleanCueText(before);
  const b = cleanCueText(after);
  if (!a || !b || a === b) return null;
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head
    && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  // 差異太短時帶左右各一字，避免單字規則誤傷其他句
  if (Math.min(a.length - tail - head, b.length - tail - head) <= 1) {
    if (tail > 0) tail--;
    else if (head > 0) head--;
  }
  const from = a.slice(head, a.length - tail).trim();
  const to = b.slice(head, b.length - tail).trim();
  if (!from || !to || from === to) return null;
  if (from.length > 30 || to.length > 30) return null;
  if (/[→\n]/.test(from + to)) return null;
  return { from, to, line: `${from}→${to}` };
}

export function mergeCorrectionRule(existingText, rule) {
  if (!rule || !rule.from || !rule.to) return String(existingText || '');
  const lines = String(existingText || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .filter((l) => {
      const m = l.split(/→|->|=>/);
      return !(m.length >= 2 && m[0].trim() === rule.from);
    });
  lines.push(rule.line || `${rule.from}→${rule.to}`);
  return lines.join('\n');
}

export function pickRecorderMime(candidates, isSupported) {
  for (const mime of candidates || []) {
    try { if (isSupported(mime)) return mime; } catch {}
  }
  return '';
}
export const EXPORT_VIDEO_SPEC = {
  container: 'MP4', codec: 'H.264', width: 1920, height: 1080,
  fps: 29.97, videoBitsPerSecond: 8000000, audioBitsPerSecond: 192000,
  label: 'MP4 H.264 1920×1080 29.97fps 8000Kbps',
  fallbackNote: '瀏覽器不支援MP4 H.264時改WebM',
};
export const RECORDER_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4',
  'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm',
];

// ---------- 超過10分鐘平均自然切段 ----------
// 段數以每段不超過約10分鐘計算，但各段平均分配，不是切滿10分鐘再剩尾巴
// 例如12分19秒切2段各約6分10秒，20分鐘切2段各約10分鐘，25分鐘切3段各約8分20秒
// 實際切點在平均目標附近找靜音、句間空檔或句尾，不切在句中
export const PART_TARGET_SECONDS = 600;
export const PART_SEARCH_WINDOW_SECONDS = 60;

function partCandidateList(input, cues) {
  const list = [];
  const add = (time, score = 0, kind = 'silence', duration = 0) => {
    const t = Number(time);
    if (Number.isFinite(t) && t > 0) list.push({ time: t, score, kind, duration: Number(duration) || 0 });
  };
  for (const item of input || []) {
    if (typeof item === 'number') add(item, 2, 'silence');
    else if (item) {
      const start = Number(item.start);
      const end = Number(item.end);
      const time = Number.isFinite(Number(item.time))
        ? Number(item.time)
        : (Number.isFinite(start) && Number.isFinite(end) ? (start + end) / 2 : start);
      const duration = Number(item.duration) || (Number.isFinite(start) && Number.isFinite(end) ? end - start : 0);
      add(time, Number(item.score) || 2 + Math.min(4, duration), item.kind || 'silence', duration);
    }
  }
  const sorted = [...(cues || [])]
    .filter((cue) => Number.isFinite(cue?.start) && Number.isFinite(cue?.end))
    .sort((a, b) => a.start - b.start);
  sorted.forEach((cue, i) => {
    const sentenceEnd = /[。！？!?…]$/.test(String(cue.text || '').trim());
    const next = sorted[i + 1];
    // 下一句換主題（那、另外、接下來、第二…）是上下集最自然的切點，加分高於一般句尾
    const nextText = String(next?.text || '').trim();
    const topicStart = next && /^(那|另外|接下來|再來|首先|第二|第三|最後|好|所以接下來|我們再|換)|^.{1,10}(這一艘|這艘船|這一台|這一個主題)/.test(nextText);
    // 教學邏輯：講完概念、下一句開始舉例（例如／舉個例子）是最適合上下集的交界，優先級最高
    const exampleStart = next && /^(例如|舉個例子|比如|像是)/.test(nextText);
    const bonus = (topicStart ? 18 : 0) + (exampleStart ? 30 : 0);
    add(cue.end, (sentenceEnd ? 3 : 1) + bonus, (topicStart || exampleStart) ? 'topic-gap' : 'sentence-end');
    if (next && next.start > cue.end) {
      const gap = next.start - cue.end;
      add((cue.end + next.start) / 2, 2 + Math.min(4, gap) + bonus, (topicStart || exampleStart) ? 'topic-gap' : 'cue-gap', gap);
    }
  });
  return list;
}

export function planNaturalParts(duration, candidatesOrOptions = [], maybeOptions = {}) {
  const total = Math.max(0, Number(duration) || 0);
  if (!total) return [];
  const options = Array.isArray(candidatesOrOptions)
    ? { ...maybeOptions, silences: candidatesOrOptions }
    : { ...(candidatesOrOptions || {}), ...maybeOptions };
  const maxPartSeconds = Math.max(60, Number(options.targetSeconds) || PART_TARGET_SECONDS);
  const count = Math.max(1, Math.ceil(total / maxPartSeconds));
  if (count === 1) return [{ index: 1, start: 0, end: total, duration: total }];
  // 平均每段長度是切點目標，10分鐘只是段數上限，不是第一段要切滿的長度
  const balancedSeconds = total / count;
  const windowSec = Math.max(15, Number(options.searchWindowSeconds)
    || Math.min(PART_SEARCH_WINDOW_SECONDS, Math.max(30, balancedSeconds * 0.2)));
  const cues = options.cues || [];
  const candidates = partCandidateList(options.silences || options.candidates || [], cues);
  const insideCue = (time) => cues.some((cue) => time > cue.start + 0.05 && time < cue.end - 0.05);
  const parts = [];
  let start = 0;
  for (let i = 0; i < count - 1; i++) {
    const remainingParts = count - i;
    // 每切一段就用剩餘長度重新平均，避免誤差累積到最後一段
    const ideal = start + (total - start) / remainingParts;
    // 候選切點另外受平均目標附近的搜尋範圍限制，這裡只守基本段長
    const minCut = start + 60;
    const maxCut = total - (remainingParts - 1) * 60;
    let best = null;
    for (const candidate of candidates) {
      const time = candidate.time;
      if (time < minCut || time > maxCut) continue;
      if (Math.abs(time - ideal) > windowSec) continue;
      if (insideCue(time)) continue;
      // 距離平均目標越近越好，靜音越久、句尾越完整只小幅加分，不把切點拉遠
      const cost = Math.abs(time - ideal) - candidate.score * 2;
      if (!best || cost < best.cost) best = { time, cost, kind: candidate.kind };
    }
    let cut = best ? best.time : ideal;
    if (!best && insideCue(cut)) {
      const cue = cues.find((item) => cut > item.start + 0.05 && cut < item.end - 0.05);
      if (cue) cut = Math.abs(cut - cue.start) <= Math.abs(cue.end - cut) ? cue.start : cue.end;
    }
    cut = Math.min(maxCut, Math.max(minCut, cut));
    parts.push({ index: i + 1, start, end: cut, duration: cut - start, cutKind: best?.kind || 'boundary' });
    start = cut;
  }
  parts.push({ index: count, start, end: total, duration: total - start });
  return parts;
}

// 從16kHz單聲道音訊找靜音段，給自然切段用
export function silenceCandidatesFromSamples(samples, sampleRate = 16000, options = {}) {
  const data = samples || [];
  const rate = Math.max(1000, Number(sampleRate) || 16000);
  const frameSec = Number(options.frameSeconds) || 0.1;
  const frame = Math.max(1, Math.round(rate * frameSec));
  const frames = Math.floor(data.length / frame);
  if (!frames) return [];
  const rms = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const from = f * frame;
    for (let i = 0; i < frame; i++) sum += data[from + i] * data[from + i];
    rms[f] = Math.sqrt(sum / frame);
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const percentile = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0;
  const threshold = Math.max(0.004, Math.min(percentile(0.35) * 1.8, percentile(0.7) * 0.45));
  const minSec = Number(options.minSilenceSeconds) || 0.6;
  const out = [];
  let runStart = -1;
  for (let f = 0; f <= frames; f++) {
    const quiet = f < frames && rms[f] <= threshold;
    if (quiet && runStart < 0) runStart = f;
    if (!quiet && runStart >= 0) {
      const start = runStart * frameSec;
      const end = f * frameSec;
      if (end - start >= minSec && start > 0) {
        out.push({
          time: (start + end) / 2, start, end, duration: end - start,
          score: 2 + Math.min(4, end - start), kind: 'silence',
        });
      }
      runStart = -1;
    }
  }
  return out;
}

// 取某一段字幕，時間歸零，跨段句子只保留該段範圍
export function cuesForPart(cues, part, options = {}) {
  if (!part) return [];
  const reset = options.reset !== false;
  return (cues || [])
    .filter((cue) => cue.end > part.start && cue.start < part.end)
    .map((cue) => {
      const start = Math.max(cue.start, part.start);
      const end = Math.min(cue.end, part.end);
      const offset = reset ? part.start : 0;
      return { ...cue, start: start - offset, end: Math.max(end - offset, start - offset + 0.1) };
    })
    .filter((cue) => cue.text && cue.text.trim());
}

export function partSrtDownload(cues, fileName = '字幕', part, lang = null) {
  const partCues = cuesForPart(cues, part);
  const base = String(fileName || '字幕').replace(/\.[^.]+$/, '') || '字幕';
  const name = `${base}-第${part?.index || 1}段`;
  return lang ? bilingualSrtDownload(partCues, name, lang) : srtDownload(partCues, name);
}

// 辨識小段清單：先平均分自然段，段內再切2分鐘送辨識，時間一律全域
export function transcriptionBlocks(parts, blockSeconds = 120) {
  const blocks = [];
  for (const part of parts || []) {
    let start = part.start;
    while (start < part.end - 0.01) {
      const end = Math.min(part.end, start + blockSeconds);
      blocks.push({ start, end, partIndex: part.index, partCount: parts.length });
      start = end;
    }
  }
  return blocks;
}

// ---------- AI剪片計畫：上下集、剪長停頓、字幕重排 ----------
// 借鑑ffmpeg-skill的本機剪停頓與完成後驗收概念，只借概念、不複製程式碼
export const AI_EDIT_GAP_SECONDS = 1.5;
export const AI_EDIT_KEEP_PADDING_SECONDS = 0.3;
const FILLER_ONLY_RE = /^[嗯啊呃欸喔哦唉好…\s，。、,.!?！？]+$/;

export function isFillerOnlyCue(cue) {
  const text = String(cue?.text || '').trim();
  return Boolean(text) && FILLER_ONLY_RE.test(text);
}

export function planAiEdit(cues, duration, options = {}) {
  const list = [...(cues || [])]
    .filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start)
    .sort((a, b) => a.start - b.start);
  const cueEnd = list.length ? Math.max(...list.map((c) => c.end)) : 0;
  const total = Math.max(0, Number(duration) || cueEnd);
  const trimSilences = options.trimSilences !== false;
  const gapThreshold = Math.max(0.5, Number(options.gapThresholdSeconds) || AI_EDIT_GAP_SECONDS);
  const padding = Math.max(0, Number(options.keepPaddingSeconds ?? AI_EDIT_KEEP_PADDING_SECONDS));
  const fillerCues = list.filter(isFillerOnlyCue);

  // 長停頓：句間空檔（無字幕時用音訊靜音段），剪中間、兩邊各留padding不切太緊
  const gaps = [];
  if (list.length) {
    if (list[0].start > gapThreshold) gaps.push({ start: 0, end: list[0].start });
    for (let i = 0; i < list.length - 1; i++) {
      if (list[i + 1].start - list[i].end > gapThreshold) gaps.push({ start: list[i].end, end: list[i + 1].start });
    }
    if (total - cueEnd > gapThreshold) gaps.push({ start: cueEnd, end: total });
  } else {
    for (const s of options.silences || []) {
      const start = Number(s?.start); const end = Number(s?.end);
      if (Number.isFinite(start) && Number.isFinite(end) && end - start > gapThreshold) gaps.push({ start, end });
    }
  }
  const trims = trimSilences
    ? gaps.map((g) => {
      const start = g.start === 0 ? 0 : g.start + padding;
      const end = g.end >= total ? total : g.end - padding;
      return { start, end, duration: Math.max(0, end - start), gapStart: g.start, gapEnd: g.end };
    }).filter((t) => t.duration > 0.1)
    : [];

  const baseParts = total ? planNaturalParts(total, {
    silences: options.silences || [], cues: list,
    searchWindowSeconds: options.searchWindowSeconds || 90,
  }) : [];
  const trimmedBefore = (time, from) => trims
    .filter((t) => t.end <= time && t.start >= from - 0.001)
    .reduce((sum, t) => sum + t.duration, 0);

  const parts = baseParts.map((part) => {
    const partTrims = trims.filter((t) => t.end > part.start && t.start < part.end);
    const keptSegments = [];
    let cursor = part.start;
    for (const trim of partTrims) {
      const s = Math.max(cursor, trim.start); const e = Math.min(part.end, trim.end);
      if (s > cursor) keptSegments.push({ start: cursor, end: s });
      cursor = Math.max(cursor, e);
    }
    if (cursor < part.end) keptSegments.push({ start: cursor, end: part.end });
    const editedDuration = keptSegments.reduce((sum, s) => sum + (s.end - s.start), 0);
    const retimedCues = list
      .filter((c) => c.end > part.start && c.start < part.end && !isFillerOnlyCue(c))
      .map((c) => {
        const start = Math.max(c.start, part.start);
        const end = Math.min(c.end, part.end);
        const shift = part.start + trimmedBefore(start, part.start);
        return { ...c, text: cleanCueText(c.text), start: Math.max(0, start - shift), end: Math.max(0.1, end - shift) };
      })
      .filter((c) => c.text && c.end > c.start);
    return {
      ...part, keptSegments, editedDuration,
      trimCount: partTrims.length,
      trimSeconds: partTrims.reduce((sum, t) => sum + t.duration, 0),
      cues: retimedCues,
    };
  });

  return {
    duration: total, trimSilences, parts,
    cuts: parts.slice(0, -1).map((p) => p.end),
    trims, trimCount: trims.length,
    totalTrimSeconds: trims.reduce((sum, t) => sum + t.duration, 0),
    fillerCues, fillerCount: fillerCues.length,
    editedDuration: parts.reduce((sum, p) => sum + p.editedDuration, 0),
  };
}

export function aiEditSrtDownload(planPart, fileName = '字幕') {
  const base = String(fileName || '字幕').replace(/\.[^.]+$/, '') || '字幕';
  return srtDownload(planPart?.cues || [], `${base}-AI剪片第${planPart?.index || 1}段`);
}

// ---------- 自動驗收：時間同步、繁體、段長 ----------
export function verifyAiEdit(plan) {
  const warnings = [];
  let cueCount = 0;
  for (const part of plan?.parts || []) {
    let prevEnd = -1;
    for (const cue of part.cues || []) {
      cueCount++;
      if (!(cue.end > cue.start)) warnings.push(`第${part.index}段字幕時間錯誤`);
      if (cue.start < prevEnd - 0.001) warnings.push(`第${part.index}段字幕時間重疊`);
      if (cue.text !== cleanCueText(cue.text)) warnings.push(`第${part.index}段有非繁體或多餘標點`);
      prevEnd = Math.max(prevEnd, cue.end);
    }
    if (prevEnd > part.editedDuration + 1) warnings.push(`第${part.index}段字幕超出影片長度`);
    if (!(part.editedDuration > 0)) warnings.push(`第${part.index}段長度錯誤`);
  }
  return { ok: warnings.length === 0, warnings: [...new Set(warnings)], cueCount };
}

// ---------- 片頭片尾 ----------
export function normalizeIntroOutro(input = {}) {
  const dur = (v) => Math.min(10, Math.max(0, Number(v ?? 3) || 0));
  return {
    enabled: input.enabled !== false,
    title: cleanCueText(input.title || ''),
    subtitle: cleanCueText(input.subtitle || ''),
    outro: cleanCueText(input.outro || '謝謝觀看'),
    introSeconds: dur(input.introSeconds),
    outroSeconds: dur(input.outroSeconds),
  };
}
export function offsetCues(cues, offsetSeconds) {
  const offset = Math.max(0, Number(offsetSeconds) || 0);
  return (cues || []).map((c) => ({ ...c, start: c.start + offset, end: c.end + offset }));
}

// ---------- 字幕同步（概念參考ffsubsync以語音活動對齊、VideoCaptioner切分流程，只借概念未複製程式碼） ----------
// 整體平移，可正可負，負值夾在0，完全移到0以前的句子丟棄
export function shiftCues(cues, offsetSeconds) {
  const offset = Number(offsetSeconds) || 0;
  return (cues || [])
    .map((c) => ({ ...c, start: c.start + offset, end: c.end + offset }))
    .filter((c) => c.end > 0)
    .map((c) => ({ ...c, start: Math.max(0, c.start), end: Math.max(Math.max(0, c.start) + 0.1, c.end) }));
}
function speechActivity(cues, step, length) {
  const act = new Float32Array(length);
  for (const c of cues || []) {
    const a = Math.max(0, Math.floor(c.start / step));
    const b = Math.min(length - 1, Math.ceil(c.end / step));
    for (let i = a; i <= b; i++) act[i] = 1;
  }
  return act;
}
function bestActivityOffset(reference, target, step, maxOffset) {
  const maxShift = Math.round(maxOffset / step);
  let best = { shift: 0, score: -Infinity };
  for (let shift = -maxShift; shift <= maxShift; shift++) {
    let score = 0;
    for (let i = 0; i < target.length; i++) {
      const j = i + shift;
      const ref = j >= 0 && j < reference.length ? reference[j] : 0;
      if (target[i] && ref) score += 1;
      else if (target[i]) score -= 0.5;
      // 基準比字幕長是正常的，基準多出的語音不扣分，不然會把字幕推到沒聲音的地方
    }
    if (score > best.score || (score === best.score && Math.abs(shift) < Math.abs(best.shift))) best = { shift, score };
  }
  return best;
}
// 估計要套用到target的平移秒數，讓它對齊reference字幕的語音活動
export function estimateSyncOffset(referenceCues, targetCues, options = {}) {
  const step = options.step || 0.1;
  const maxOffset = options.maxOffset ?? 30;
  const end = Math.max(0, ...(referenceCues || []).map((c) => c.end), ...(targetCues || []).map((c) => c.end));
  const length = Math.ceil(end / step) + Math.round(maxOffset / step) + 1;
  const best = bestActivityOffset(speechActivity(referenceCues, step, length), speechActivity(targetCues, step, length), step, maxOffset);
  const targetSpeech = Math.max(1, speechActivity(targetCues, step, length).reduce((a, b) => a + b, 0));
  return { offsetSeconds: Math.round(best.shift * step * 10) / 10, score: best.score, confidence: Math.max(0, Math.min(1, best.score / targetSpeech)) };
}
// ffsubsync概念，拿影片聲音能量當基準，估計字幕要平移幾秒
export function estimateSyncOffsetFromSamples(cues, samples, sampleRate = 16000, options = {}) {
  const step = options.step || 0.1;
  const maxOffset = options.maxOffset ?? 30;
  const frame = Math.max(1, Math.round(sampleRate * step));
  const frames = Math.floor((samples?.length || 0) / frame);
  if (!frames || !cues?.length) return { offsetSeconds: 0, score: 0, confidence: 0 };
  const rms = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let j = i * frame; j < (i + 1) * frame; j++) sum += samples[j] * samples[j];
    rms[i] = Math.sqrt(sum / frame);
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const threshold = (sorted[sorted.length - 1] || 0) * 0.15; // 以峰值比例判語音，避免安靜段少時門檻被語音本身拉高
  const reference = rms.map((v) => (v > threshold ? 1 : 0));
  const length = Math.max(frames, Math.ceil(Math.max(...cues.map((c) => c.end)) / step)) + Math.round(maxOffset / step) + 1;
  const refFull = new Float32Array(length); refFull.set(reference);
  const best = bestActivityOffset(refFull, speechActivity(cues, step, length), step, maxOffset);
  const targetSpeech = Math.max(1, speechActivity(cues, step, length).reduce((a, b) => a + b, 0));
  return { offsetSeconds: Math.round(best.shift * step * 10) / 10, score: best.score, confidence: Math.max(0, Math.min(1, best.score / targetSpeech)) };
}
// 規則萃取產生片頭片尾：只用檔名與逐字稿原句截短，不編造事實
export function ruleBasedIntroOutro(cues, fileName = '', partIndex = 1, partCount = 1) {
  const list = (cues || []).filter((c) => c?.text?.trim() && !isFillerOnlyCue(c));
  const base = String(fileName || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const shorten = (text, max) => {
    const clean = cleanCueText(text).replace(/[，。、；：！？,.!?;:]/g, '');
    return clean.length > max ? clean.slice(0, max) : clean;
  };
  const title = shorten(base || list[0]?.text || '教學影片', 24);
  const partLabel = partCount === 2 ? (partIndex === 1 ? '上集' : '下集')
    : partCount > 1 ? `第${partIndex}段` : '';
  const topic = shorten(list.find((c) => cleanCueText(c.text).length >= 6)?.text || '', 20);
  const subtitle = [partLabel, topic && topic !== title ? topic : ''].filter(Boolean).join('，');
  const outro = partCount > 1 && partIndex < partCount ? '下集見' : '謝謝觀看';
  return normalizeIntroOutro({ enabled: true, title, subtitle, outro, introSeconds: 2.5, outroSeconds: 2.5 });
}

// ---------- 品牌套件與AI片頭片尾（概念參考HyperFrames/html-video/Vedit的brand kit與字卡，只借概念未複製程式碼） ----------
export const BRAND_KIT = { name: 'AI字幕', accent: '#ffd21f', ink: '#111111', paper: '#ffffff' };
export function normalizeBrandKit(input = {}) {
  const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : d;
  return { name: cleanCueText(input.name || BRAND_KIT.name).slice(0, 20) || BRAND_KIT.name,
    accent: hex(input.accent, BRAND_KIT.accent), ink: hex(input.ink, BRAND_KIT.ink), paper: hex(input.paper, BRAND_KIT.paper) };
}
// 生圖提示只描述畫面、不把中文標題丟給模型畫字，避免AI亂字，標題由字卡疊上去
export function introImagePrompt(title = '', subtitle = '') {
  const topic = cleanCueText(`${title} ${subtitle}`).slice(0, 60);
  return `Dark cinematic video editing room about ${topic || 'learning'}, wide 16:9 composition, `
    + 'large monitor with subtitle timeline tracks and waveform, black and deep grey palette with subtitle-yellow (#ffd21f) accent light, '
    + 'moody soft glow, large empty dark negative space in the lower-left for a title, no text, no letters, no words, no logo, no watermark';
}
// 片頭標題斷行：平衡分行、每行不超過上限，長標題不再被預覽框切掉
export function wrapTitleLines(title = '', maxPerLine = 11) {
  const clean = cleanCueText(title).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chars = [...clean];
  const max = Math.max(4, Math.floor(maxPerLine) || 11);
  if (chars.length <= max) return [clean];
  const lineCount = Math.ceil(chars.length / max);
  const target = Math.ceil(chars.length / lineCount);
  // 詞組邊界，斷行不要切開「文化資產」這種詞
  let boundaries = new Set();
  try {
    let at = 0;
    for (const part of new Intl.Segmenter('zh-Hant', { granularity: 'word' }).segment(clean)) {
      at += [...part.segment].length; boundaries.add(at);
    }
  } catch { boundaries = new Set(); }
  const lines = []; let rest = chars; let offset = 0;
  while (rest.length > max) {
    let cut = target;
    // 優先在目標附近的詞組邊界或標點後斷，兩邊長度也要平衡
    const candidates = [];
    for (let i = 3; i <= Math.min(max, rest.length - 2); i++) {
      const score = Math.abs(i - target)
        - (boundaries.has(offset + i) ? 2.5 : 0)
        - (/[，。、；：！？,.!?;:]/.test(rest[i - 1]) ? 2 : 0);
      candidates.push([score, i]);
    }
    candidates.sort((a, b) => a[0] - b[0]);
    if (candidates.length) cut = candidates[0][1];
    if (rest.length - cut === 1) cut -= 1; // 不留孤字一行
    lines.push(rest.slice(0, cut).join('').trim());
    offset += cut;
    rest = rest.slice(cut);
    while (rest[0] === ' ') { rest = rest.slice(1); offset += 1; }
  }
  if (rest.length) lines.push(rest.join('').trim());
  return lines.filter(Boolean);
}
// Logo動畫字卡是時間的純函數，可逐格seek、匯出每一格都一致，不閃爍
// 順序：Logo標誌進場 → 品牌名與細線 → 標題逐行揭開 → 副標淡入
export function titleCardFrame(progress = 1, effect = 'standard') {
  const p = Math.min(1, Math.max(0, Number(progress) || 0));
  const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return 1 - (1 - t) * (1 - t); };
  const motion = effectMotion(effect);
  const back = (x) => { const t = Math.min(1, Math.max(0, x)); const c = 1.70158 * motion.overshoot; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
  return { barRatio: ease((p - 0.18) / 0.3), highlightRatio: ease((p - 0.3) / 0.45),
    logoRatio: ease(p / 0.28), logoScale: Math.max(0, back(p / 0.32)),
    brandAlpha: ease((p - 0.2) / 0.25), titleRatio: ease((p - 0.32) / 0.45),
    titleAlpha: ease((p - 0.32) / 0.3), subAlpha: ease((p - 0.68) / 0.28),
    playheadRatio: p, timelineAlpha: ease(p / 0.2),
    imageScale: 1 + motion.zoom * (1 - ease(p)), travel: motion.travel, fadeOutAlpha: introFadeAlpha(p) };
}
// 標題第i行在整體進度下的揭開比例，逐行錯開
export function titleLineRatio(progress = 1, index = 0, lineCount = 1) {
  const p = Math.min(1, Math.max(0, Number(progress) || 0));
  const span = 0.45 / Math.max(1, lineCount);
  const t = Math.min(1, Math.max(0, (p - 0.32 - index * span * 0.7) / span));
  return 1 - (1 - t) * (1 - t);
}
export function thumbnailTitle(cues, fileName = '') {
  const io = ruleBasedIntroOutro(cues, fileName);
  const clean = io.title.replace(/\s+/g, '');
  return clean.length > 14 ? clean.slice(0, 14) : (clean || '教學影片');
}
// 摘要只抽逐字稿原句與章節名，不編造新事實
export function summarizeCues(cues, chapters = []) {
  const list = (cues || []).filter((c) => c?.text?.trim() && !isFillerOnlyCue(c));
  if (!list.length) return { title: '', points: [], text: '' };
  const title = thumbnailTitle(list);
  const picks = [];
  const thirds = [0, Math.floor(list.length / 3), Math.floor(list.length * 2 / 3)];
  for (const from of thirds) {
    const seg = list.slice(from, from + Math.ceil(list.length / 3) || undefined);
    const best = seg.filter((c) => cleanCueText(c.text).length >= 8)
      .sort((a, b) => cleanCueText(b.text).length - cleanCueText(a.text).length)[0] || seg[0];
    if (best && !picks.includes(best)) picks.push(best);
  }
  const points = picks.map((c) => cleanCueText(c.text));
  const chapterLine = (chapters || []).map((c) => cleanCueText(c.title)).filter(Boolean).slice(0, 6);
  const text = [title, ...points, ...(chapterLine.length ? [`章節，${chapterLine.join('、')}`] : [])].join('\n');
  return { title, points, chapters: chapterLine, text };
}
// 逐字稿視圖：依長停頓分段，點段落可跳播
export function transcriptParagraphs(cues) {
  const paras = []; let cur = null;
  for (const cue of cues || []) {
    if (!cue?.text?.trim()) continue;
    if (!cur || cue.start - cur.end > 2.5 || cur.cues.length >= 6) {
      cur = { start: cue.start, end: cue.end, cues: [] }; paras.push(cur);
    }
    cur.cues.push(cue); cur.end = cue.end;
  }
  return paras.map((p) => {
    const lines = p.cues.flatMap((c) => naturalSplitText(cleanCueText(c.text)));
    return { start: p.start, end: p.end, lines, text: lines.join('\n') };
  });
}

// ---------- 匯出模式：一起燒字幕／分開乾淨影片+SRT ----------
export function normalizeExportMode(mode) {
  return mode === 'separate' || mode === '分開' || mode === '分開模式' ? 'separate' : 'together';
}
export function exportModePlan(mode) {
  const m = normalizeExportMode(mode);
  return m === 'separate'
    ? { mode: m, burnSubtitles: false, separateSrt: true, videoSuffix: '乾淨版', label: '分開模式' }
    : { mode: m, burnSubtitles: true, separateSrt: true, videoSuffix: '字幕版', label: '一起模式' };
}

// 匯出前一句講清會下載什麼，第一次用的人不用猜
export function exportSummary({ cueCount = 0, mode = 'together', hasVideo = false, partCount = 0 } = {}) {
  if (!cueCount) return '還沒有字幕，先放影片產生字幕，或匯入字幕檔';
  const plan = exportModePlan(mode);
  const parts = partCount > 1 ? `，也可逐段下載共${partCount}段` : '';
  if (!hasVideo) return `共${cueCount}句，還沒選影片，按整支只下載SRT，選影片後才能一起匯出影片${parts}`;
  return plan.burnSubtitles
    ? `共${cueCount}句，一起模式，按整支下載字幕版影片加SRT${parts}`
    : `共${cueCount}句，分開模式，按整支下載乾淨影片加SRT，字幕不燒進影片${parts}`;
}

// ---------- 對照分段：中英泰照同一切點切上下集 ----------
export const ALIGNED_LANGUAGES = {
  zh: { label: '中文', suffix: '中文' },
  en: { label: '英文', suffix: '英文' },
  th: { label: '泰文', suffix: '泰文' },
};
export function detectSubtitleLanguage(fileName = '', cuesOrText = '') {
  const name = String(fileName || '').toLowerCase();
  if (/(^|[-_.\s])(th|tha|thai)([-_.\s]|$)|泰文|泰語|ไทย/.test(name)) return 'th';
  if (/(^|[-_.\s])(en|eng|english)([-_.\s]|$)|英文|英語/.test(name)) return 'en';
  if (/(^|[-_.\s])(zh|zho|chi|cht|tw)([-_.\s]|$)|中文|繁體|華語/.test(name)) return 'zh';
  const text = Array.isArray(cuesOrText)
    ? cuesOrText.map((c) => c?.text || '').join(' ')
    : String(cuesOrText || '');
  const thai = (text.match(/[\u0e00-\u0e7f]/g) || []).length;
  const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  if (thai >= 2 && thai >= cjk) return 'th';
  if (cjk >= 2 && cjk * 2 >= latin) return 'zh';
  if (latin >= 3) return 'en';
  return 'zh';
}
// 跨切點的句子整句移到最近的句界，不切句中；下集全部減切點、編號重來、不負數
export function splitCuesAtCut(cues, cutSeconds) {
  const cut = Math.max(0, Number(cutSeconds) || 0);
  const list = [...(cues || [])]
    .filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start && c.text?.trim())
    .sort((a, b) => a.start - b.start);
  const crossing = list.find((c) => c.start < cut && c.end > cut) || null;
  let adjustedCut = cut;
  let crossingSide = null;
  if (crossing) {
    // 哪個句界離切點近就切哪邊，整句不拆
    if (cut - crossing.start <= crossing.end - cut) {
      adjustedCut = crossing.start; crossingSide = '下集';
    } else {
      adjustedCut = crossing.end; crossingSide = '上集';
    }
  }
  const upper = [];
  const lower = [];
  for (const cue of list) {
    if (cue.end <= adjustedCut + 0.001) {
      upper.push({ ...cue });
    } else if (cue.start >= adjustedCut - 0.001) {
      // 下集時間全部減原切點，第一句貼近00:00，跨界句夾到0不負數
      const start = Math.max(0, cue.start - cut);
      lower.push({ ...cue, start, end: Math.max(start + 0.1, cue.end - cut) });
    }
  }
  return {
    cut, adjustedCut, crossing, crossingSide,
    adjusted: Math.abs(adjustedCut - cut) > 0.001,
    upper, lower,
  };
}
export function planAlignedVideoParts(cutSeconds, durationSeconds, fileName = '影片', mode = 'together') {
  const cut = Math.max(0, Number(cutSeconds) || 0);
  const duration = Math.max(0, Number(durationSeconds) || 0);
  const base = String(fileName || '影片').replace(/\.[^.]+$/, '') || '影片';
  const plan = exportModePlan(mode);
  const valid = duration > 0 && cut > 0 && cut < duration;
  return {
    valid,
    reason: valid ? '' : duration <= 0 ? '選影片才能一起切上集影片與下集影片' : '切點要在影片長度內',
    cut, duration, mode: plan.mode, burnSubtitles: plan.burnSubtitles,
    parts: valid ? [
      { index: 1, label: '上集', start: 0, end: cut, duration: cut, filenameStem: `${base}-上集-${plan.videoSuffix}` },
      { index: 2, label: '下集', start: cut, end: duration, duration: duration - cut, filenameStem: `${base}-下集-${plan.videoSuffix}` },
    ] : [],
  };
}
export function planAlignedSplit(tracks = {}, cutSeconds, fileName = '字幕', options = {}) {
  const base = String(fileName || '字幕').replace(/\.[^.]+$/, '') || '字幕';
  const files = [];
  const reports = [];
  for (const lang of ['zh', 'en', 'th']) {
    const cues = tracks[lang];
    if (!cues?.length) continue;
    const split = splitCuesAtCut(cues, cutSeconds);
    const label = ALIGNED_LANGUAGES[lang].label;
    if (split.adjusted) {
      reports.push(`${label}跨切點句移到${split.crossingSide}，切點${formatClock(split.cut)}改${formatClock(split.adjustedCut)}`);
    } else {
      reports.push(`${label}切點${formatClock(split.cut)}，下集第一句${split.lower.length ? formatClock(split.lower[0].start) : '無'}`);
    }
    for (const [part, partCues] of [[1, split.upper], [2, split.lower]]) {
      const cleaned = lang === 'zh'
        ? partCues.map((c) => ({ ...c, text: cleanCueText(c.text) }))
        : partCues;
      files.push({
        lang, part, partLabel: part === 1 ? '上集' : '下集',
        filename: `${base}-${label}-${part === 1 ? '上集' : '下集'}.srt`,
        text: '\ufeff' + cuesToSrt(cleaned),
        cues: cleaned, cut: split.cut, adjustedCut: split.adjustedCut,
      });
    }
  }
  const video = planAlignedVideoParts(cutSeconds, options.duration, fileName, options.exportMode);
  return { cut: Math.max(0, Number(cutSeconds) || 0), files, reports, videoParts: video.parts, video };
}

// ---------- 推薦切點與AI助手：只用逐字稿原句，不編造摘要 ----------
function shortCueText(text, max = 28) {
  const clean = cleanCueText(String(text || '')).replace(/\s+/g, '');
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
export function recommendCut(cues, duration = 0, options = {}) {
  const list = [...(cues || [])]
    .filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start && c.text?.trim())
    .sort((a, b) => a.start - b.start);
  if (list.length < 2) return null;
  const total = Math.max(Number(duration) || 0, ...list.map((c) => c.end));
  if (total < 120) return null;
  // 強制上下集兩段，平均附近找教學邏輯交界，不切句中
  const parts = planNaturalParts(total, {
    cues: list, silences: options.silences || [],
    targetSeconds: Math.max(60, total / 2),
    searchWindowSeconds: options.searchWindowSeconds || Math.max(60, total * 0.18),
  });
  if (parts.length < 2) return null;
  const cut = parts[0].end;
  const upper = list.filter((c) => c.end <= cut + 0.001);
  const lower = list.filter((c) => c.start >= cut - 0.001);
  if (!upper.length || !lower.length) return null;
  const lastUpper = upper[upper.length - 1];
  const firstLower = lower[0];
  const gap = Math.max(0, firstLower.start - lastUpper.end);
  const nextText = String(firstLower.text || '').trim();
  let reason = '上下集長度接近，切在完整句子後面';
  if (/^(例如|舉個例子|比如|像是)/.test(nextText)) reason = '上集講完概念，下集開始舉例子，教學邏輯最乾淨';
  else if (/^(那|另外|接下來|再來|首先|第二|第三|最後|所以接下來|我們再|換)/.test(nextText)) reason = '下一句換主題，切在主題交界';
  else if (gap >= 1.5) reason = `切點前有${gap.toFixed(1)}秒停頓，不會切斷句子`;
  return {
    cut, total,
    upperDuration: cut, lowerDuration: total - cut,
    upperCount: upper.length, lowerCount: lower.length,
    upperLastText: shortCueText(lastUpper.text),
    lowerFirstText: shortCueText(firstLower.text),
    upperSummary: `上集到「${shortCueText(lastUpper.text)}」`,
    lowerSummary: `下集從「${shortCueText(firstLower.text)}」開始`,
    reason, cutKind: parts[0].cutKind || 'boundary', gap,
  };
}
export function scanPageState(context = {}) {
  const tracks = context.tracks || {};
  const counts = {
    zh: tracks.zh?.cues?.length || tracks.zh?.length || context.zhCount || 0,
    en: tracks.en?.cues?.length || tracks.en?.length || context.enCount || 0,
    th: tracks.th?.cues?.length || tracks.th?.length || context.thCount || 0,
  };
  if (!counts.zh && context.cueCount) counts.zh = context.cueCount;
  const block = context.block || null;
  const hasVideo = Boolean(context.hasVideo);
  const hasSubs = counts.zh + counts.en + counts.th > 0;
  const missing = [];
  if (!block) missing.push('先選功能區塊');
  if ((block === 'slice' || block === 'subtitle') && !hasSubs) missing.push('放中英泰字幕，影片可不放');
  if (block === 'caption' && !hasVideo) missing.push('放影片');
  if ((block === 'ai' || block === 'generate') && !hasVideo) missing.push('放影片');
  if (block === 'both' && !hasVideo) missing.push('放影片');
  if (block === 'both' && !hasSubs) missing.push('放字幕');
  if (hasSubs && !counts.zh) missing.push('缺中文基準字幕，切點會比較不準');
  const ready = Boolean(block) && missing.filter((m) => !m.startsWith('缺中文')).length === 0;
  return {
    block, hasVideo, hasSubs, counts, missing, ready,
    recommendation: context.recommendation || null,
    error: context.error || '',
    busy: Boolean(context.busy),
    exportMode: context.exportMode || 'together',
    trimSilences: context.trimSilences !== false,
    fileName: context.fileName || '',
    duration: Number(context.duration) || 0,
    introEnabled: context.introEnabled !== false,
    hasIntroImage: Boolean(context.hasIntroImage),
    assets: {
      image: Boolean(context.assets?.image), music: Boolean(context.assets?.music),
      clips: Number(context.assets?.clips) || 0,
    },
    issueCount: Number(context.issueCount) || 0,
    chapterCount: Number(context.chapterCount) || 0,
    progress: context.progress || '',
    editorOpen: Boolean(context.editorOpen),
    tab: context.tab || '',
    lastTopic: context.lastTopic || '',
    history: Array.isArray(context.history) ? context.history.slice(-8) : [],
  };
}

// 威力導演MCP：網站本身不能控制使用者電腦上的本機程式，
// 要在裝有威力導演的Windows電腦另外安裝PowerDirector MCP server，
// 再由支援MCP的AI工具連過去，本站只產生可帶過去的指令檔
export function powerDirectorMcpGuide() {
  return [
    '先講清楚，網站不能直接控制妳電腦裡的威力導演，瀏覽器沒有權限碰本機程式',
    '想讓AI真的操作威力導演，要在裝有威力導演的那台Windows電腦另外安裝PowerDirector MCP server，社群版目前以Windows x64為主，安裝前先確認妳的威力導演版本與它支不支援',
    '裝好後在支援MCP的AI工具裡把這個server加進設定，啟動指令與路徑照該server的說明填，本站不亂給來路不明的安裝指令',
    '連上之後，把本站匯出的乾淨影片與SRT交給它，或直接下載下面的MCP指令檔貼給那個AI工具，照指令檔的規格匯入、對時間、輸出',
    '沒裝MCP也沒關係，用分開模式匯出乾淨MP4加SRT，自己匯入威力導演一樣能剪',
  ].join('\n');
}
export function powerDirectorMcpInstructionFile(options = {}) {
  const base = String(options.fileName || '影片').replace(/\.[^.]+$/, '') || '影片';
  const cut = Number(options.cut) > 0 ? formatClock(options.cut) : '用本站推薦切點';
  const mode = options.exportMode === 'separate' ? '分開模式，乾淨影片不燒字幕，SRT另外匯入' : '一起模式，字幕已燒進影片，不要再匯入SRT避免重複';
  const lines = [
    `# 威力導演MCP指令檔，${base}`,
    '',
    '這份檔案是給支援MCP的AI工具看的，請在已安裝PowerDirector MCP server的Windows電腦上執行',
    'AI字幕網站本身不能直接控制威力導演，以下步驟由MCP工具在該電腦上完成',
    '',
    '## 先確認',
    '- 確認威力導演已安裝，版本與PowerDirector MCP server支援的版本相符',
    '- 確認MCP server已啟動，AI工具能列出它提供的工具，列不出來就先停下回報，不要假裝已連上',
    '- 啟動指令與路徑照該server官方或專案說明填，範本如下，括號處換成實際值',
    '',
    '```json',
    '{',
    '  "mcpServers": {',
    '    "powerdirector": {',
    '      "command": "<MCP server執行檔或啟動指令>",',
    '      "args": ["<照server說明填的參數>"]',
    '    }',
    '  }',
    '}',
    '```',
    '',
    '## 要做的事',
    `1 匯入本站匯出的影片，規格MP4 H.264 1920×1080 29.97fps 8000Kbps，檔名以${base}開頭`,
    `2 匯出模式，${mode}`,
    '3 需要字幕軌時，從威力導演字幕工房匯入本站的SRT，UTF-8 with BOM，中文強制繁體',
    '4 VTT或ASS若該版本匯不進去，先回本站轉成SRT再匯入，ASS的樣式可能不會保留',
    `5 切上下集切點${cut}，中英泰照同一個切點，下集字幕時間從00:00開始`,
    '6 檢查第一句與最後一句字幕和聲音對齊，字幕不要閃爍，空檔短時上一句留到下一句',
    '7 輸出MP4 H.264 1920×1080 29.97fps 8000Kbps，有NVIDIA顯卡可用NVENC硬體編碼，立體聲',
    '8 輸出後回報實際完成的步驟與檔案路徑，沒做到的要明講，不要假裝完成',
    '',
    '## 邊界',
    '- 不要上傳到訊連雲端，除非使用者另外同意',
    '- 不要改字幕文字內容，發現疑似口誤或專有名詞問題先列出來問使用者',
    '- 免費工具優先，遇到要付費的步驟先停下說明',
  ];
  return { filename: `${base}-威力導演MCP指令檔.md`, text: '\ufeff' + lines.join('\n') + '\n' };
}

// ---------- 剪輯風格Skill：從參考字幕學到的風格檔案，可套用、可匯出帶走 ----------
// 來源是reference-model.json的統計與詞庫，不是大模型訓練，也不整包放原始字幕
function cueStyleStats(cues = []) {
  const texts = (cues || []).map((cue) => cleanCueText(String(cue?.text || '').replace(/\n+/g, ''))).filter(Boolean);
  const lengths = texts.map((text) => [...text].length);
  const total = lengths.reduce((sum, n) => sum + n, 0);
  const pct = (count) => texts.length ? Math.round(count / texts.length * 1000) / 10 : 0;
  return {
    cueCount: texts.length,
    avgChars: texts.length ? Math.round(total / texts.length * 100) / 100 : 0,
    pct8to14: pct(lengths.filter((n) => n >= 8 && n <= 14).length),
    pctOver15: pct(lengths.filter((n) => n > MAX_CHINESE_LINE_CHARS).length),
    over15Count: lengths.filter((n) => n > MAX_CHINESE_LINE_CHARS).length,
  };
}
export function editingStyleProfile(modelOrCues, maybeCues = []) {
  const model = Array.isArray(modelOrCues) ? referenceModel : (modelOrCues || referenceModel);
  const cues = Array.isArray(modelOrCues) ? modelOrCues : maybeCues;
  const meta = model?.meta || {};
  const seg = model?.segmentation || {};
  const glossary = [...(model?.glossary || [])]
    .filter((g) => g?.term)
    .sort((a, b) => (b.freq || 0) - (a.freq || 0));
  return {
    name: '參考字幕剪輯風格',
    skillName: 'ai-subtitle-editing-style',
    learned: Boolean(model?.meta?.zhCues),
    source: {
      zhFiles: meta.zhFiles || 0, enFiles: meta.enFiles || 0, thFiles: meta.thFiles || 0,
      zhCues: meta.zhCues || 0, pairedZhFiles: meta.pairedZhFiles || 0,
      note: meta.note || '統計邊界模型加詞庫與翻譯記憶，不是大模型訓練',
    },
    segmentation: {
      targetChars: seg.targetChars || 10,
      preferredMin: seg.preferredMin || 8,
      preferredMax: seg.preferredMax || 14,
      maxChars: seg.maxChars || MAX_CHINESE_LINE_CHARS,
      avgChars: meta.avgCueChars || 9.85,
      medianChars: meta.medianCueChars || 10,
      pct8to14: meta.pct8to14 || 61.1,
      pctOver15: meta.pctOver15 || 6.1,
      commonStarts: (seg.commonStarts || []).slice(0, 12),
    },
    filler: {
      deleteWords: [...DEFAULT_DELETE_WORDS],
      keepCompounds: ['好多', '好像', '好看', '好好學習', '好不好', '好嗎', '好了'],
      rule: '只刪單獨出現的贅詞，詞組裡的字不刪',
    },
    pacing: {
      trimGapSeconds: AI_EDIT_GAP_SECONDS,
      keepPaddingSeconds: AI_EDIT_KEEP_PADDING_SECONDS,
      displayBridgeGapSeconds: DISPLAY_BRIDGE_GAP_SECONDS,
      displayMinSeconds: DISPLAY_MIN_SECONDS,
      rule: '長停頓剪中間、兩邊各留0.3秒，短空檔上一句留到下一句出現，字幕不閃爍',
    },
    cut: {
      maxPartSeconds: PART_TARGET_SECONDS,
      rule: '超過10分鐘平均分段不留短尾巴，切點優先教學邏輯與主題交界，其次句尾與靜音，不切句中，中英泰照同一個切點',
    },
    text: {
      traditionalOnly: true,
      noPeriod: true,
      burnNoPunctuation: true,
      rule: '全部強制繁體、不用句號，燒字幕預設無標點，英文與數字前後不加空格',
    },
    glossary: glossary.slice(0, 20),
    glossaryCount: glossary.length,
    corrections: (model?.corrections || []).slice(0, 17),
    translationMemoryCount: (model?.translationMemory || []).length,
    alignedRule: '中英泰已對齊的字幕不合併不重切，維持同句數同時間，中文長句匯出時逐行斷到15字內',
    exportSpec: { ...EXPORT_VIDEO_SPEC },
    current: cueStyleStats(cues),
  };
}
export function editingStyleSummary(profile = editingStyleProfile()) {
  const p = profile?.segmentation ? profile : editingStyleProfile(profile);
  const lines = [
    p.learned
      ? `從${p.source.zhFiles}份中文、${p.source.enFiles}份英文、${p.source.thFiles}份泰文字幕學到，共${p.source.zhCues}句中文`
      : '參考模型載入中，先用內建規則',
    `斷句約${p.segmentation.targetChars}字一句，優先${p.segmentation.preferredMin}到${p.segmentation.preferredMax}字，最多${p.segmentation.maxChars}字，參考字幕平均${p.segmentation.avgChars}字`,
    `去贅詞只刪單獨的${p.filler.deleteWords.join('、')}，${p.filler.keepCompounds.slice(0, 3).join('、')}不刪`,
    p.pacing.rule,
    p.cut.rule,
    `詞庫${p.glossaryCount}個專有名詞，翻譯記憶${p.translationMemoryCount}句，同音修正只提醒不自動改`,
  ];
  if (p.current.cueCount) {
    lines.push(`目前字幕${p.current.cueCount}句，平均${p.current.avgChars}字，${p.current.pct8to14}%落在8到14字，超過15字${p.current.over15Count}句`);
  }
  return lines;
}
export function applyEditingStyle(cues, glossary = [], rules = DEFAULT_USER_RULES, options = {}) {
  const before = (cues || []).map((cue) => ({ ...cue, text: cleanCueText(String(cue.text || '').replace(/\n+/g, '')) })).filter((cue) => cue.text);
  const profile = editingStyleProfile(options.model || null, before);
  const aligned = !options.force && before.some((cue) => cue.translations && Object.values(cue.translations).some(Boolean));
  const plan = userRulesPreview(before, rules, glossary);
  let next;
  if (aligned) {
    const afterById = new Map(plan.items.map((item) => [item.cueId, item.after]));
    next = before.map((cue) => {
      const text = afterById.get(cue.id) || cue.text;
      if (text === cue.text) return cue;
      const translationStatus = { ...(cue.translationStatus || {}) };
      for (const lang of Object.keys(cue.translations || {})) if (cue.translations[lang]) translationStatus[lang] = 'stale';
      return { ...cue, text, translationStatus };
    }).filter((cue) => cue.text);
    next = segmentLongCues(next, glossary, { preserveAligned: true });
  } else {
    next = naturalSegmentCues(applyUserRules(before, plan), glossary, { force: true });
  }
  const stats = cueStyleStats(next);
  return {
    cues: next,
    profile: { ...profile, current: stats },
    beforeCount: before.length,
    afterCount: next.length,
    deletedCount: plan.deletedCount,
    replacedCount: plan.replacedCount,
    changedCount: plan.sentenceCount,
    alignedPreserved: aligned,
    avgChars: stats.avgChars,
    over15Count: stats.over15Count,
    summary: aligned
      ? `已套用剪輯風格，保留中英泰對齊不重切，共${next.length}句，改${plan.sentenceCount}句，刪贅詞${plan.deletedCount}個，改中文的句子已標待重翻，可按復原還原`
      : `已套用剪輯風格，${before.length}句變${next.length}句，平均${stats.avgChars}字，改${plan.sentenceCount}句，刪贅詞${plan.deletedCount}個，可按復原還原`,
  };
}
export function editingStyleSkillMarkdown(profileOrModel = null, options = {}) {
  const p = profileOrModel?.segmentation ? profileOrModel : editingStyleProfile(profileOrModel, options.cues || []);
  const glossaryLines = p.glossary.length
    ? p.glossary.map((g) => `| ${g.term} | ${g.en || ''} | ${g.th || ''} |`)
    : ['| （詞庫載入後補上） |  |  |'];
  const correctionLines = p.corrections.length
    ? p.corrections.map((c) => `- 聽到「${c.from}」先列確認清單，建議寫法「${c.to}」，不要自動改老師原話`)
    : ['- 疑似同音聽錯只列確認清單，不自動改老師原話'];
  const lines = [
    '---',
    `name: ${p.skillName}`,
    'description: 照參考字幕學到的風格剪教學影片與上字幕，含自然斷句、排除法去贅詞、專有名詞詞庫、中英泰對照切上下集與匯出規格',
    '---',
    '',
    `# ${p.name}`,
    '',
    p.learned
      ? `這份風格從${p.source.zhFiles}份中文、${p.source.enFiles}份英文、${p.source.thFiles}份泰文參考字幕統計學到，中文共${p.source.zhCues}句，其中${p.source.pairedZhFiles}份有英泰配對`
      : '這份風格先用內建規則，參考模型載入後數字會更新',
    '它是統計邊界模型加詞庫與翻譯記憶，不是大模型訓練，不要宣稱訓練了完整模型',
    '',
    '## 工作流程',
    '1 先看素材與既有字幕，分清中文基準、英文、泰文與影片，不要把不同影片的字幕混在一起',
    '2 有字幕先套用本風格整理，沒有字幕才做語音辨識，辨識結果一律轉繁體再校對',
    '3 自然斷句、排除法去贅詞、標專有名詞與疑似口誤，疑似問題集中列確認清單給人決定',
    '4 需要切上下集時先推薦切點與理由，教學邏輯優先，確認後中英泰照同一個切點切，影片與字幕一起處理',
    '5 匯出前驗收句數、時間遞增不重疊、繁體、斷句長度與第一句最後一句對齊，再交付成品與SRT',
    '',
    '## 斷句',
    `- 約${p.segmentation.targetChars}字一句，優先${p.segmentation.preferredMin}到${p.segmentation.preferredMax}字，最多${p.segmentation.maxChars}字，參考字幕平均${p.segmentation.avgChars}字、中位數${p.segmentation.medianChars}字、${p.segmentation.pct8to14}%落在8到14字`,
    '- 先把碎句接成完整語意再重切，斷點優先標點、轉折詞前、主詞前與完整詞組後，不切開專有名詞、數字單位與的字片語',
    p.segmentation.commonStarts.length ? `- 常見句首有${p.segmentation.commonStarts.join('、')}，接下來這類開場詞可以獨立成句` : '- 接下來這類開場詞可以獨立成句',
    `- ${p.alignedRule}`,
    '- 重切後時間依原字幕字元位置比例分配，總起訖不變、不重疊，空檔不亂填滿',
    '',
    '## 去贅詞與文字',
    `- 預設刪除詞，${p.filler.deleteWords.join('、')}`,
    `- ${p.filler.rule}，例如單獨的好刪，${p.filler.keepCompounds.join('、')}不刪`,
    `- ${p.text.rule}`,
    '- 使用者自己決定要刪什麼與替換什麼，詞庫專有名詞整段保護，套用前能預覽、套用後能復原',
    '',
    '## 剪片節奏與切段',
    `- ${p.pacing.rule}`,
    `- ${p.cut.rule}`,
    '- 片頭片尾各2.5秒，標題照詞組斷行不被切掉，可加品牌、Logo、背景音樂與額外片段，AI生圖失敗就老實改用字卡不假裝成功',
    '',
    '## 專有名詞與修正',
    `- 詞庫共${p.glossaryCount}個詞，翻譯前保護專有名詞、數字、年份、單位與英文專名，翻譯記憶${p.translationMemoryCount}句先查精確命中`,
    '',
    '| 中文 | 英文 | 泰文 |',
    '|---|---|---|',
    ...glossaryLines,
    '',
    ...correctionLines,
    '',
    '## 翻譯與匯出',
    '- 中英、中泰逐句對照，中文上譯文下，中文改了就標待重翻，不冒充已翻譯',
    '- SRT用UTF-8 with BOM，檔名帶原影片名，一起模式字幕燒進影片另附SRT，分開模式乾淨影片與SRT分開下載',
    `- 影片規格MP4 H.264 ${p.exportSpec.width}×${p.exportSpec.height} ${p.exportSpec.fps}fps ${Math.round(p.exportSpec.videoBitsPerSecond / 1000)}Kbps，瀏覽器不支援時才改WebM並明講`,
    '- 威力導演優先匯入SRT，VTT與ASS匯不進去就回本站轉SRT，一起模式不要再匯SRT避免疊兩層',
    '',
    '## 邊界',
    '- 只用免費工具，遇到付費步驟先停下說明，不綁卡不偷偷變付費',
    '- 不偽造日期、會議、回饋、數據與成效，示意資料要標示，沒實測不宣稱已驗證或100%準確',
    '- 老師口誤只標記提醒，改字幕不能修正原影片聲音，專有名詞講錯也要分清AI聽錯與老師口誤',
    '- 網站不能直接控制使用者電腦裡的威力導演，要AI操作需另外安裝PowerDirector MCP server',
  ];
  return { filename: '剪輯風格-skill.md', text: '\ufeff' + lines.join('\n') + '\n' };
}


export const ASSISTANT_TOPICS = [
  'split', 'ai-edit', 'asr', 'translation', 'intro', 'assets', 'export',
  'sync', 'proof', 'issues', 'chapters', 'style', 'powerdirector',
  'powerdirector-mcp', 'troubleshoot', 'privacy', 'layout',
];

export function assistantReply(question, cues, duration = 0, context = {}) {
  const q = String(question || '').trim();
  const state = scanPageState(context);
  const rec = state.recommendation || recommendCut(cues, duration, context);
  const totalDur = Math.max(Number(duration) || 0, state.duration, rec?.total || 0);
  const isSlice = ['slice', 'subtitle', 'both'].includes(state.block);
  const blockName = isSlice ? '切片' : state.block ? '上字幕' : '還沒選入口';
  const cutShort = rec ? `推薦切${formatClock(rec.cut)}` : '';
  const reply = (text, action, topic, actions = [], extra = {}) => ({
    text, action, topic: topic || action, recommendation: rec, state,
    actions: actions.slice(0, 4), needsCloud: false, ...extra,
  });
  const ask = (label, questionText) => ({ id: 'ask', label, q: questionText });
  const missingActions = () => {
    const a = [];
    if (!state.block) a.push({ id: 'block-caption', label: '上字幕' }, { id: 'block-slice', label: '切片' });
    if (state.missing.some((m) => m.includes('字幕'))) a.push({ id: 'pick-subs', label: '選字幕' });
    if (state.missing.some((m) => m.includes('影片'))) a.push({ id: 'pick-video', label: '選影片' });
    if (state.ready) a.push({ id: 'finish', label: '直接完成' });
    return a;
  };
  const cutActions = () => [...(rec ? [{ id: 'use-cut', label: `用${formatClock(rec.cut)}切點`, cut: rec.cut }] : []), { id: 'edit-cut', label: '自己改時間' }];
  const openTab = (tab, label) => ({ id: 'open-editor', tab, label });
  const stateBits = () => {
    const bits = [blockName, state.hasVideo ? `影片已放${state.fileName ? `，${state.fileName}` : ''}` : '沒影片',
      `中${state.counts.zh}／英${state.counts.en}／泰${state.counts.th}句`,
      state.exportMode === 'separate' ? '分開模式' : '一起模式',
      state.trimSilences ? '剪停頓開' : '剪停頓關',
      state.introEnabled ? '片頭片尾開' : '片頭片尾關'];
    if (state.issueCount) bits.push(`確認清單${state.issueCount}項`);
    return bits;
  };
  const nextStep = () => state.busy ? '正在處理，先等它跑完，進度看上方'
    : state.missing.length ? `下一步先${state.missing[0]}`
      : isSlice ? '下一步看推薦切點，沒問題就按完成上下集'
        : '下一步按完成上字幕，或先進編輯檢查字幕';

  if (!q) return reply('妳打字問我就好，例如切哪裡好、片頭怎麼加、威力導演怎麼接', 'empty', 'help',
    [ask('有哪些功能', '有哪些功能'), ask('怎麼操作', '怎麼操作')]);

  // 明確指令，切在某個時間
  const cutMatch = q.match(/(?:切在|切點改|改切|設切點|切成上下集在)\s*(\d{1,2})[:：](\d{2})/)
    || q.match(/(?:切在|切點改|改切|設切點)\s*(\d{1,3})\s*分\s*(\d{1,2})\s*秒/);
  if (cutMatch) {
    const cut = Number(cutMatch[1]) * 60 + Number(cutMatch[2]);
    if (totalDur && (cut < 20 || cut > totalDur - 20)) {
      return reply(`切${formatClock(cut)}太靠邊了，上集或下集會短到不像一集，建議切在中段${rec ? `，我推薦${formatClock(rec.cut)}` : ''}`, 'cut-out-of-range', 'split', cutActions());
    }
    return reply(`好，切點改成${formatClock(cut)}，中英泰照這個切，下集從00:00開始`, 'set-cut', 'split',
      [{ id: 'use-cut', label: `用${formatClock(cut)}切點`, cut }, { id: 'finish', label: '切並完成' }, ...cutActions()]);
  }
  if (/不要剪停頓|保留停頓|別剪停頓|剪停頓關|關掉剪停頓/.test(q)) return reply('好，停頓全部保留，不剪，我已經幫妳關掉了', 'trim-off', 'ai-edit', [{ id: 'trim-on', label: '還是剪停頓' }, ask('AI剪片會剪什麼', 'AI剪片會剪什麼')]);
  if (/剪停頓|剪掉停頓|去停頓|打開剪停頓/.test(q) && !/什麼|怎麼|會不會|嗎/.test(q)) return reply('好，長停頓會剪掉，兩邊各留0.3秒，我已經幫妳打開了', 'trim-on', 'ai-edit', [{ id: 'trim-off', label: '不要剪停頓' }]);
  if (/(改|用|切換|設).{0,3}分開模式|影片字幕分開|不要燒字幕|乾淨版/.test(q)) return reply('好，改分開模式，影片是乾淨版不燒字幕，SRT另外下載，我已經切換了', 'separate', 'export', [{ id: 'together', label: '改回燒進影片' }, ask('威力導演怎麼匯入', '威力導演怎麼匯入')]);
  if (/(改|用|切換|設).{0,3}一起模式|燒進影片|字幕燒進去/.test(q) && !/什麼|怎麼|嗎/.test(q)) return reply('好，改一起模式，字幕燒進影片，另附SRT，我已經切換了', 'together', 'export', [{ id: 'separate', label: '改成分開模式' }]);
  if (/不要片頭|關掉片頭|片頭關|不用片尾/.test(q)) return reply('好，片頭片尾關掉了，匯出直接從影片開始', 'intro-off', 'intro', [{ id: 'intro-on', label: '還是加片頭' }, openTab('material', '去素材看片頭')]);
  if (/加片頭|打開片頭|片頭開/.test(q) && !/怎麼|什麼|嗎/.test(q)) return reply('好，片頭片尾打開了，每段開頭2.5秒片頭、結尾2.5秒片尾，標題在素材區可改', 'intro-on', 'intro', [{ id: 'ai-intro', label: 'AI產生片頭' }, { id: 'preview-intro', label: '預覽片頭' }]);

  // 威力導演MCP與直接控制
  if (/mcp|直接控制|操控威力|控制威力|連接威力|串接威力|幫我操作威力/i.test(q)) {
    return reply(powerDirectorMcpGuide(), 'powerdirector-mcp', 'powerdirector-mcp',
      [{ id: 'pd-mcp-download', label: '下載MCP指令檔' }, openTab('export', '去匯出看MCP區'), ask('不用MCP怎麼匯入', '威力導演怎麼匯入SRT')]);
  }
  // 威力導演一般匯入與規格
  if (/威力|powerdirector|訊連/i.test(q)) {
    const lines = [
      '接威力導演最穩的是SRT，先在本站用分開模式匯出乾淨MP4加SRT',
      '1在威力導演匯入MP4拖到時間軸，2到字幕工房匯入SRT，UTF-8 with BOM不會亂碼、中文是繁體，3檢查第一句和最後一句有沒有對齊，4在字幕工房改字體大小位置',
      'VTT和ASS本站也能匯出，但威力導演版本不一定吃，匯不進去就回本站轉SRT，ASS的樣式可能不會保留',
      '本站影片規格是MP4 H.264 1920×1080 29.97fps 8000Kbps，跟妳威力導演的輸出設定一樣，網站沒辦法直接用NVENC，會用瀏覽器硬體編碼盡量接近，威力導演輸出時再選NVENC就好',
      '一起模式字幕已經燒進影片，就不要再匯入SRT，不然會疊兩層字幕',
      '網站不能直接控制威力導演，想讓AI操作它要在Windows電腦另外裝PowerDirector MCP server，問我MCP我再細講',
    ];
    return reply(lines.join('\n'), 'powerdirector', 'powerdirector',
      [{ id: 'separate', label: '改分開模式' }, { id: 'export-srt', label: '下載中文SRT' }, ask('MCP怎麼裝', '威力導演MCP怎麼裝')]);
  }

  // 疑難排解
  if (/亂碼/.test(q)) return reply('本站SRT是UTF-8 with BOM，威力導演和摩課師平台讀不會亂碼，中文強制繁體\n如果妳手上的檔打開是亂碼，多半是舊檔編碼不同，把它匯入本站再匯出一次SRT就好', 'troubleshoot', 'troubleshoot',
    [{ id: 'pick-subs', label: '選字幕' }, { id: 'export-srt', label: '下載中文SRT' }]);
  if (/簡體|繁體/.test(q) && /出現|變|怎麼|為什麼|保證|會不會|嗎/.test(q)) return reply('輸出不會是簡體，辨識、匯入、預覽、燒字幕和SRT、VTT、ASS、TXT匯出前都強制轉繁體\n如果畫面上看到簡體，先重新整理再看，還在就把那句貼給我，我幫妳看是哪一步漏的', 'troubleshoot', 'troubleshoot', [openTab('proof', '去字幕檢查')]);
  if (/閃爍|一閃|閃來閃去|跳來跳去/.test(q)) return reply('字幕不會閃，兩句空檔很短時上一句會留到下一句出現才換，短句至少顯示0.8秒，大空檔才留白\n預覽和燒進影片用同一套規則，SRT本身的時間不會被改', 'troubleshoot', 'style', [openTab('export', '去匯出看樣式')]);
  if (/沒聲音|沒有聲音|靜音了|聲音不見/.test(q)) return reply('先分清楚是哪個沒聲音\n預覽沒聲音，先看影片本身有沒有音軌、瀏覽器有沒有靜音\n匯出影片沒聲音，多半是瀏覽器錄製時原音沒接上，重新匯出一次，匯出時不要切換分頁\n分開模式的乾淨影片一樣有原聲音，只有字幕另外給', 'troubleshoot', 'troubleshoot', [ask('匯出規格是什麼', '匯出規格是什麼')]);
  if (/黑屏|黑畫面|影片不顯示|看不到影片|預覽空白/.test(q)) return reply('預覽黑屏通常是影片編碼瀏覽器不支援，例如某些HEVC或特殊封裝\n先確認檔案能用播放器打開，再試著換一支MP4 H.264的影片，或先只放字幕切上下集，字幕功能不用影片也能跑', 'troubleshoot', 'troubleshoot',
    [{ id: 'pick-video', label: '換一支影片' }, { id: 'block-slice', label: '只切字幕' }]);
  if (/匯出失敗|下載失敗|匯不出|變成webm|為什麼是webm|不是mp4/i.test(q)) return reply('匯出規格預設MP4 H.264 1920×1080 29.97fps 8000Kbps\n瀏覽器不支援MP4 H.264錄製時會改WebM，介面會註明，不是妳操作錯，換Chrome或Edge通常就能出MP4\n匯出是即時錄製，時間約等於剪後影片長度，錄的時候不要切分頁、不要讓電腦睡著', 'troubleshoot', 'export', [openTab('export', '去匯出')]);
  if (/下載沒反應|沒下載|被擋|只下載一個|少了幾個檔/.test(q)) return reply('一次下載多個檔時，瀏覽器可能會擋下後面的，先允許這個網站多檔下載\n中英泰上下集共6個SRT，少了就再按一次完成，已經下好的不用刪', 'troubleshoot', 'troubleshoot', [{ id: 'finish', label: '再完成一次' }]);
  if (/額度|免費額度|用完了|要付費|會扣錢|收費/.test(q)) return reply('整站只用免費額度，不綁卡、不會自動扣款\n雲端免費額度用完會停下來並改用本機處理，隔天重置，片頭生圖沒額度就改用暗色剪輯室背景，不假裝生圖成功', 'privacy', 'privacy', [ask('雲端會上傳什麼', '雲端會上傳什麼')]);
  if (/很慢|太慢|要等多久|卡住|沒反應|跑很久/.test(q)) {
    const bits = state.busy ? `現在正在處理${state.progress ? `，${state.progress}` : ''}，先不要重按` : '現在沒有在處理';
    return reply(`${bits}\n長影片會分段辨識並顯示進度，雲端優先、失敗退回本機，本機第一次要下載模型會比較久\n匯出影片是即時錄製，約等於影片長度，這段時間不要切分頁`, 'troubleshoot', 'troubleshoot',
      [{ id: 'ask-status', label: '現在怎麼了' }]);
  }
  if (/連結|網址/.test(q) && /下載|抓|轉|剪|放/.test(q)) return reply('貼連結抓影片這條路走不通，網站抓不到也容易被擋，我不會假裝能下載\n把影片檔下載好再上傳，或只上傳字幕檔，我一樣能切上下集和對照中英泰', 'troubleshoot', 'troubleshoot',
    [{ id: 'pick-video', label: '選影片' }, { id: 'pick-subs', label: '選字幕' }]);

  // 字幕切上下集與對照分段
  if (/切哪|切點|上下集|幫我切|自然分段|對照分段|中英泰.*切|切.*中英泰/.test(q)) {
    if (!rec) return reply(state.hasSubs
      ? '這份字幕太短或還沒載入完整，我判斷不出自然切點，放完整中文版我再幫妳找主題交界'
      : '先放中文字幕，我看內容幫妳找主題交界，英文泰文一起放會照同一個切點切，影片可不放',
    'need-subs', 'split', [{ id: 'pick-subs', label: '選字幕' }, { id: 'block-slice', label: '選切片' }]);
    return reply(`切${formatClock(rec.cut)}最好，${rec.reason}，${rec.upperSummary}，${rec.lowerSummary}，上集${formatClock(rec.upperDuration)}、下集${formatClock(rec.lowerDuration)}\n中英泰照同一個切點，跨切點的句子整句移到最近句界，下集時間全部減切點、從00:00開始，一次匯出中英泰各上下集共6個SRT${state.hasVideo ? '，影片也會照切點切成上下集' : '，沒放影片就只切字幕'}`,
    'recommend-cut', 'split', [...cutActions(), { id: 'finish', label: '用這個切並完成' }]);
  }
  if (/為什麼切|切點怎麼判斷|怎麼決定切|平均切|切一半/.test(q)) return reply('切點先看教學邏輯，講完概念、下一句開始舉例，或換主題的地方優先，再看上下集長度接近，不切在句子中間\n所以12分鐘的教學影片會切約6加6，不會切成10分鐘加2分鐘尾巴，妳不喜歡推薦的也可以自己改時間，例如直接跟我說切在05:34', 'split-why', 'split', cutActions());

  // AI剪片與完成一部片
  if (/ai剪片|完成一部片|自動剪|剪停頓|去贅詞|贅詞|口頭禪/i.test(q)) {
    return reply(`AI剪片會先給妳看計畫再匯出，切點、剪掉幾段停頓共幾秒、贅詞句幾句、每段長度與驗收結果都先列出來\n長停頓超過1.5秒剪中間、兩邊各留0.3秒，現在剪停頓是${state.trimSilences ? '開的' : '關的'}，贅詞句不顯示，字幕依剪後時間重排\n完成一部片是一鍵跑完，辨識繁體字幕、自然斷句去贅詞、AI剪片、加片頭片尾、燒字幕或分開匯出、自動驗收、下載成品與SRT`,
    'ai-edit', 'ai-edit', [{ id: 'ai-edit', label: '看AI剪片計畫' }, state.trimSilences ? { id: 'trim-off', label: '不要剪停頓' } : { id: 'trim-on', label: '剪停頓' }, openTab('material', '去素材')]);
  }
  // 語音辨識與產生字幕
  if (/辨識|產生字幕|自動字幕|語音轉|轉字幕|聽寫|準確率|準不準|會不會錯/.test(q)) {
    return reply(`放影片就能AI產生繁體字幕，雲端大模型優先，失敗或額度用完自動退回本機準確版，長影片分段跑並顯示進度，中斷後保留已完成段落可繼續\n準確率乾淨錄音接近威力導演，但專有名詞和人名最容易聽錯，所以有詞庫先放正確寫法，確認清單會把疑似錯誤集中列出來給妳改，我不會保證100%正確${state.hasVideo ? '\n妳的影片已經放好了，可以直接完成上字幕' : ''}`,
    'asr', 'asr', missingActions().length ? missingActions() : [{ id: 'finish', label: '完成上字幕' }]);
  }
  // 翻譯
  if (/翻譯|英文版|泰文版|中英|中泰|雙語/.test(q)) {
    return reply(`可以做中英和中泰雙語，不用影片，匯入中文SRT或TXT就能逐句翻譯並保留原時間軸\n校對區同一句下面就是英文和泰文，譯文可直接改，中文改了會標待重翻，匯出中文SRT、中英SRT、中泰SRT，雙語中文在上譯文在下\n翻譯前會保護詞庫專有名詞、數字和年份，譯完逐句檢查數字、否定詞和漏譯，有問題的列入待確認清單，但不保證100%正確，專有名詞還是要妳看一眼\n現在中${state.counts.zh}句、英${state.counts.en}句、泰${state.counts.th}句`,
    'translation', 'translation', [{ id: 'translate', label: '產生翻譯' }, openTab('proof', '去字幕看譯文'), ask('切上下集英文也切嗎', '切上下集英文泰文也一起切嗎')]);
  }
  // 片頭片尾與封面
  if (/片頭|片尾|封面|品牌|logo動畫|生圖/i.test(q)) {
    return reply(`片頭片尾每段各2.5秒，Logo動畫加全屏暗色剪輯室背景，標題、副標、片尾和品牌名都能改，也能關掉，SRT時間會自動位移片頭秒數\n按AI產生片頭片尾會先想標題再試雲端生圖當背景，標題由字卡疊上去避免AI亂字，沒額度或雲端沒回應就用暗色剪輯室，不假裝生圖成功${state.hasIntroImage ? '，妳現在已經有AI生圖背景了' : ''}\n自己上傳Logo圖片會用妳的當標誌，封面可下載1280×720的PNG`,
    'intro', 'intro', [{ id: 'ai-intro', label: 'AI產生片頭' }, { id: 'preview-intro', label: '預覽片頭' }, { id: 'thumbnail', label: '下載封面' }, openTab('material', '去素材')]);
  }
  // 素材
  if (/素材|背景音樂|配樂|加圖片|加影片片段|浮水印/.test(q)) {
    const have = [state.assets.image ? '圖片或Logo已加' : '', state.assets.music ? '背景音樂已加' : '', state.assets.clips ? `額外片段${state.assets.clips}支` : ''].filter(Boolean).join('、');
    return reply(`素材在編輯的素材區加，圖片或Logo可選四角位置和大小，預覽與匯出都會疊上，背景音樂會混音、音量可調、自動循環，額外影片片段接在主片後、片尾前依序播${have ? `\n現在${have}` : '\n現在還沒加素材'}`,
    'assets', 'assets', [openTab('material', '去素材加東西')]);
  }
  // 同步
  if (/同步|對不上|時間不對|字幕太快|字幕太慢|提前|延後|平移/.test(q)) {
    return reply('字幕整體早或晚，在匯出區更多裡的「字幕同步」填平移秒數套用，正數延後、負數提前，可復原\n也可以按「自動對齊聲音」，用影片聲音能量估計要移幾秒並顯示信心，不對就復原再手動微調\n如果前面對、後面越差越多，那是影格率或版本不同，單靠平移修不好，要回原影片對照',
    'sync', 'sync', [{ id: 'sync-auto', label: '自動對齊聲音' }, openTab('export', '去匯出調同步')]);
  }
  // 匯出格式與規格與模式
  if (/匯出|下載|格式|srt|vtt|ass|txt|mp4|規格|解析度|畫質/i.test(q)) {
    return reply(`匯出模式現在是${state.exportMode === 'separate' ? '分開模式，乾淨影片加SRT分開下載' : '一起模式，字幕燒進影片另附SRT'}，整支和每段都照這個模式\n影片MP4 H.264 1920×1080 29.97fps 8000Kbps，瀏覽器不支援時改WebM並註明，網站不能直接用NVENC\n字幕可匯出SRT、VTT、ASS、TXT和中英、中泰雙語SRT，全部UTF-8 with BOM、強制繁體，匯入也吃SRT、VTT、ASS、SSA、TXT`,
    'export', 'export', [openTab('export', '去匯出'), { id: 'export-srt', label: '下載中文SRT' }, ask('威力導演怎麼匯入', '威力導演怎麼匯入SRT')]);
  }
  if (/分開模式|一起模式|燒字幕|燒進|乾淨影片/.test(q)) {
    return reply('一起模式是字幕燒進影片、另附SRT，適合直接上傳平台\n分開模式是乾淨影片完全不燒字幕、SRT另外下載，適合再進威力導演或摩課師平台掛字幕\n跟我說改分開模式或改一起模式，我直接幫妳切換',
    'export-mode', 'export', [{ id: 'separate', label: '影片字幕分開' }, { id: 'together', label: '字幕燒進影片' }]);
  }
  // 剪輯風格Skill
  if (/剪輯風格|風格skill|風格Skill|skill|Skill/.test(q)) {
    const profile = editingStyleProfile(cues);
    return reply(`剪輯風格在素材面板裡，${editingStyleSummary(profile).slice(0, 3).join('，')}\n按套用風格會照這個節奏斷句與去贅詞並可復原，按下載Skill可以把整份風格帶去給其他AI用`,
    'style-profile', 'style', [{ id: 'apply-style', label: '套用風格' }, { id: 'download-skill', label: '下載Skill' }, openTab('material', '去素材看風格卡')]);
  }
  // 字幕樣式
  if (/樣式|字體|字大小|字幕顏色|字幕位置|無標點|標點/.test(q)) {
    return reply('字幕樣式在匯出區更多裡，預設有乾淨白字和字幕黃兩種，字大小、位置上中下、顏色白黃黑都能改，無標點預設勾選\n預覽、燒進影片和ASS匯出共用同一套，改了馬上看得到，字幕不會閃爍或彈跳',
    'style', 'style', [openTab('export', '去匯出改樣式')]);
  }
  // 校對編輯
  if (/改字|校對|逐字稿|自然斷句|斷句|搜尋取代|復原|還原|新增一句|拖.*時間|時間軸/.test(q)) {
    return reply('進編輯後右邊就是逐字稿，改字像改稿一樣直接改，點哪句影片就跳到哪裡，中英泰在同一句下面\n自然斷句會照語意詞組切、一行不超過15字並自動對齊時間，不改字不刪字\n時間軸在底部，拖字幕塊移動、拖兩邊改起訖，不會和前後句重疊，改錯可復原，也可還原原稿，逐字稿視圖能切成段落閱讀',
    'proof', 'proof', [{ id: 'natural', label: '自然斷句' }, openTab('proof', '去字幕編輯')]);
  }
  // 確認清單、詞庫、規則
  if (/確認清單|口誤|專有名詞|詞庫|刪除詞|替換|記住修正|錯字/.test(q)) {
    return reply(`確認清單集中列疑似專有名詞錯誤、疑似老師口誤、贅詞重複長停頓、空檔和數字標點問題，每項有時間、原句和建議，妳決定保留原話、改成建議或需老師確認，AI不會自己改掉老師的話${state.issueCount ? `，現在清單有${state.issueCount}項` : ''}\n詞庫一行一個專有名詞，辨識和翻譯都會保護，刪除詞和替換規則由妳自己定，單字刪除詞用排除法只刪單獨出現的，單獨的好會刪、好多和好像這種詞組不刪，預覽看過確認才套用，改字時按記住修正，下一支會自動套用`,
    'issues', 'issues', [{ id: 'issues', label: '產生確認清單' }, openTab('review', '去確認')]);
  }
  // 章節摘要
  if (/章節|摘要|重點整理/.test(q)) {
    return reply('章節和摘要在確認區更多裡，摘要只抽逐字稿原句與章節名整理，不編造沒講過的內容，章節可匯出成文字檔',
    'chapters', 'chapters', [{ id: 'chapters', label: '產生章節' }, { id: 'summary', label: '產生摘要' }, openTab('review', '去確認')]);
  }
  // 隱私與雲端
  if (/隱私|上傳|雲端|本機|資料.*哪|安全/.test(q)) {
    return reply('首頁和辨識區會顯示目前用雲端免費辨識還是本機辨識，用雲端時只把音訊片段送到免費雲端處理，影片不會被本站保存，雲端沒回應或額度用完就改本機辨識，狀態會跟著改\n只切字幕、改字幕、匯出SRT這些都在妳的瀏覽器裡完成，詞庫和規則存在瀏覽器，不用註冊帳號',
    'privacy', 'privacy', [ask('額度用完怎麼辦', '免費額度用完怎麼辦')]);
  }
  // 版面與編輯入口
  if (/編輯在哪|怎麼進編輯|版面|介面|拖.*寬|分隔線|重設版面|手機/.test(q)) {
    return reply('首頁只有上字幕和切片兩個入口，進階功能點右上「編輯」，左邊素材、中間預覽、右邊逐字稿、底部多軌時間軸\n預覽和逐字稿之間的分隔線可左右拖，時間軸上緣可上下拖，版面會記住，時間軸右上有重設版面，手機改上下排、底部切換素材字幕確認匯出',
    'layout', 'layout', [openTab('material', '打開編輯')]);
  }

  // 追問上一題
  if (/^(那)?(英文|泰文|中文)(呢|版呢)?[?？!！\s]*$/.test(q) && state.lastTopic) {
    const lang = q.includes('英') ? '英文' : q.includes('泰') ? '泰文' : '中文';
    if (['split', 'translation'].includes(state.lastTopic)) {
      return reply(`${lang}也照同一個切點切，下集從00:00開始，句數現在是${lang === '英文' ? state.counts.en : lang === '泰文' ? state.counts.th : state.counts.zh}句，沒放${lang}檔也可以先產生翻譯再切`, 'followup', state.lastTopic,
        [{ id: 'translate', label: '產生翻譯' }, ...cutActions()]);
    }
  }
  if (/^為什麼[?？!！\s]*$/.test(q) && state.lastTopic === 'split') {
    return reply('因為切點先看教學邏輯交界，再看上下集平均，不切句中，所以推薦的不是正中間那一秒，妳也可以自己改時間', 'followup', 'split', cutActions());
  }
  if (/^(繼續|然後呢|接下來呢|下一步)[?？!！\s]*$/.test(q)) {
    return reply(nextStep(), 'next', state.lastTopic || 'status', missingActions());
  }

  // 狀態
  if (/現在怎麼了|怎麼了|狀態|我放了什麼|目前|進度|卡在哪|怎麼改|哪裡錯|出錯了/.test(q)) {
    const bits = stateBits();
    if (state.busy) bits.push(`處理中${state.progress ? `，${state.progress}` : ''}`);
    else if (state.error) bits.push(`問題是${state.error}`);
    else if (state.missing.length) bits.push(`還差${state.missing.join('、')}`);
    else bits.push('可以完成了');
    if (cutShort && isSlice) bits.push(cutShort);
    // 狀態回覆保持簡短，細節用追問
    const short = [blockName, state.hasVideo ? '影片已放' : '沒影片', `中${state.counts.zh}／英${state.counts.en}／泰${state.counts.th}句`,
      state.busy ? '處理中' : state.error ? `問題是${state.error}` : state.missing.length ? `還差${state.missing.join('、')}` : '可以完成了',
      cutShort && isSlice ? cutShort : ''].filter(Boolean).join('，');
    return reply(short, 'status', 'status', [...missingActions(), ...(rec && isSlice ? cutActions() : [])]);
  }
  // 操作步驟
  if (/怎麼操作|如何操作|怎麼用|使用方法|操作步驟|教我|新手|第一次/.test(q)) {
    const steps = !state.block
      ? '1先選上字幕或切片，2照畫面放影片或字幕，3看推薦切點，4按完成下載，進階功能點右上編輯'
      : isSlice
        ? `1放中英泰字幕${state.hasSubs ? '（已放）' : ''}，影片可不放，2看我推薦的切點${rec ? ` ${formatClock(rec.cut)}` : ''}，不喜歡就自己改時間，3選字幕燒進影片或分開，4按完成上下集，下集會從00:00開始`
        : `1放影片${state.hasVideo ? '（已放）' : ''}，2有現成字幕就一起放，沒有我會AI產生繁體字幕，3檢查錯字跟切點，4按完成下載影片和SRT`;
    return reply(steps, 'how-to', 'how-to', [...missingActions(), ...(rec && isSlice ? cutActions() : [])]);
  }
  // 功能總覽
  if (/功能|可以做什麼|你會什麼|有哪些|幫忙|介紹/.test(q)) {
    return reply([
      '我懂這個網站的全部功能，妳用白話問或直接下指令都行',
      '上字幕，放影片AI產生繁體字幕，自然斷句、校對、確認清單、詞庫',
      '切片，中英泰對照同一個切點切上下集，下集從00:00，影片可一起切',
      'AI剪片，剪長停頓、去贅詞、加片頭片尾與素材、封面、章節摘要',
      '翻譯，中英與中泰雙語，逐句對照檢查',
      '匯出，一起模式燒字幕或分開模式乾淨影片加SRT，MP4規格與SRT、VTT、ASS、TXT，字幕同步與樣式',
      '威力導演，SRT匯入步驟、MP4規格、MCP怎麼裝與指令檔',
      '也可以直接跟我說，切在05:34、不要剪停頓、改分開模式、不要片頭',
    ].join('\n'), 'help', 'help',
    [ask('怎麼操作', '怎麼操作'), ask('切哪裡好', '切哪裡好'), ask('威力導演怎麼接', '威力導演怎麼匯入SRT'), { id: 'ask-status', label: '現在怎麼了' }]);
  }
  // 一般聊天
  if (/^(嗨|hi|hello|哈囉|你好|您好|早安|午安|晚安)[!！。\s]*$/i.test(q)) {
    return reply(state.ready ? '嗨，東西都放好了，可以直接完成，也可以問我切哪裡好' : `嗨，我在，妳現在在「${blockName}」，${state.missing.length ? `先${state.missing[0]}` : '放好檔案就能開始'}，不懂就問我怎麼操作`, 'greet', 'chat', [...missingActions(), { id: 'ask-how', label: '怎麼操作' }]);
  }
  if (/你好嗎|最近好嗎|過得好嗎/.test(q)) return reply(`我很好，隨時待命，${nextStep()}，妳呢，今天想先處理哪一支`, 'chat', 'chat', missingActions());
  if (/你是誰|你叫什麼|自我介紹/.test(q)) return reply('我是這個網站的AI助手，懂上字幕、切片、AI剪片、片頭片尾、翻譯、匯出和威力導演串接，也會看妳目前放了什麼，妳直接用白話問或下指令就好', 'chat', 'chat', [ask('有哪些功能', '有哪些功能')]);
  if (/累|好煩|崩潰|想哭|壓力/.test(q)) return reply('辛苦了，先深呼吸，剩下的步驟交給我盯，妳只要決定切點和檢查專有名詞就好\n要不要我先看現在還差什麼，一次講清楚', 'chat', 'chat', [{ id: 'ask-status', label: '現在怎麼了' }]);
  if (/哈哈|好笑|笑死/.test(q)) return reply('哈哈，有笑出來就好，笑完我們把這支片收尾，卡住就問我現在怎麼了', 'chat', 'chat', missingActions());
  if (/厲害|好棒|太強|不錯喔/.test(q)) return reply('謝謝誇獎，我會繼續把切點和字幕盯好，妳檢查專有名詞就好', 'chat', 'chat', missingActions());
  if (/謝謝|感謝|好喔|好的|知道了|了解|收到/.test(q)) {
    return reply(state.ready ? '不客氣，準備好了就按完成' : '不客氣，卡住再問我現在怎麼了', 'thanks', 'chat', missingActions());
  }
  if (/^(嗯+|喔+|哦+|好|可以|行|ok|OK)[!！。\s]*$/.test(q)) {
    return reply(`好，${nextStep()}`, 'chat', state.lastTopic || 'chat', missingActions());
  }
  if (/再見|掰掰|拜拜|晚安了/.test(q)) return reply('掰掰，檔案和規則都存在瀏覽器，下次回來接著做就好', 'chat', 'chat', []);
  if (/天氣|新聞|股票|笑話|故事|食譜|翻譯這句/.test(q)) {
    return reply('這個我先試著用雲端幫妳回答，網站功能的事我可以直接答，雲端沒回應的話我們先把影片處理好', 'unknown', 'chat',
      [ask('有哪些功能', '有哪些功能')], { needsCloud: true });
  }
  return reply('這句我先用雲端幫妳想想，網站功能我都懂，妳也可以換個說法，例如片頭怎麼加、翻譯怎麼做、威力導演怎麼接', 'unknown', 'unknown',
    [{ id: 'ask-how', label: '怎麼操作' }, { id: 'ask-cut', label: '切哪裡好' }, { id: 'ask-status', label: '現在怎麼了' }], { needsCloud: true });
}

// ---------- 指令面板、時間註記、專案檔（借WeftCut、Concat、Orkas-VideoStudio概念，未複製程式碼） ----------
// WeftCut（MIT）的Ctrl+K搜指令與字幕、Tacks把註記釘在時間上，
// Concat（AGPL-3.0）改逐字稿就改影片與agent操作，Orkas-VideoStudio（MIT）專案留本機檔案，
// 本站只借操作概念，全部自己實作，不複製任何專案程式碼或素材
export const COMMAND_PALETTE_COMMANDS = [
  { id: 'complete-film', label: '完成一部片', hint: '辨識、斷句、剪片、燒字幕、驗收下載', keywords: '完成 匯出 剪片 影片 下載 complete export' },
  { id: 'natural', label: '自然斷句', hint: '約10字一句、最多15字，可復原', keywords: '斷句 切句 分句 natural segment' },
  { id: 'filler', label: '一鍵去贅詞', hint: '只刪單獨出現的嗯啊好，可復原', keywords: '贅詞 刪除 嗯 啊 好 filler' },
  { id: 'issues', label: '產生確認清單', hint: '專有名詞、口誤、空檔集中確認', keywords: '確認 清單 口誤 專有名詞 issues review' },
  { id: 'chapters', label: '產生章節', hint: '依主題交界分章節', keywords: '章節 時間戳 chapters' },
  { id: 'summary', label: '產生摘要', hint: '只抽逐字稿原句整理', keywords: '摘要 重點 summary' },
  { id: 'apply-style', label: '套用剪輯風格', hint: '照參考字幕節奏斷句去贅詞，可復原', keywords: '風格 套用 style skill' },
  { id: 'download-skill', label: '下載剪輯風格Skill', hint: '帶去給其他AI照這個風格剪', keywords: 'skill 風格 下載 ai' },
  { id: 'export-srt', label: '下載中文SRT', hint: 'UTF-8 with BOM，威力導演可匯入', keywords: 'srt 字幕 下載 匯出 威力導演' },
  { id: 'export-tab', label: '去匯出', hint: '一起模式或分開模式、其他格式與樣式', keywords: '匯出 模式 分開 一起 export' },
  { id: 'ai-intro', label: 'AI產生片頭片尾', hint: '用檔名與逐字稿想標題', keywords: '片頭 片尾 標題 intro outro' },
  { id: 'preview-intro', label: '預覽片頭', hint: '全屏片頭動畫預覽', keywords: '片頭 預覽 intro preview' },
  { id: 'thumbnail', label: '下載封面', hint: '1280×720 PNG', keywords: '封面 圖片 thumbnail cover' },
  { id: 'add-tack', label: '在目前時間加註記', hint: '把提醒釘在這一段時間上', keywords: '註記 標記 tack note 提醒' },
  { id: 'export-project', label: '匯出專案檔JSON', hint: '字幕、註記、樣式與切點打包，可給AI接手', keywords: '專案 json 備份 agent 匯出 project' },
  { id: 'import-project', label: '匯入專案檔JSON', hint: '還原字幕與註記，格式錯誤不會動現有資料', keywords: '專案 json 還原 匯入 project import' },
  { id: 'translate', label: '產生翻譯', hint: '中英或中泰逐句翻譯', keywords: '翻譯 英文 泰文 translate' },
  { id: 'ai-edit', label: 'AI剪片計畫', hint: '先看切點與剪停頓計畫再匯出', keywords: 'ai剪片 切點 停頓 上下集' },
  { id: 'undo', label: '復原上一步', hint: '批次修改後可還原', keywords: '復原 還原 undo' },
];

function paletteNorm(text) {
  return basicSimplifiedToTraditional(String(text || '')).toLowerCase().replace(/\s+/g, '');
}

// 指令面板搜尋：空搜尋列常用指令，有字就同時找指令、字幕句與時間註記
export function searchCommandPalette(query = '', cues = [], tacks = [], limit = 30) {
  const q = paletteNorm(query);
  const items = [];
  for (const cmd of COMMAND_PALETTE_COMMANDS) {
    const hay = paletteNorm(`${cmd.label} ${cmd.hint} ${cmd.keywords} ${cmd.id}`);
    if (!q || hay.includes(q)) items.push({ kind: 'command', id: cmd.id, label: cmd.label, hint: cmd.hint });
  }
  if (q) {
    (cues || []).forEach((cue, i) => {
      const translated = Object.values(cue.translations || {}).filter(Boolean).join(' ');
      if (!paletteNorm(`${cue.text || ''} ${translated}`).includes(q)) return;
      items.push({
        kind: 'cue', id: `cue:${cue.id || i}`, cueId: cue.id || '', index: i,
        label: cleanCueText(cue.text || '') || `第${i + 1}句`,
        hint: `字幕 ${formatClock(cue.start)}，點了跳到這句`, start: Number(cue.start) || 0,
      });
    });
    for (const tack of normalizeTacks(tacks)) {
      if (!paletteNorm(tack.text).includes(q)) continue;
      items.push({
        kind: 'tack', id: `tack:${tack.id}`, tackId: tack.id,
        label: tack.text, hint: `註記 ${formatClock(tack.time)}，點了跳到這裡`, start: tack.time,
      });
    }
  }
  return items.slice(0, Math.max(1, limit));
}

// 時間註記Tacks：釘在一段時間上的提醒，照時間排序，文字強制繁體不用句號
export function normalizeTacks(tacks = []) {
  if (!Array.isArray(tacks)) return [];
  return tacks
    .filter((t) => t && Number.isFinite(Number(t.time)) && String(t.text || '').trim())
    .map((t) => ({
      id: String(t.id || uid('tack')),
      time: Math.max(0, Math.round(Number(t.time) * 1000) / 1000),
      text: cleanCueText(t.text).slice(0, 200),
    }))
    .filter((t) => t.text)
    .sort((a, b) => a.time - b.time)
    .slice(0, 1000);
}
export function addTack(tacks = [], { time = 0, text = '', cueText = '' } = {}) {
  const label = cleanCueText(text) || cleanCueText(cueText);
  const current = normalizeTacks(tacks);
  if (!label) return { tacks: current, tack: null };
  const tack = { id: uid('tack'), time: Math.max(0, Math.round((Number(time) || 0) * 1000) / 1000), text: label.slice(0, 200) };
  return { tacks: normalizeTacks([...current, tack]), tack };
}
export function removeTack(tacks = [], id = '') {
  return normalizeTacks(tacks).filter((t) => t.id !== id);
}

// 批次修改變更清單：改了幾句、刪幾個贅詞、替換幾處、可不可復原，一次講清
export function batchChangeSummary({ label = '批次修改', beforeCount = null, afterCount = null, changedCount = null, deletedCount = 0, replacedCount = 0, canUndo = true } = {}) {
  const bits = [label];
  if (beforeCount != null && afterCount != null && beforeCount !== afterCount) bits.push(`${beforeCount}句變${afterCount}句`);
  else if (afterCount != null) bits.push(`共${afterCount}句`);
  if (changedCount) bits.push(`改${changedCount}句`);
  if (deletedCount) bits.push(`刪贅詞${deletedCount}個`);
  if (replacedCount) bits.push(`替換${replacedCount}處`);
  if (!changedCount && !deletedCount && !replacedCount && beforeCount === afterCount) bits.push('沒有需要改的地方');
  bits.push(canUndo ? '可按復原還原' : '這次不能復原');
  return bits.join('，');
}

// 專案檔JSON：字幕、註記、樣式、模式與切點留在本機檔案，AI agent或其他工具可接手
export const PROJECT_FORMAT = 'ai-subtitle-project';
export const PROJECT_VERSION = 1;

function sanitizeProjectCue(cue, index) {
  if (!cue || typeof cue !== 'object') return null;
  const start = Number(cue.start);
  const end = Number(cue.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
  const text = cleanCueText(cue.text || '');
  if (!text) return null;
  const out = { id: String(cue.id || `cue-${index + 1}`), start, end: end === start ? start + 0.4 : end, text };
  if (cue.translations && typeof cue.translations === 'object') {
    out.translations = {};
    for (const lang of ['en', 'th']) {
      if (typeof cue.translations[lang] === 'string' && cue.translations[lang].trim()) out.translations[lang] = cue.translations[lang].trim();
    }
    if (!Object.keys(out.translations).length) delete out.translations;
  }
  for (const key of ['translationStatus', 'translationChecks', 'backTranslations']) {
    if (cue[key] && typeof cue[key] === 'object' && !Array.isArray(cue[key])) out[key] = { ...cue[key] };
  }
  if (cue.keepLong) out.keepLong = true;
  return out;
}

export function serializeProject(input = {}) {
  const cues = (Array.isArray(input.cues) ? input.cues : [])
    .map(sanitizeProjectCue).filter(Boolean).slice(0, 10000);
  const originalCues = (Array.isArray(input.originalCues) ? input.originalCues : [])
    .map(sanitizeProjectCue).filter(Boolean).slice(0, 10000);
  const style = normalizeSubtitleStyle(input.subtitleStyle || {});
  const cut = Number(input.cut);
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    app: 'AI字幕',
    fileName: basicSimplifiedToTraditional(String(input.fileName || '字幕')).slice(0, 200),
    exportedAt: input.exportedAt || new Date().toISOString(),
    cues,
    originalCues,
    tacks: normalizeTacks(input.tacks || []),
    subtitleStyle: {
      preset: style.preset, size: style.size, position: style.position,
      color: style.color, noPunctuation: style.noPunctuation,
    },
    exportMode: normalizeExportMode(input.exportMode),
    cut: Number.isFinite(cut) && cut > 0 ? cut : null,
    intro: {
      enabled: input.intro?.enabled !== false,
      title: cleanCueText(input.intro?.title || ''),
      subtitle: cleanCueText(input.intro?.subtitle || ''),
      outro: cleanCueText(input.intro?.outro || ''),
      brand: cleanCueText(input.intro?.brand || 'AI字幕') || 'AI字幕',
      layers: normalizeIntroLayers(input.intro?.layers),
      effectLevel: normalizeEffectLevel(input.intro?.effectLevel),
      templateId: String(input.intro?.templateId || '').slice(0, 60),
    },
    rules: {
      glossary: String(input.rules?.glossary || '').slice(0, 20000),
      deleteWords: String(input.rules?.deleteWords || '').slice(0, 5000),
      replaceRules: String(input.rules?.replaceRules || '').slice(0, 10000),
    },
    note: '這是AI字幕專案檔，cues是繁體字幕與譯文，tacks是時間註記，AI agent改完照同格式匯回本站即可還原，不要改format與version',
  };
}

export function projectFileDownload(input = {}) {
  const project = serializeProject(input);
  const base = project.fileName.replace(/\.[^.]+$/, '') || '字幕';
  return { filename: `${base}-專案.json`, text: JSON.stringify(project, null, 2) + '\n', project };
}

// 匯入先完整驗證才回傳，格式錯誤只回錯誤訊息，呼叫端不要動現有資料
export function parseProjectFile(text = '') {
  let data;
  try {
    data = JSON.parse(String(text || '').replace(/^\ufeff/, ''));
  } catch {
    return { ok: false, error: '專案檔讀不到，這不是正確的JSON，現有字幕沒有被動到' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: '專案檔格式不對，裡面要是一個物件，現有字幕沒有被動到' };
  }
  if (data.format !== PROJECT_FORMAT) {
    return { ok: false, error: '這不是AI字幕專案檔，format對不上，現有字幕沒有被動到' };
  }
  if (Number(data.version) !== PROJECT_VERSION) {
    return { ok: false, error: `專案檔版本${data.version ?? '不明'}本站還不支援，現有字幕沒有被動到` };
  }
  if (!Array.isArray(data.cues)) {
    return { ok: false, error: '專案檔裡沒有cues字幕清單，現有字幕沒有被動到' };
  }
  const cues = data.cues.map(sanitizeProjectCue);
  if (cues.some((cue) => !cue)) {
    return { ok: false, error: '專案檔有字幕時間或文字不正確，整份先不匯入，現有字幕沒有被動到' };
  }
  if (data.tacks !== undefined && !Array.isArray(data.tacks)) {
    return { ok: false, error: '專案檔的tacks註記格式不對，現有字幕沒有被動到' };
  }
  const project = serializeProject({ ...data, cues });
  return { ok: true, project };
}

// ---------- 範例庫、片頭圖層、特效強度、候選切點與授權清單 ----------
// 概念學自Threads分享的案例庫分類與可複製設定、片頭圖層參數、候選結果可微調、
// Motion Prompt與Anime.js與Amicro的動效詞彙和微互動，皆只借概念，未複製程式碼或素材
export const TEMPLATE_CATEGORIES = [
  { id: 'teaching', label: '教學' },
  { id: 'bilingual', label: '雙語對照' },
  { id: 'slice', label: '切片' },
  { id: 'intro', label: '片頭' },
];
export const INTRO_LAYER_KEYS = ['background', 'logo', 'title', 'timeline'];
export const INTRO_LAYER_LABELS = { background: '背景', logo: 'Logo', title: '標題', timeline: '底部時間軸' };
export function normalizeIntroLayers(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  return Object.fromEntries(INTRO_LAYER_KEYS.map((key) => [key, src[key] !== false]));
}
export function serializeIntroLayers(layers = {}) {
  return JSON.stringify(normalizeIntroLayers(layers));
}
export function parseIntroLayers(text = '') {
  try { return normalizeIntroLayers(JSON.parse(String(text || '{}'))); }
  catch { return normalizeIntroLayers(); }
}
export const EFFECT_LEVELS = [
  { id: 'simple', label: '簡潔' },
  { id: 'standard', label: '標準' },
  { id: 'bold', label: '吸睛' },
];
export function normalizeEffectLevel(level) {
  return EFFECT_LEVELS.some((item) => item.id === level) ? level : 'standard';
}
export function effectMotion(level = 'standard') {
  const id = normalizeEffectLevel(level);
  if (id === 'simple') return { id, label: '簡潔', overshoot: 0.25, zoom: 0.015, travel: 0.35, durationScale: 0.8 };
  if (id === 'bold') return { id, label: '吸睛', overshoot: 1.7, zoom: 0.11, travel: 1.6, durationScale: 1.15 };
  return { id, label: '標準', overshoot: 1, zoom: 0.06, travel: 1, durationScale: 1 };
}
// 片頭最後一段淡出並留白，接正片第一句不撞在一起，封面不套淡出
export function introFadeAlpha(progress = 1) {
  const p = Math.min(1, Math.max(0, Number(progress) || 0));
  if (p <= 0.86) return 1;
  return Math.max(0, 1 - (p - 0.86) / 0.14);
}

export const TEMPLATE_LIBRARY = [
  { id: 'teaching-clean', category: 'teaching', name: '教學乾淨白字', desc: '白字放下方，摩課師錄影最穩', preview: '水下文化資產的價值',
    settings: { subtitle: { preset: 'clean', size: 30, position: 'bottom', color: 'white', noPunctuation: true } } },
  { id: 'teaching-big', category: 'teaching', name: '教學大字版', desc: '字放大一點，投影與手機都好讀', preview: '接下來看第一個例子',
    settings: { subtitle: { preset: 'clean', size: 38, position: 'bottom', color: 'white', noPunctuation: true } } },
  { id: 'bilingual-zh-en', category: 'bilingual', name: '中英對照黃字', desc: '中文上譯文下，黃字一眼找到目前句', preview: '水下文化資產，Underwater heritage',
    settings: { subtitle: { preset: 'yellow', size: 34, position: 'bottom', color: 'yellow', noPunctuation: true }, languages: ['en'] } },
  { id: 'bilingual-zh-th', category: 'bilingual', name: '中泰對照白字', desc: '中泰同一切點，字體大小留給泰文空間', preview: '水下文化資產，มรดกใต้น้ำ',
    settings: { subtitle: { preset: 'clean', size: 32, position: 'bottom', color: 'white', noPunctuation: true }, languages: ['th'] } },
  { id: 'slice-together', category: 'slice', name: '切片燒字幕版', desc: '上下集字幕直接燒進影片，另附SRT', preview: '上集06:10，下集06:09',
    settings: { exportMode: 'together', trimSilences: true, subtitle: { preset: 'clean', size: 30, position: 'bottom', color: 'white', noPunctuation: true } } },
  { id: 'slice-separate', category: 'slice', name: '切片分開版', desc: '乾淨影片加SRT，進威力導演再自己排', preview: '乾淨影片加中英泰SRT',
    settings: { exportMode: 'separate', trimSilences: false, subtitle: { preset: 'clean', size: 30, position: 'bottom', color: 'white', noPunctuation: true } } },
  { id: 'intro-studio', category: 'intro', name: '剪輯室片頭', desc: '暗背景加Logo加標題加底部時間軸', preview: 'AI字幕，教學影片上集',
    settings: { intro: { enabled: true, layers: { background: true, logo: true, title: true, timeline: true }, effectLevel: 'standard' } } },
  { id: 'intro-minimal', category: 'intro', name: '簡潔標題片頭', desc: '只留標題，背景與時間軸關掉', preview: '教學影片上集',
    settings: { intro: { enabled: true, layers: { background: false, logo: false, title: true, timeline: false }, effectLevel: 'simple' } } },
  { id: 'intro-bold', category: 'intro', name: '吸睛片頭', desc: 'Logo與標題進場幅度大一點', preview: 'AI字幕，重點一次看懂',
    settings: { intro: { enabled: true, layers: { background: true, logo: true, title: true, timeline: true }, effectLevel: 'bold' } } },
];
export function filterTemplates(category = 'teaching') {
  const id = TEMPLATE_CATEGORIES.some((item) => item.id === category) ? category : 'teaching';
  return TEMPLATE_LIBRARY.filter((item) => item.category === id);
}
export function templateById(id = '') {
  return TEMPLATE_LIBRARY.find((item) => item.id === id) || null;
}
// 套用設定先正規化，介面照這份真的改字幕樣式、片頭圖層、特效與匯出模式
export function normalizeTemplateSettings(templateOrId) {
  const template = typeof templateOrId === 'string' ? templateById(templateOrId) : templateOrId;
  if (!template) return null;
  const settings = template.settings || {};
  const out = { id: template.id, name: template.name, category: template.category };
  if (settings.subtitle) {
    const style = normalizeSubtitleStyle(settings.subtitle);
    out.subtitle = { preset: style.preset, size: style.size, position: style.position, color: style.color, noPunctuation: style.noPunctuation };
  }
  if (settings.intro) {
    out.intro = { enabled: settings.intro.enabled !== false,
      layers: normalizeIntroLayers(settings.intro.layers),
      effectLevel: normalizeEffectLevel(settings.intro.effectLevel) };
  }
  if (settings.exportMode) out.exportMode = normalizeExportMode(settings.exportMode);
  if (settings.trimSilences !== undefined) out.trimSilences = settings.trimSilences !== false;
  if (Array.isArray(settings.languages)) out.languages = normalizeTranslationTargets(settings.languages);
  return out;
}
export function templateSettingsText(templateOrId) {
  const settings = normalizeTemplateSettings(templateOrId);
  if (!settings) return '';
  const lines = [`範例，${settings.name}`];
  if (settings.subtitle) {
    const s = settings.subtitle;
    lines.push(`字幕樣式，${SUBTITLE_STYLE_PRESETS[s.preset]?.label || s.preset}，字大小${s.size}，位置${{ top: '上', middle: '中', bottom: '下' }[s.position]}，顏色${{ white: '白', yellow: '黃', black: '黑' }[s.color]}，${s.noPunctuation ? '無標點' : '保留標點'}`);
  }
  if (settings.languages?.length) lines.push(`翻譯語言，${settings.languages.map((lang) => TRANSLATION_LANGUAGES[lang]?.label || lang).join('、')}`);
  if (settings.exportMode) lines.push(`匯出模式，${exportModePlan(settings.exportMode).label}`);
  if (settings.trimSilences !== undefined) lines.push(`剪停頓，${settings.trimSilences ? '開' : '關'}`);
  if (settings.intro) {
    const on = INTRO_LAYER_KEYS.filter((key) => settings.intro.layers[key]).map((key) => INTRO_LAYER_LABELS[key]);
    lines.push(`片頭圖層，${on.length ? on.join('、') : '全部關閉'}，特效強度${effectMotion(settings.intro.effectLevel).label}`);
  }
  lines.push('來源，AI字幕範例庫，本站自製設定，可自由複製使用');
  return lines.join('\n');
}

// 候選切點不只給一個，教學邏輯與長度平衡一起評分，使用者可自己挑再微調
function cutReasonFor(nextText, gap) {
  const text = String(nextText || '').trim();
  if (/^(例如|舉個例子|比如|像是)/.test(text)) return '上集講完概念，下集開始舉例子，教學邏輯最乾淨';
  if (/^(那|另外|接下來|再來|首先|第二|第三|最後|所以接下來|我們再|換)/.test(text)) return '下一句換主題，切在主題交界';
  if (gap >= 1.5) return `切點前有${gap.toFixed(1)}秒停頓，不會切斷句子`;
  return '上下集長度接近，切在完整句子後面';
}
export function cutCandidates(cues, duration = 0, options = {}) {
  const list = [...(cues || [])]
    .filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start && c.text?.trim())
    .sort((a, b) => a.start - b.start);
  if (list.length < 2) return [];
  const total = Math.max(Number(duration) || 0, ...list.map((c) => c.end));
  if (total < 120) return [];
  const silences = (options.silences || []).filter((s) => Number.isFinite(s?.start) && Number.isFinite(s?.end));
  const scored = [];
  for (let i = 0; i < list.length - 1; i++) {
    const lastUpper = list[i];
    const firstLower = list[i + 1];
    const cut = Math.min(firstLower.start, Math.max(lastUpper.end, (lastUpper.end + firstLower.start) / 2));
    const ratio = cut / total;
    if (ratio < 0.25 || ratio > 0.75) continue;
    const gap = Math.max(0, firstLower.start - lastUpper.end);
    const nextText = String(firstLower.text || '').trim();
    let score = 100 - Math.abs(ratio - 0.5) * 160;
    if (/^(例如|舉個例子|比如|像是)/.test(nextText)) score += 26;
    else if (/^(那|另外|接下來|再來|首先|第二|第三|最後|所以接下來|我們再|換)/.test(nextText)) score += 20;
    score += Math.min(18, gap * 6);
    if (silences.some((s) => Math.abs((s.start + s.end) / 2 - cut) <= 3)) score += 10;
    scored.push({ cut, total, score: Math.round(score * 10) / 10, gap,
      upperDuration: cut, lowerDuration: total - cut,
      upperCount: i + 1, lowerCount: list.length - i - 1,
      upperLastText: shortCueText(lastUpper.text), lowerFirstText: shortCueText(firstLower.text),
      upperSummary: `上集到「${shortCueText(lastUpper.text)}」`,
      lowerSummary: `下集從「${shortCueText(firstLower.text)}」開始`,
      reason: cutReasonFor(nextText, gap) });
  }
  scored.sort((a, b) => b.score - a.score || Math.abs(a.cut - total / 2) - Math.abs(b.cut - total / 2));
  const picked = [];
  const minGap = Math.max(30, total * 0.07);
  for (const item of scored) {
    if (picked.some((p) => Math.abs(p.cut - item.cut) < minGap)) continue;
    picked.push(item);
    if (picked.length >= 4) break;
  }
  // 推薦切點一定在清單裡，排第一，方便跟舊版面對照
  const rec = recommendCut(list, total, { silences });
  if (rec && !picked.some((p) => Math.abs(p.cut - rec.cut) < 1)) {
    picked.unshift({ ...rec, score: Math.round(((picked[0]?.score || 100) + 1) * 10) / 10 });
    picked.splice(4);
  } else if (rec) {
    const at = picked.findIndex((p) => Math.abs(p.cut - rec.cut) < 1);
    if (at > 0) picked.unshift(picked.splice(at, 1)[0]);
  }
  return picked.slice(0, 4).map((item, index) => ({ ...item, rank: index + 1 }));
}
// 拖示範時間軸靠近候選切點自動吸附，吸附後回傳切點本身
export function snapToCut(value, candidates = [], threshold = 2) {
  const v = Number(value);
  if (!Number.isFinite(v)) return { value: v, snapped: false, cut: null };
  let best = null;
  for (const item of candidates || []) {
    const cut = Number(typeof item === 'number' ? item : item?.cut);
    if (!Number.isFinite(cut)) continue;
    const distance = Math.abs(cut - v);
    if (distance <= threshold && (!best || distance < best.distance)) best = { cut, distance };
  }
  return best ? { value: best.cut, snapped: true, cut: best.cut } : { value: v, snapped: false, cut: null };
}

// 授權清單，字型素材範本模型與開源概念分開記，是否修改也寫清
export const CREDIT_ENTRIES = [
  { kind: '字型', name: '系統字型，Noto Sans TC與PingFang TC等裝置內建字型', source: '使用者裝置', license: '依裝置與字型本身授權，本站未打包字型檔', modified: '未修改' },
  { kind: '素材', name: '使用者自己上傳的圖片、Logo、音樂與影片片段', source: '使用者提供', license: '權利歸使用者或原權利人，本站不主張權利', modified: '只在瀏覽器本機疊加與混音，不上傳保存' },
  { kind: '素材', name: 'AI生圖片頭背景', source: '免費雲端Workers AI，FLUX.1 schnell', license: '依Cloudflare與模型條款，商用前自行確認', modified: '標題由本站字卡疊加，圖片本身未改作' },
  { kind: '素材', name: 'SimReady素材', source: 'SimReady', license: 'CC BY，使用時必須標示來源與作者', modified: '本站未內建此素材，真的用進成品時要在清單補上實際檔案與作者' },
  { kind: '範本', name: '範例庫字幕樣式與片頭設定', source: 'AI字幕本站自製', license: '可自由複製使用', modified: '本站原創設定' },
  { kind: '模型', name: 'Whisper語音辨識模型', source: 'OpenAI Whisper，瀏覽器端量化版與免費雲端版', license: 'MIT', modified: '未修改模型，只做繁體轉換與自然斷句後處理' },
  { kind: '模型', name: '翻譯模型，M2M100與opus-mt與NLLB', source: 'Meta與Helsinki-NLP等公開模型', license: '依各模型授權，NLLB為CC-BY-NC-4.0，商用前另外確認', modified: '未修改模型，譯文經本站檢查與人工確認' },
  { kind: '開源概念', name: 'Motion Prompt動效詞彙與選效果介面', source: 'showheyohtaki/motion-prompt', license: 'MIT', modified: '只借概念，未複製程式碼或素材' },
  { kind: '開源概念', name: 'Anime.js時間軸與緩動概念', source: 'Anime.js', license: 'MIT', modified: '只借概念，未複製程式碼，未打包函式庫' },
  { kind: '開源概念', name: 'Amicro微互動概念', source: 'Amicro', license: 'MIT', modified: '只借概念，未複製程式碼或素材' },
  { kind: '開源概念', name: 'WeftCut指令面板與時間註記', source: 'WeftCut/WeftCut', license: 'MIT', modified: '只借概念，未複製程式碼' },
  { kind: '開源概念', name: 'Concat改逐字稿就改影片', source: 'jub0t/Concat', license: 'AGPL-3.0', modified: '只借概念，絕不複製程式碼' },
  { kind: '開源概念', name: 'Orkas-VideoStudio交付驗收與本機專案', source: 'Orkas-AI/Orkas-VideoStudio', license: 'MIT', modified: '只借概念，未複製程式碼' },
  { kind: '開源概念', name: 'OpenSubs處理位置講清楚', source: 'OpenSubs', license: 'AGPL', modified: '只借概念，絕不複製程式碼' },
  { kind: '開源概念', name: 'VideoLingo術語萃取與翻譯反思', source: 'VideoLingo', license: 'Apache-2.0', modified: '只借概念，未複製程式碼' },
  { kind: '付費工具', name: 'Descript、VEED、CapCut、HeyGen、ElevenLabs、Runway、Fomofly等付費工具', source: '各服務官方', license: '付費或專有授權，本站不嵌入、不接付費API、不複製模板素材', modified: '只參考操作概念，功能由本站免費實作' },
];
export function creditsText(options = {}) {
  const fileName = basicSimplifiedToTraditional(String(options.fileName || '影片')).replace(/\.[^.]+$/, '') || '影片';
  const template = options.templateId ? templateById(options.templateId) : null;
  const lines = [
    `授權清單，${fileName}`,
    '這份清單記錄成品用到的字型、素材、範本、模型與開源概念來源',
    '',
  ];
  if (template) lines.push(`本次套用範例，${template.name}，本站自製設定，可自由複製使用`, '');
  if (options.assetImageName) lines.push(`本次使用者圖片，${basicSimplifiedToTraditional(options.assetImageName)}，權利歸使用者或原權利人`, '');
  if (options.assetMusicName) lines.push(`本次使用者音樂，${basicSimplifiedToTraditional(options.assetMusicName)}，權利歸使用者或原權利人`, '');
  for (const entry of CREDIT_ENTRIES) {
    lines.push(`【${entry.kind}】${entry.name}`, `來源，${entry.source}`, `授權，${entry.license}`, `是否修改，${entry.modified}`, '');
  }
  lines.push('提醒，真的把第三方素材用進成品時，把實際檔案名、作者與授權連結補進這份清單再一起交付');
  return lines.join('\n');
}
export function creditsDownload(options = {}) {
  const fileName = basicSimplifiedToTraditional(String(options.fileName || '影片')).replace(/\.[^.]+$/, '') || '影片';
  return { filename: `${fileName}-授權清單.txt`, text: '\ufeff' + creditsText(options) };
}
