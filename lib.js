// 純函式邏輯：字幕清理、切句、去重、疑似問題偵測、匯出格式
// 這個檔案同時被瀏覽器 app.js 與 Node 測試 tests.mjs 使用

let uidCounter = 1;
export function uid(prefix = 'cue') {
  return `${prefix}-${Date.now().toString(36)}-${(uidCounter++).toString(36)}`;
}

const SIMPLIFIED_MAP = {
  '这': '這', '个': '個', '们': '們', '为': '為', '与': '與', '时': '時', '间': '間',
  '现': '現', '实': '實', '国': '國', '学': '學', '习': '習', '课': '課', '讲': '講',
  '说': '說', '话': '話', '语': '語', '认': '認', '识': '識', '让': '讓', '过': '過',
  '还': '還', '进': '進', '远': '遠', '运': '運', '动': '動', '开': '開', '关': '關',
  '闭': '閉', '问': '問', '题': '題', '应': '應', '该': '該', '对': '對', '错': '錯',
  '点': '點', '线': '線', '网': '網', '络': '絡', '计': '計', '划': '劃', '规': '規',
  '养': '養', '宠': '寵', '记': '記', '录': '錄', '预': '預', '警': '警', '渐': '漸',
  '检': '檢', '数': '數', '据': '據', '资': '資', '讯': '訊', '电': '電', '脑': '腦',
  '书': '書', '写': '寫', '读': '讀', '听': '聽', '见': '見', '观': '觀', '觉': '覺',
  '发': '發', '达': '達', '选': '選', '择': '擇', '变': '變', '化': '化', '产': '產',
  '业': '業', '务': '務', '员': '員', '师': '師', '长': '長', '门': '門', '问': '問',
  '间': '間', '阳': '陽', '阴': '陰', '难': '難', '简': '簡', '单': '單', '复': '複',
  '杂': '雜', '历': '歷', '史': '史', '经': '經', '济': '濟', '环': '環', '境': '境',
  '态': '態', '统': '統', '结': '結', '构': '構', '图': '圖', '表': '表', '显': '顯',
  '示': '示', '内': '內', '容': '容', '页': '頁', '节': '節', '章': '章', '段': '段',
  '总': '總', '结': '結', '论': '論', '证': '證', '据': '據', '实': '實', '验': '驗',
  '测': '測', '试': '試', '结': '結', '果': '果', '较': '較', '较': '較', '优': '優',
  '势': '勢', '趋': '趨', '势': '勢', '响': '響', '应': '應', '声': '聲', '音': '音',
  '视': '視', '频': '頻', '录': '錄', '影': '影', '图': '圖', '像': '像', '画': '畫',
  '质': '質', '量': '量', '标': '標', '准': '準', '确': '確', '误': '誤', '差': '差',
  '异': '異', '同': '同', '类': '類', '别': '別', '种': '種', '属': '屬', '层': '層',
  '级': '級', '阶': '階', '段': '段', '范': '範', '围': '圍', '广': '廣', '泛': '泛',
  '应': '應', '用': '用', '处': '處', '理': '理', '处': '處', '置': '置', '备': '備',
  '份': '份', '档': '檔', '案': '案', '储': '儲', '存': '存', '读': '讀', '取': '取',
  '输': '輸', '入': '入', '输': '輸', '出': '出', '转': '轉', '换': '換', '译': '譯',
  '翻': '翻', '释': '釋', '词': '詞', '汇': '彙', '词': '詞', '库': '庫', '专': '專',
  '业': '業', '术': '術', '语': '語', '称': '稱', '谓': '謂', '义': '義', '务': '務',
  '责': '責', '任': '任', '权': '權', '利': '利', '义': '義', '务': '務', '规': '規',
  '则': '則', '制': '制', '度': '度', '标': '標', '准': '準', '规': '規', '范': '範',
};

export function basicSimplifiedToTraditional(text) {
  return String(text || '').split('').map((ch) => SIMPLIFIED_MAP[ch] || ch).join('');
}

// 字幕清理：不要句號、英文與數字前後不加空格、去掉多餘空白與標點
// 只做格式清理，不改原意；專有名詞同音字不在這裡自動改
export function cleanCueText(text) {
  let t = String(text || '').trim();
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
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(Math.max(c.end, c.start + 0.1))}\n${cleanCueText(c.text)}`)
    .join('\n\n') + '\n';
}

export function cuesToVtt(cues) {
  return 'WEBVTT\n\n' + cues
    .filter((c) => c.text && c.text.trim())
    .map((c) => `${formatVttTime(c.start)} --> ${formatVttTime(Math.max(c.end, c.start + 0.1))}\n${cleanCueText(c.text)}`)
    .join('\n\n') + '\n';
}

export function cuesToTxt(cues, withTime = true) {
  return cues
    .filter((c) => c.text && c.text.trim())
    .map((c) => (withTime ? `[${formatClock(c.start)}] ${cleanCueText(c.text)}` : cleanCueText(c.text)))
    .join('\n') + '\n';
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
    const body = lines.slice(idx + 1).join(' ');
    if (start == null || !body) continue;
    cues.push({ id: uid(), start, end: end == null ? start + 3 : end, text: cleanCueText(body) });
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
export function splitLongCues(cues, maxChars = 28) {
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
  cues = splitLongCues(cues);
  // 修正重疊：下一句開始早於上一句結束時，縮短上一句
  for (let i = 0; i < cues.length - 1; i++) {
    if (cues[i].end > cues[i + 1].start) cues[i].end = Math.max(cues[i].start + 0.4, cues[i + 1].start);
  }
  return cues;
}

// ---------- 專有名詞標示 ----------
export function parseGlossary(text) {
  return [...new Set(String(text || '').split(/[\n,，、;；\t]+/).map((s) => s.trim()).filter((s) => s.length >= 2))];
}

const TERM_PATTERNS = [
  { type: '書名', re: /《[^》]{1,30}》/g },
  { type: '年份', re: /(?:19|20)\d{2}\s*年/g },
  { type: '數字', re: /\d+(?:[.,]\d+)?\s*(?:%|％|元|分鐘|小時|天|週|個月|年|次|人|個|學分|分|秒)?/g },
  { type: '英文術語', re: /[A-Za-z][A-Za-z0-9]*(?:\s[A-Za-z][A-Za-z0-9]*){0,3}/g },
  { type: '中文數字', re: /[一二三四五六七八九十百千萬]+(?:年|月|日|天|週|分鐘|小時|次|人|個|學分|分|秒|元)/g },
];

// 回傳標示片段：[{text, mark: null|'glossary'|'term', label}]
export function highlightSegments(text, glossary = []) {
  const spans = [];
  for (const term of glossary) {
    let idx = text.indexOf(term);
    while (idx >= 0) {
      spans.push({ start: idx, end: idx + term.length, mark: 'glossary', label: '詞庫專有名詞' });
      idx = text.indexOf(term, idx + term.length);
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

// ---------- 贅詞清理 ----------
export const FILLER_CATEGORIES = {
  interjection: { label: '語氣贅詞（嗯、啊、呃、欸、喔）', words: ['嗯', '啊', '呃', '欸', '喔', '哦', '唔', 'ㄣ', 'ㄚ'] },
  repeat: { label: '重複詞（講兩次的詞）', words: [] },
  connector: { label: '句首口語連接詞（那個、然後、就是說）', words: ['那個', '然後', '就是說', '就是', '其實就是'] },
};

export function cleanFillersFromText(text, categories = ['interjection']) {
  let t = text;
  const removed = [];
  if (categories.includes('interjection')) {
    // 嗯、呃、欸幾乎都是語氣贅詞，直接刪；啊、喔只刪獨立出現或標點前後，避免刪掉正常用字
    for (const w of ['嗯', '呃', '欸', '唔', 'ㄣ']) {
      const re = new RegExp(`${w}+`, 'g');
      t = t.replace(re, (match) => { removed.push({ word: w, count: match.length }); return ''; });
    }
    for (const w of ['啊', '喔', '哦', 'ㄚ']) {
      const re = new RegExp(`${w}+(?=[，。、；：？！\\s]|$)`, 'g');
      t = t.replace(re, (match) => { removed.push({ word: w, count: match.length }); return ''; });
    }
    for (const w of FILLER_CATEGORIES.interjection.words) {
      // 連續出現或夾在標點/句首句尾的語氣詞才刪，避免刪掉正常用字
      const patterns = [
        new RegExp(`${w}{2,}`, 'g'),
        new RegExp(`(^|[，。、；：？！\\s])${w}+(?=[，。、；：？！\\s]|$)`, 'g'),
        new RegExp(`(^)${w}+(?=[\\u4e00-\\u9fff])`, 'g'),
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

    // 疑似專有名詞錯誤：詞庫近似比對
    for (const hit of glossaryNearMisses(text, glossary)) {
      push('term', cue, {
        term: hit.found, suggestion: text.replace(hit.found, hit.suggestion),
        reason: `句中的「${hit.found}」與詞庫正確寫法「${hit.suggestion}」只差${hit.distance}個字，可能是AI同音聽錯，也可能是老師真的這樣講，請聽原音確認`,
      });
    }
    // 專有名詞、數字、年份、英文術語：標示確認，不代表有錯
    const segments = highlightSegments(text, glossary).filter((s) => s.mark);
    const checkTerms = segments.filter((s) => s.label !== '數字' || /\d{3,}/.test(s.text));
    if (checkTerms.length) {
      push('term-check', cue, {
        term: checkTerms.map((s) => s.text).join('、'),
        reason: `這句有${[...new Set(checkTerms.map((s) => s.label))].join('、')}，專有名詞與數字最容易同音聽錯，請對照課程資料確認寫法`,
      });
    }

    // 疑似老師口誤：自己改口
    for (const marker of SELF_CORRECTION) {
      if (text.includes(marker)) {
        push('slip', cue, { term: marker, reason: `出現「${marker}」，老師可能講到一半自己改口，請確認要保留哪一種說法，或標記建議剪掉重錄` });
        break;
      }
    }
    // 句子突然中斷：以連接詞或未完成語氣結尾，下一句又重新開始
    if (/(因為|所以|但是|然後|就是|那個|如果|而且|或是|還有)$/.test(text) && i < cues.length - 1) {
      push('slip', cue, { reason: '這句在連接詞處突然停住，下一句又重新講，可能是講到一半中斷或重講，請聽原音確認' });
    }
    // 重複：同一句內詞彙重複，或與下一句開頭重複
    const repeatMatch = text.match(/([\u4e00-\u9fff]{2,4})\1/);
    if (repeatMatch) {
      push('filler', cue, { term: repeatMatch[0], reason: `「${repeatMatch[1]}」連續講了兩次，可能是口頭重複，可保留原話或在贅詞清理時一併處理` });
    }
    const next = cues[i + 1];
    if (next && text.length >= 6 && next.text.startsWith(text.slice(0, 6))) {
      push('slip', cue, { reason: '這句和下一句開頭相同，可能是講到一半重講一次，請確認保留哪一句' });
    }

    // 贅詞與長停頓
    const fillerCount = (text.match(/[嗯啊呃欸喔]/g) || []).length;
    if (fillerCount >= 2) {
      push('filler', cue, { term: `語氣詞${fillerCount}個`, reason: '這句嗯啊等語氣詞比較多，可用一鍵清理刪除字幕文字，影片聲音不會被剪掉' });
    }
    if (next && next.start - cue.end > 2.5) {
      push('filler', cue, { reason: `這句之後停頓約${(next.start - cue.end).toFixed(1)}秒，可能是長停頓或段落切換，可標記建議剪掉或當章節起點` });
    }

    // 字幕品質
    if (!text.trim()) push('quality', cue, { reason: '空白字幕，建議刪除或補上文字' });
    if (text.length > 28) push('quality', cue, { reason: `單句${text.length}字太長，觀眾來不及看，建議拆句` });
    if (dur > 0 && dur < 0.8) push('quality', cue, { reason: `顯示時間只有${dur.toFixed(1)}秒太短，建議合併或延長時間` });
    if (dur > 8) push('quality', cue, { reason: `顯示時間${dur.toFixed(1)}秒太久，建議拆句或縮短` });
    if (dur > 0 && text.length / dur > 12) push('quality', cue, { reason: `閱讀速度約每秒${(text.length / dur).toFixed(0)}字太快，建議拆句或延長時間` });
    if (next && cue.end > next.start) push('quality', cue, { reason: '與下一句時間重疊，建議調整結束時間' });

    // 數字、標點、繁體不一致
    if (/。/.test(text)) push('format', cue, { suggestion: cleanCueText(text), reason: '字幕裡有句號，依你的偏好改成逗號或去掉' });
    const simplified = [...text].filter((ch) => SIMPLIFIED_CHARS.includes(ch));
    if (simplified.length) {
      push('format', cue, { term: [...new Set(simplified)].join(''), reason: '這句可能還留有簡體字，請確認是否改成繁體寫法' });
    }
    if (/\d/.test(text) && /[一二三四五六七八九十]+(?:年|月|天|次|人|個|分鐘|小時)/.test(text)) {
      push('format', cue, { reason: '同一句同時用阿拉伯數字與中文數字，建議統一寫法，數字本身請對照原意確認' });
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
          reason: `附近先講「${numHits[a].raw}」後講「${numHits[b].raw}」，數字前後不一致，可能是老師口誤，也可能是本來就在講不同事情，請確認`,
        });
        break;
      }
    }
  }

  // 廢話精簡候選集中列在後面，強力整句只標記逐項確認
  for (const item of trimPreview(cues, 'strong', glossary).items) {
    const cue = cues.find((c) => c.id === item.cueId);
    if (!cue) continue;
    push('trim', cue, {
      term: item.label, suggestion: item.wholeSentence ? '' : item.after,
      action: item.wholeSentence ? 'delete-cue' : (item.after ? 'replace' : 'delete-cue'),
      reason: `${item.reason}${item.wholeSentence ? '，整句刪除必須逐項確認，不會一鍵全刪' : ''}`,
    });
  }
  const order = { term: 0, slip: 1, 'term-check': 2, trim: 3, filler: 4, quality: 5, format: 6 };
  return issues.sort((x, y) => order[x.category] - order[y.category] || x.start - y.start);
}

export const ISSUE_CATEGORY_LABELS = {
  term: '疑似專有名詞錯誤（多半是AI同音聽錯）',
  slip: '疑似老師口誤（需要聽原音判斷）',
  'term-check': '專有名詞與數字確認',
  trim: '廢話精簡候選（整句刪除逐項確認）',
  filler: '贅詞、重複與長停頓',
  quality: '字幕品質檢查',
  format: '數字、標點與繁體用字',
};

export function issuesToTxt(issues, fileName = '') {
  const lines = [`確認清單${fileName ? `：${fileName}` : ''}`, '以下都是系統規則標記的候選，不是確定判斷，請聽原音後再決定', ''];
  let current = '';
  for (const issue of issues) {
    const label = ISSUE_CATEGORY_LABELS[issue.category] || issue.category;
    if (label !== current) { lines.push(`【${label}】`); current = label; }
    lines.push(`${formatClock(issue.start)}｜原句：${issue.original}`);
    if (issue.term) lines.push(`　標示詞：${issue.term}`);
    if (issue.suggestion) lines.push(`　建議改法：${issue.suggestion}`);
    lines.push(`　理由：${issue.reason}`);
    lines.push(`　處理狀態：${issue.statusLabel || '尚未確認'}`);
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
        reason: i === 0 ? '影片開頭' : longGap ? `前方停頓約${(cue.start - prev.end).toFixed(1)}秒` : '段落開頭詞',
      });
    }
  });
  return chapters;
}

export function chaptersToTxt(chapters) {
  return chapters.map((c) => `${formatClock(c.start)} ${c.title}`).join('\n') + '\n';
}

// 逐字時間戳模式：把逐字結果依停頓與長度組成字幕句，時間比段落模式準但辨識慢很多
export function wordsToCues(words, maxChars = 24, pauseSec = 0.7) {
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

// ---------- 廢話精簡（只刪字幕文字，不剪影片聲音） ----------
export const TRIM_LEVELS = {
  conservative: { label: '保守', desc: '只刪嗯啊呃欸與重複詞' },
  concise: { label: '精簡', desc: '再刪句首口語、對不對等贅句與重講前半句' },
  strong: { label: '強力精簡', desc: '再標記整句重複與離題候選，整句逐項確認' },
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
  filler: '語氣贅詞', connector: '句首口語', tag: '口語贅句', restart: '講到一半重講',
  'duplicate-sentence': '整句重複', paraphrase: '同一意思連講兩次', 'off-topic': '明顯離題閒聊候選',
};
export { TRIM_CATEGORY_LABELS };

// 廢話預覽：items逐項列出，autoApply=false的是強力整句候選，必須逐項確認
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
          reason: '這句講到一半，下一句從頭重講完整版，建議刪掉前半句',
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
        reason: `可刪${removed.map((r) => r.word).join('、')}，只刪字幕文字不剪聲音`,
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
            reason: `與${formatClock(cues[j].start)}那句幾乎整句重複，建議逐項確認後刪除這一句`,
            wholeSentence: true, autoApply: false, removedWords: [text],
          });
          flagged = true;
        } else if (sim >= 0.62 && text.length >= 8 && protectedPreserved(text, prev, glossary)) {
          items.push({
            cueId: cue.id, start: cue.start, original: text, after: '',
            category: 'paraphrase', label: TRIM_CATEGORY_LABELS.paraphrase,
            reason: `與${formatClock(cues[j].start)}那句意思高度重疊，可能是同一意思連講兩次，逐項確認後再決定刪不刪`,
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
            reason: `出現「${marker}」，可能是離題閒聊，逐項確認後再決定刪不刪`,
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
