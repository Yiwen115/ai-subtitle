// 核心邏輯測試：node tests.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  cleanCueText, basicSimplifiedToTraditional, cuesToSrt, cuesToVtt, parseSrt, parseTxtTranscript,
  normalizeCues, dedupeCues, fillerPreview, cleanFillersFromText, isStandaloneFillerAt,
  detectIssues, glossaryNearMisses, highlightSegments, chapterCandidates,
  formatSrtTime, parseGlossary, wordsToCues, trimText, trimPreview, applyTrim,
  autoProcessCues, srtDownload, formatAutoProgress, runAutoQueue,
  DEFAULT_DELETE_WORDS, parseUserRules, applyUserRulesToText, userRulesPreview, applyUserRules,
  parseGlossaryEntries, protectTranslationText, restoreProtectedText,
  validateTranslation, validateBackTranslation, translateCues,
  translationCheckIssues, cuesToBilingualSrt, bilingualSrtDownload,
  normalizeTranslationTargets, naturalSegmentCues, segmentLongCues, splitCueAtOffset, mergeCueWithPrevious, exportSummary, naturalSplitText, wrapChineseText,
  MAX_CHINESE_LINE_CHARS, detectCueGaps, estimateEtaSeconds, formatEta, cuesToTxt, issuesToTxt, chaptersToTxt,
  waveformPeaks, clampCueDrag, displayCueAt, normalizeSubtitleStyle, subtitleDisplayText,
  correctionRule, mergeCorrectionRule, pickRecorderMime, RECORDER_MIME_CANDIDATES, EXPORT_VIDEO_SPEC,
  planNaturalParts, silenceCandidatesFromSamples, cuesForPart, partSrtDownload, transcriptionBlocks,
  planAiEdit, aiEditSrtDownload, verifyAiEdit, normalizeIntroOutro, offsetCues, ruleBasedIntroOutro,
  normalizeExportMode, exportModePlan, detectSubtitleLanguage, splitCuesAtCut, planAlignedSplit, planAlignedVideoParts,
  recommendCut, scanPageState, assistantReply, powerDirectorMcpGuide, powerDirectorMcpInstructionFile, ASSISTANT_TOPICS, normalizeBrandKit, introImagePrompt, titleCardFrame, titleLineRatio, wrapTitleLines, thumbnailTitle, summarizeCues, transcriptParagraphs,
  searchCommandPalette, normalizeTacks, addTack, removeTack, batchChangeSummary, serializeProject, projectFileDownload, parseProjectFile, COMMAND_PALETTE_COMMANDS,
  TEMPLATE_CATEGORIES, filterTemplates, normalizeTemplateSettings, templateSettingsText,
  normalizeIntroLayers, serializeIntroLayers, parseIntroLayers, EFFECT_LEVELS, normalizeEffectLevel, effectMotion, introFadeAlpha,
  cutCandidates, snapToCut, CREDIT_ENTRIES, creditsDownload,
  processingLocationNotice, extractTermCandidates, mergeGlossaryTerms, translationReflection,
  setReferenceModel, referenceTranslationMemoryLookup, referenceCorrectionSuggestions, editingStyleProfile, editingStyleSummary, applyEditingStyle, editingStyleSkillMarkdown, shiftCues, estimateSyncOffset, estimateSyncOffsetFromSamples, cuesToAss, assDownload, convertSubtitleFormat, parseAss, parseSubtitleFile, SUBTITLE_STYLE_PRESETS, subtitleStylePreset,
} from './lib.js';

let passed = 0;
const pendingChecks = [];
function check(name, fn) {
  fn();
  passed++;
  console.log(`通過 ${name}`);
}
function checkAsync(name, fn) {
  pendingChecks.push((async () => {
    await fn();
    passed++;
    console.log(`通過 ${name}`);
  })());
}

check('字幕清理不要句號、英文數字前後不加空格', () => {
  assert.equal(cleanCueText('今天講 AI 字幕，共 3 個重點。'), '今天講AI字幕，共3個重點');
});

check('SRT時間格式正確', () => {
  assert.equal(formatSrtTime(3661.234), '01:01:01,234');
  assert.equal(formatSrtTime(3), '00:00:03,000');
});

check('SRT匯出含BOM且中文不亂碼、無標示符號', () => {
  const cues = [{ id: 'a', start: 3, end: 6.297, text: '帶毛孩回家，只需要一天的衝動' }];
  const blobText = '\ufeff' + cuesToSrt(cues);
  const bytes = Buffer.from(blobText, 'utf8');
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], '開頭應為UTF-8 BOM');
  assert.ok(blobText.includes('帶毛孩回家'));
  assert.ok(blobText.includes('00:00:03,000 --> 00:00:06,297'));
  assert.ok(!blobText.includes('<mark'));
});

check('VTT匯出格式', () => {
  const vtt = cuesToVtt([{ id: 'a', start: 0, end: 2, text: '測試' }]);
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes('00:00:00.000 --> 00:00:02.000'));
});

check('匯入SRT與TXT', () => {
  const srt = parseSrt('1\n00:00:01,000 --> 00:00:03,000\n第一句\n\n2\n00:00:04,000 --> 00:00:06,000\n第二句\n');
  assert.equal(srt.length, 2);
  assert.equal(srt[1].start, 4);
  const txt = parseTxtTranscript('[00:05] 有時間的一句\n沒有時間的一句');
  assert.equal(txt[0].start, 5);
  assert.equal(txt.length, 2);
});

check('分段重複句去重', () => {
  const cues = dedupeCues([
    { id: '1', start: 19, end: 23.8, text: '陪他一輩子不是一般的寵物記錄網站' },
    { id: '2', start: 23.8, end: 27, text: '而是一套照護壓力預警不知道該怎麼安排陪他一輩子不是一般的寵物記錄網站' },
    { id: '3', start: 27, end: 32, text: '而是一套照護壓力預警與重新規劃系統' },
  ]);
  assert.equal(cues.length, 2);
});

check('normalizeCues切長句與修重疊', () => {
  const cues = normalizeCues([
    { start: 0, end: 10, text: '這是一句非常非常長的字幕需要被拆開來不然觀眾會來不及看完這一整句話的內容' },
    { start: 9, end: 12, text: '下一句' },
  ]);
  assert.ok(cues.length >= 3);
  for (let i = 0; i < cues.length - 1; i++) assert.ok(cues[i].end <= cues[i + 1].start + 0.001);
});

check('一鍵刪贅詞預覽與刪除，預設只刪語氣詞', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '嗯，那個我們今天啊，要講的是嗯嗯，書法e動' },
    { id: '2', start: 4, end: 8, text: '然後這個方法，就是說很重要' },
  ];
  const preview = fillerPreview(cues, ['interjection']);
  assert.ok(preview.total >= 3, `應刪至少3個語氣詞，實際${preview.total}`);
  const cleaned = cleanFillersFromText(cues[0].text, ['interjection']);
  assert.ok(!cleaned.text.includes('嗯'));
  assert.ok(cleaned.text.includes('那個'), '那個不預設刪除');
  assert.ok(cleaned.text.includes('書法e動'));
  const cleaned2 = cleanFillersFromText(cues[1].text, ['interjection']);
  assert.equal(cleaned2.text, cues[1].text, '然後與就是說不預設刪除');
  const cleaned3 = cleanFillersFromText(cues[1].text, ['connector']);
  assert.ok(!cleaned3.text.startsWith('然後'));
  console.log(`  贅詞例子 刪前：${cues[0].text}`);
  console.log(`  贅詞例子 刪後：${cleaned.text}`);
});

check('詞庫近似比對抓同音錯字', () => {
  const glossary = parseGlossary('終養承諾\n健檢\n飼養成本');
  const hits = glossaryNearMisses('把中養承諾拆成每天做得到的計畫', glossary);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].found, '中養承諾');
  assert.equal(hits[0].suggestion, '終養承諾');
  const hits2 = glossaryNearMisses('先做承諾漸檢', glossary);
  assert.ok(hits2.some((h) => h.suggestion === '健檢'));
});

check('專有名詞、數字、年份、英文標示', () => {
  const segs = highlightSegments('2026年講AI字幕與書法e動，共3個重點', ['書法e動']);
  const marked = segs.filter((s) => s.mark).map((s) => s.text);
  assert.ok(marked.includes('書法e動'));
  assert.ok(marked.some((t) => t.includes('2026')));
  assert.ok(marked.some((t) => t.includes('AI')));
});

check('確認清單分類：專有名詞錯誤、口誤、贅詞、品質', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '把中養承諾拆成計畫' },
    { id: '2', start: 4, end: 8, text: '不對，我是說三十天，不對是十四天' },
    { id: '3', start: 12, end: 13, text: '嗯啊嗯，這句太擠了' },
    { id: '4', start: 13, end: 30, text: '這是一句顯示時間太久而且內容也非常非常長的字幕觀眾根本來不及看完' },
  ];
  const issues = detectIssues(cues, ['終養承諾']);
  const cats = new Set(issues.map((i) => i.category));
  assert.ok(cats.has('term'), '應有疑似專有名詞錯誤');
  assert.ok(cats.has('slip'), '應有疑似老師口誤');
  assert.ok(cats.has('filler'), '應有贅詞或停頓');
  assert.ok(cats.has('quality'), '應有字幕品質');
  const term = issues.find((i) => i.category === 'term');
  assert.ok(term.suggestion.includes('終養承諾'));
  assert.ok(term.reason.includes('AI同音聽錯'));
});

check('章節候選依長停頓與段落詞', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '今天先介紹課程' },
    { id: '2', start: 9, end: 13, text: '接下來講第二部分' },
    { id: '3', start: 13, end: 17, text: '內容繼續' },
  ];
  const chapters = chapterCandidates(cues);
  assert.ok(chapters.length >= 2);
  assert.equal(chapters[1].start, 9);
});


check('逐字時間戳組成字幕句', () => {
  const cues = wordsToCues([
    { start: 3.28, end: 3.56, text: '毛' }, { start: 3.56, end: 3.76, text: '孩' },
    { start: 3.76, end: 4.34, text: '回家' }, { start: 6.7, end: 6.92, text: '陪' },
    { start: 6.92, end: 7.32, text: '他一' },
  ]);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 3.28);
  assert.equal(cues[1].text, '陪他一');
});


check('廢話精簡三種強度', () => {
  const text = '嗯，那個我們今天要講書法e動，對不對';
  const conservative = trimText(text, 'conservative', ['書法e動']);
  assert.ok(!conservative.text.includes('嗯'));
  assert.ok(conservative.text.includes('那個'), '保守不刪句首那個');
  assert.ok(conservative.text.includes('對不對'), '保守不刪贅句');
  const concise = trimText(text, 'concise', ['書法e動']);
  assert.ok(!concise.text.includes('那個'));
  assert.ok(!concise.text.includes('對不對'));
  assert.ok(concise.text.includes('書法e動'), '專有名詞不可刪');
  console.log(`  精簡例子 刪前：${text}`);
  console.log(`  精簡例子 刪後：${concise.text}`);
});

check('廢話精簡刪贅句與重講前半句', () => {
  const a = trimText('然後就是說，這個方法很重要，你知道嗎', 'concise');
  assert.ok(!a.text.includes('然後') && !a.text.includes('就是說') && !a.text.includes('你知道嗎'));
  const b = trimText('我們今天要講，我們今天要講的是文字的生命律動', 'concise', ['文字的生命律動']);
  assert.equal(b.text, '我們今天要講的是文字的生命律動');
  const cues = [
    { id: '1', start: 0, end: 3, text: '我們今天要講' },
    { id: '2', start: 3, end: 8, text: '我們今天要講的是書法e動' },
  ];
  const preview = trimPreview(cues, 'concise', ['書法e動']);
  assert.ok(preview.autoItems.some((it) => it.category === 'restart'));
  assert.equal(applyTrim(cues, preview).length, 1);
});

check('強力精簡整句只標記不一鍵全刪', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '書法e動是這門課的核心' },
    { id: '2', start: 4, end: 8, text: '書法e動是這門課的核心' },
    { id: '3', start: 8, end: 12, text: '題外話，昨天我去喝咖啡塞車' },
    { id: '4', start: 12, end: 16, text: '接下來講筆法' },
  ];
  const preview = trimPreview(cues, 'strong', ['書法e動']);
  assert.ok(preview.wholeSentenceCount >= 2, `整句候選應至少2句，實際${preview.wholeSentenceCount}`);
  assert.ok(preview.wholeCandidates.every((it) => it.autoApply === false));
  assert.equal(applyTrim(cues, preview).length, 4, '一鍵精簡不可刪整句候選');
  const issues = detectIssues(cues, ['書法e動']);
  assert.ok(issues.some((i) => i.category === 'trim' && i.action === 'delete-cue'));
});

check('廢話精簡保護專有名詞數字年份否定與條件句', () => {
  const glossary = ['書法e動', '文字的生命律動'];
  const cases = [
    '嗯，那個2026年書法e動不是不能做，如果沒有完成就不要交，對不對',
    '然後文字的生命律動共3個重點，只要沒有缺交就不會被扣分，你知道嗎',
    '嗯，十四天內不要重錄，除非老師說不行，好不好',
  ];
  for (const text of cases) {
    const out = trimText(text, 'strong', glossary).text;
    for (const keep of ['書法e動', '文字的生命律動', '2026年', '3個', '十四天', '不是', '不能', '如果', '沒有', '不要', '只要', '不會', '除非']) {
      if (text.includes(keep)) assert.ok(out.includes(keep), `「${keep}」不可被刪，刪後：${out}`);
    }
    console.log(`  保護例子 刪後：${out}`);
  }
  // 離題候選若含受保護內容，不標記整句刪除
  const cues = [{ id: '1', start: 0, end: 4, text: '題外話，2026年書法e動不能缺交' }];
  assert.equal(trimPreview(cues, 'strong', glossary).wholeSentenceCount, 0);
});

check('廢話預覽統計與原話精簡雙版SRT', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '嗯，那個我們今天要講書法e動，對不對' },
    { id: '2', start: 4, end: 8, text: '然後這個方法很重要，你知道嗎' },
  ];
  const preview = trimPreview(cues, 'concise', ['書法e動']);
  assert.ok(preview.wordCount >= 4);
  assert.equal(preview.sentenceCount, 2);
  assert.ok(preview.charSaved > 0);
  const trimmed = applyTrim(cues, preview);
  const originalSrt = '\ufeff' + cuesToSrt(cues);
  const trimmedSrt = '\ufeff' + cuesToSrt(trimmed);
  for (const srt of [originalSrt, trimmedSrt]) {
    assert.deepEqual([...Buffer.from(srt, 'utf8').slice(0, 3)], [0xef, 0xbb, 0xbf]);
  }
  assert.ok(originalSrt.includes('對不對'));
  assert.ok(!trimmedSrt.includes('對不對'));
});

check('自動整理去重切句刪嗯啊並產生確認清單', () => {
  const processed = autoProcessCues([
    { start: 0, end: 4, text: '嗯，把中養承諾拆成每天做得到的計畫' },
    { start: 4, end: 8, text: '嗯，把中養承諾拆成每天做得到的計畫' },
    { start: 8, end: 12, text: '啊，2026年書法e動共3個重點' },
  ], ['終養承諾', '書法e動']);
  assert.equal(processed.cues.length, 2, '重複句應去重');
  assert.ok(!processed.cues.some((c) => c.text.includes('嗯')));
  assert.ok(processed.cues[0].text.includes('中養承諾'), '疑似專有名詞不可自動改');
  assert.ok(processed.issues.some((i) => i.category === 'term' && i.suggestion.includes('終養承諾')));
  assert.ok(processed.cues[1].text.includes('2026年') && processed.cues[1].text.includes('書法e動'));
  assert.ok(processed.removedCount >= 2);
});

check('自動完成SRT檔名與BOM', () => {
  const file = srtDownload([{ id: '1', start: 0, end: 2, text: '測試' }], '第1週課程.mp4');
  assert.equal(file.filename, '第1週課程-字幕.srt');
  assert.deepEqual([...Buffer.from(file.text, 'utf8').slice(0, 3)], [0xef, 0xbb, 0xbf]);
});

check('自動進度短狀態與百分比', () => {
  assert.equal(
    formatAutoProgress({ index: 1, total: 3, phase: '辨識中', percent: 45.4, block: 3, totalBlocks: 10 }),
    '2/3支 辨識中 3/10段 45%',
  );
  assert.equal(formatAutoProgress({ phase: '整理中', percent: 100 }), '整理中 100%');
});


check('使用者自訂刪除詞與替換規則解析', () => {
  assert.deepEqual(DEFAULT_DELETE_WORDS, ['嗯', '啊', '呃', '欸', '好']);
  const rules = parseUserRules('嗯\n那個\n嗯\n\n', '中養承諾→終養承諾\n壞規則\nAI -> 人工智慧\n中養承諾→終養承諾');
  assert.deepEqual(rules.deleteWords, ['嗯', '那個']);
  assert.deepEqual(rules.replacements, [
    { from: '中養承諾', to: '終養承諾' },
    { from: 'AI', to: '人工智慧' },
  ]);
});

check('使用者規則先替換再刪除且不連鎖替換', () => {
  const rules = parseUserRules('嗯', '恩→嗯\n嗯→好');
  const result = applyUserRulesToText('恩，我們開始', rules);
  assert.equal(result.text, '我們開始', '恩先替換成嗯，再依刪除詞刪掉');
  assert.equal(result.replacedCount, 1);
  assert.equal(result.deletedCount, 1);
  const noCascade = applyUserRulesToText('甲開始', parseUserRules('', '甲→乙\n乙→丙'));
  assert.equal(noCascade.text, '乙開始', '替換結果不連鎖套用下一條');
});

check('刪除詞由使用者決定，清空後不強制刪嗯啊', () => {
  const cues = [{ id: '1', start: 0, end: 4, text: '嗯，我們今天啊，要講書法e動' }];
  const onlyUm = userRulesPreview(cues, parseUserRules('嗯', ''), ['書法e動']);
  assert.equal(onlyUm.items[0].after, '我們今天啊，要講書法e動');
  assert.equal(onlyUm.deletedCount, 1);
  const cleared = userRulesPreview(cues, parseUserRules('', ''), ['書法e動']);
  assert.equal(cleared.items.length, 0);
  assert.equal(cleared.deletedCount, 0);
  assert.equal(applyUserRules(cues, cleared)[0].text, cues[0].text);
});

check('排除法，單獨的好刪，好多好像等詞組不刪', () => {
  const rules = parseUserRules('嗯\n啊\n呃\n欸\n好', '');
  const cases = [
    // 單獨出現，刪
    ['好，我們開始', '我們開始'],
    ['好', ''],
    ['好。', ''],
    ['嗯好，我們開始', '我們開始'],
    ['好嗯，我們開始', '我們開始'],
    ['好啊，我們開始', '我們開始'],
    ['好好，我們開始', '我們開始'],
    ['我們先複習，好，接下來看新的', '我們先複習，接下來看新的'],
    // 沒標點的轉場，刪
    ['好接下來我們看第二個重點', '接下來我們看第二個重點'],
    ['好現在開始上課', '現在開始上課'],
    ['好我們先複習一下', '我們先複習一下'],
    // 詞組，保留
    ['好多同學都來了', '好多同學都來了'],
    ['好像是這樣', '好像是這樣'],
    ['這個方法很好用', '這個方法很好用'],
    ['好好學習天天向上', '好好學習天天向上'],
    ['好不好', '好不好'],
    ['這樣好嗎', '這樣好嗎'],
    ['好了，我們開始', '好了，我們開始'],
    ['今天天氣真好', '今天天氣真好'],
    ['好天氣適合出門', '好天氣適合出門'],
    ['他是好朋友', '他是好朋友'],
    ['嗯，好多同學好像都懂了', '好多同學好像都懂了'],
  ];
  for (const [before, after] of cases) {
    assert.equal(applyUserRulesToText(before, rules).text, after, `使用者規則：${before}`);
    assert.equal(cleanFillersFromText(before, ['interjection']).text, after, `內建贅詞：${before}`);
  }
  assert.equal(isStandaloneFillerAt('好，我們', 0, '好'), true);
  assert.equal(isStandaloneFillerAt('好多同學', 0, '好'), false);
  assert.equal(isStandaloneFillerAt('好像', 0, '好'), false);
  // 其他自訂單字同原則，對不對不刪，單獨的對刪，啊哈、嗯哼詞組不刪
  assert.equal(applyUserRulesToText('對，我們開始', parseUserRules('對', '')).text, '我們開始');
  assert.equal(applyUserRulesToText('對不對', parseUserRules('對', '')).text, '對不對');
  assert.equal(cleanFillersFromText('啊哈，嗯哼', ['interjection']).text, '啊哈，嗯哼');
  // 預設規則與自動整理都套排除法
  const processed = autoProcessCues([
    { start: 0, end: 4, text: '好，好多同學都到了' },
    { start: 4, end: 8, text: '好像大家都懂了' },
  ], []);
  assert.ok(processed.cues.some((c) => c.text.includes('好多同學')));
  assert.ok(processed.cues.some((c) => c.text.includes('好像大家')));
  assert.ok(!processed.cues.some((c) => c.text.startsWith('好，')));
  // 整句只有好，AI剪片當贅詞句
  const plan = planAiEdit([
    { id: '1', start: 0, end: 1, text: '好' },
    { id: '2', start: 1, end: 5, text: '好多同學都到了' },
  ], 5, {});
  assert.equal(plan.fillerCount, 1);
});

check('詞庫專有名詞不被刪除規則誤刪', () => {
  const rules = parseUserRules('e\n書法e動\n嗯', '');
  const result = applyUserRulesToText('嗯，書法e動與e課程', rules, ['書法e動']);
  assert.equal(result.text, '書法e動與課程');
  assert.equal(result.deletedCount, 2, '只刪句首嗯與詞庫外的e');
});

check('使用者規則預覽統計與套用', () => {
  const cues = [
    { id: '1', start: 0, end: 4, text: '嗯，中養承諾啊' },
    { id: '2', start: 4, end: 8, text: '中養承諾很重要' },
    { id: '3', start: 8, end: 12, text: '沒有要改' },
  ];
  const preview = userRulesPreview(cues, parseUserRules('嗯\n啊', '中養承諾→終養承諾'), ['終養承諾']);
  assert.equal(preview.deletedCount, 2);
  assert.equal(preview.replacedCount, 2);
  assert.equal(preview.sentenceCount, 2);
  assert.deepEqual(applyUserRules(cues, preview).map((cue) => cue.text), [
    '終養承諾',
    '終養承諾很重要',
    '沒有要改',
  ]);
});

check('自動完成照使用者規則刪除與替換', () => {
  const processed = autoProcessCues([
    { start: 0, end: 4, text: '嗯，中養承諾啊，書法e動' },
    { start: 4, end: 8, text: '那個我們繼續啊' },
  ], ['終養承諾', '書法e動'], parseUserRules('嗯\n那個', '中養承諾→終養承諾'));
  assert.equal(processed.cues[0].text, '終養承諾啊，書法e動', '使用者沒列啊就保留');
  assert.equal(processed.cues[1].text, '我們繼續啊');
  assert.equal(processed.deletedCount, 2);
  assert.equal(processed.replacedCount, 1);
  assert.equal(processed.affectedCount, 2);
  assert.ok(processed.originalCues[0].text.includes('中養承諾'), '原稿保留供還原');
});

checkAsync('多支自動排隊失敗續跑', async () => {
  const order = [];
  const queue = await runAutoQueue(['a.mp4', 'b.mp4', 'c.mp4'], async (file) => {
    order.push(file);
    if (file === 'b.mp4') throw new Error('讀取失敗');
    return { cues: [{ text: file }] };
  });
  assert.deepEqual(order, ['a.mp4', 'b.mp4', 'c.mp4']);
  assert.equal(queue.completed, 2);
  assert.equal(queue.failed, 1);
  assert.equal(queue.results[1].status, 'failed');
  assert.equal(queue.results[2].status, 'complete');
  assert.equal(queue.paused, false);
});

checkAsync('自動排隊中斷後可繼續', async () => {
  const first = await runAutoQueue(['a.mp4', 'b.mp4'], async (file, index) => (
    index === 0 ? { status: 'paused' } : { status: 'complete' }
  ));
  assert.equal(first.paused, true);
  assert.equal(first.nextIndex, 0);
  const done = [];
  const second = await runAutoQueue(['a.mp4', 'b.mp4'], async (file) => {
    done.push(file);
    return { status: 'complete' };
  }, { startIndex: first.nextIndex });
  assert.deepEqual(done, ['a.mp4', 'b.mp4']);
  assert.equal(second.completed, 2);
  assert.equal(second.paused, false);
});

check('語言可同時勾中英加中泰', () => {
  assert.deepEqual(normalizeTranslationTargets(['en', 'th', 'en', 'zh']), ['en', 'th']);
});

check('雙語SRT中文上譯文下、檔名與BOM', () => {
  const cues = [{
    id: '1', start: 1, end: 4, text: '今天講書法e動',
    translations: { en: 'Today we discuss 書法e動', th: 'วันนี้เราจะพูดถึง 書法e動' },
  }];
  const en = bilingualSrtDownload(cues, '課程影片.mp4', 'en');
  const th = bilingualSrtDownload(cues, '課程影片.mp4', 'th');
  assert.equal(en.filename, '課程影片-中英.srt');
  assert.equal(th.filename, '課程影片-中泰.srt');
  assert.deepEqual([...Buffer.from(en.text, 'utf8').slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.ok(cuesToBilingualSrt(cues, 'en').includes('今天講書法e動\nToday we discuss 書法e動'));
  assert.ok(cuesToBilingualSrt(cues, 'th').includes('今天講書法e動\nวันนี้เราจะพูดถึง 書法e動'));
});

check('詞庫固定譯法與數字年份保護還原', () => {
  const glossary = parseGlossaryEntries('書法e動=Calligraphy e-Movement');
  const protectedText = protectTranslationText('書法e動在2026年有30分鐘課程', glossary);
  assert.ok(!protectedText.text.includes('2026年'));
  const restored = restoreProtectedText('X0X has a X1X lesson in X2X', protectedText.tokens);
  assert.equal(restored.text, 'Calligraphy e-Movement has a 2026年 lesson in 30分鐘');
  assert.equal(restored.missing.length, 0);
});

check('翻譯檢查抓數字否定條件專名空白照抄與長度', () => {
  const glossary = parseGlossaryEntries('書法e動');
  const codes = (source, translated, lang = 'en') =>
    validateTranslation(source, translated, lang, glossary).map((issue) => issue.code);
  assert.ok(codes('2026年不能只看30分鐘', 'Only watch it in 2025').includes('missing-number'));
  assert.ok(codes('2026年不能只看30分鐘', 'Only watch 30分鐘 in 2026年').includes('missing-negation'));
  assert.ok(codes('如果下雨就不能上課', 'Class is cancelled').includes('missing-condition'));
  assert.ok(codes('今天講書法e動的文字生命', 'Today is about calligraphy and life').includes('missing-term'));
  assert.ok(codes('今天講書法e動', '').includes('blank'));
  assert.ok(codes('今天講書法e動', '今天講書法e動').includes('copied-chinese'));
  assert.ok(codes('這是一段需要完整翻譯的課程說明文字', 'OK').includes('length'));
  assert.ok(codes('如果不能完成就不要送出', 'ส่งออกตอนนี้', 'th').includes('missing-negation'));
  assert.equal(validateTranslation(
    '如果2026年不能完成書法e動，就不要送出30分鐘版本',
    'If 書法e動 cannot be completed in 2026年, do not submit the 30分鐘 version',
    'en', glossary,
  ).length, 0);
});

check('回譯檢查抓漏否定數字與專名', () => {
  const issues = validateBackTranslation(
    '2026年不能刪除書法e動的30分鐘內容',
    '2026年刪除書法e動內容',
    parseGlossaryEntries('書法e動'),
  );
  assert.ok(issues.some((issue) => issue.code === 'back-negation'));
  assert.ok(issues.some((issue) => issue.code === 'back-number'));
});

checkAsync('翻譯流程逐句進度、失敗保留中文並繼續', async () => {
  const cues = [
    { id: '1', start: 0, end: 3, text: '今天講書法e動' },
    { id: '2', start: 3, end: 6, text: '第二句會失敗' },
    { id: '3', start: 6, end: 9, text: '第三句繼續完成' },
  ];
  const progress = [];
  const result = await translateCues(cues, ['en', 'th'], async (text, lang) => {
    if (text.includes('第二句')) throw new Error('模型失敗');
    return lang === 'en' ? `Translated ${text} with enough words` : `แปลแล้ว ${text} อย่างครบถ้วน`;
  }, {
    glossary: parseGlossaryEntries('書法e動'),
    onProgress: ({ percent }) => progress.push(percent),
  });
  assert.equal(result.total, 6);
  assert.equal(result.translated, 4);
  assert.equal(result.failed, 2);
  assert.equal(result.cues[1].text, '第二句會失敗');
  assert.equal(result.cues[1].translations.en, '');
  assert.equal(result.cues[1].translationStatus.en, 'failed');
  assert.ok(result.cues[2].translations.en.includes('第三句'));
  assert.equal(progress[progress.length - 1], 100);
  const issues = translationCheckIssues(result.cues, ['en', 'th']);
  assert.ok(issues.some((issue) => issue.cueId === '2' && issue.reason.includes('未翻譯')));
  assert.ok(cuesToBilingualSrt(result.cues, 'en').includes('第二句會失敗\n'));
});

checkAsync('翻譯檢查不過集中列確認清單並回譯核對', async () => {
  const cues = [{ id: '1', start: 0, end: 4, text: '如果2026年不能完成，就不要送出' }];
  const result = await translateCues(cues, ['en'], async () => 'Submit it in 2026年', {
    backTranslator: async () => '在2026年送出',
  });
  assert.equal(result.cues[0].translationStatus.en, 'check');
  const issues = translationCheckIssues(result.cues, ['en']);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].category, 'translation');
  assert.ok(issues[0].reason.includes('疑似漏否定詞'));
  assert.ok(issues[0].reason.includes('疑似漏條件句'));
  assert.ok(issues[0].reason.includes('回譯疑似漏否定'));
  assert.equal(issues[0].backTranslation, '在2026年送出');
});

checkAsync('匯入中文SRT後翻譯保留原時間軸', async () => {
  const imported = parseSrt(`1
00:00:01,500 --> 00:00:04,250
今天講書法e動

2
00:00:05,000 --> 00:00:08,000
2026年不能只看30分鐘
`);
  const result = await translateCues(imported, ['en'], async (text) =>
    text.includes('X0X') && text.includes('X1X')
      ? 'In X0X, do not watch only X1X of it'
      : 'Today we discuss X0X in this lesson', {
    glossary: parseGlossaryEntries('書法e動'),
  });
  assert.equal(result.cues[0].start, 1.5);
  assert.equal(result.cues[0].end, 4.25);
  assert.equal(result.cues[1].start, 5);
  const file = bilingualSrtDownload(result.cues, '匯入字幕.srt', 'en');
  assert.equal(file.filename, '匯入字幕-中英.srt');
  assert.ok(file.text.includes('00:00:01,500 --> 00:00:04,250\n今天講書法e動\nToday we discuss 書法e動'));
  assert.ok(file.text.includes('00:00:05,000 --> 00:00:08,000\n2026年不能只看30分鐘\nIn 2026年, do not watch only 30分鐘'));
});

check('匯入既有雙語SRT保留譯文', () => {
  const cues = parseSrt(`1
00:00:01,000 --> 00:00:03,000
今天講書法e動
Today we discuss 書法e動
`);
  assert.equal(cues[0].text, '今天講書法e動');
  assert.equal(cues[0].translations.en, 'Today we discuss 書法e動');
  assert.equal(cues[0].translationStatus.en, 'ok');
});


check('自然斷句接碎句重切，中文一行不超過15字', () => {
  const input = [
    { id: '1', start: 54.66, end: 61.74, text: '裡面的價值有5億的價值奧德賽公司宣稱這是他們找到' },
    { id: '2', start: 61.74, end: 66.88, text: '的所以他們應該屬於他們的財寶可是西班牙政府認為' },
    { id: '3', start: 66.88, end: 70, text: '這個已經是已經可以找到這個船的' },
    { id: '4', start: 70.86, end: 76.12, text: '船艦的這個船東因此應該歸屬西班牙後來纏送了五年' },
    { id: '5', start: 76.12, end: 76.48, text: '之後' },
  ];
  const cues = naturalSegmentCues(input);
  console.log(`  自然斷句例子：${cues.map((c) => c.text).join('／')}`);
  assert.equal(MAX_CHINESE_LINE_CHARS, 15);
  for (const cue of cues) {
    for (const line of cue.text.split('\n')) assert.ok([...line].length <= 15, `超過15字：${line}`);
    assert.ok(!['之後', '的', '了', '所以', '因此'].includes(cue.text), `孤零零碎句：${cue.text}`);
    assert.ok(!/^[的了嗎呢吧]/.test(cue.text), `句首孤字：${cue.text}`);
    assert.ok(!/(所以|因此|可是|但是|因為|後來)$/.test(cue.text), `句尾轉折詞孤立：${cue.text}`);
    assert.ok(cue.end - cue.start >= 0.99, `每句至少約1秒：${cue.text} ${cue.end - cue.start}`);
  }
  for (let i = 0; i < cues.length - 1; i++) assert.ok(cues[i].end <= cues[i + 1].start + 0.001, '時間不可重疊');
  assert.equal(cues[0].start, 54.66, '總開始不變');
  assert.equal(cues[cues.length - 1].end, 76.48, '總結束不變');
  assert.equal(cues.map((c) => c.text).join(''), input.map((c) => c.text).join(''), '不刪字不改字');
  assert.ok(cues.some((c) => c.text.startsWith('奧德賽公司')));
  assert.ok(cues.some((c) => c.text.startsWith('所以')));
  assert.ok(cues.some((c) => c.text.startsWith('可是')));
  assert.ok(cues[cues.length - 1].text.endsWith('之後'));
  // 自動完成也預設自然斷句
  const processed = autoProcessCues(input, [], parseUserRules('', ''));
  assert.ok(processed.cues.every((cue) => [...cue.text].length <= 15));
  assert.ok(!processed.cues.some((cue) => cue.text === '之後'));
});

check('短碎句併入前後句與匯出逐行15字', () => {
  const cues = naturalSegmentCues([
    { id: '1', start: 0, end: 3, text: '我們先看這張圖' },
    { id: '2', start: 3, end: 3.4, text: '之後' },
    { id: '3', start: 3.4, end: 7, text: '再來討論大家剛剛提出來的問題' },
    { id: '4', start: 7, end: 7.3, text: '了' },
  ]);
  assert.ok(!cues.some((cue) => ['之後', '了'].includes(cue.text)));
  assert.ok(cues.every((cue) => [...cue.text].length <= 15));
  const long = '今天我們要講的是書法e動這門課的文字生命律動所以大家要先看第一單元的內容';
  for (const line of wrapChineseText(long, ['書法e動']).split('\n')) {
    assert.ok([...line].length <= 15, `匯出行超過15字：${line}`);
  }
  const srt = cuesToSrt([{ id: 'x', start: 0, end: 9, text: long }]);
  for (const line of srt.split('\n')) {
    if (/[\u3400-\u9fff]/.test(line)) assert.ok([...line].length <= 15, `SRT行超過15字：${line}`);
  }
  assert.ok(naturalSplitText(long, ['書法e動']).every((part) => [...part].length <= 15));
});

checkAsync('匯入中文SRT自然斷句後才翻譯，雙語中文逐行15字', async () => {
  const imported = parseSrt(`1
00:00:54,660 --> 00:01:01,740
裡面的價值有5億的價值奧德賽公司宣稱這是他們找到

2
00:01:01,740 --> 00:01:06,880
的所以他們應該屬於他們的財寶可是西班牙政府認為

3
00:01:16,120 --> 00:01:16,480
之後
`);
  const segmented = naturalSegmentCues(imported);
  assert.ok(segmented.every((cue) => [...cue.text].length <= 15));
  assert.ok(!segmented.some((cue) => cue.text === '之後'));
  const result = await translateCues(segmented, ['en'], async (text) => `Translated: ${text} in full`);
  const srt = cuesToBilingualSrt(result.cues, 'en');
  for (const block of srt.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n').slice(2);
    assert.ok(lines.length >= 2, '雙語應有中文與譯文');
    for (const line of lines.slice(0, -1)) {
      assert.ok([...line].length <= 15, `雙語中文行超過15字：${line}`);
    }
    assert.ok(lines[lines.length - 1].startsWith('Translated:'), '譯文在中文下方');
  }
});


check('自然斷句語意詞組斷點，多組人工可讀', () => {
  const cases = [
    '裡面的價值有5億的價值奧德賽公司宣稱這是他們找到的所以他們應該屬於他們的財寶可是西班牙政府認為這個已經是已經可以找到這個船的船艦的這個船東因此應該歸屬西班牙後來纏送了五年之後',
    '我們先看這張圖之後再來討論大家剛剛提出來的問題了',
    '老師說這門課最重要的是觀察紀錄所以同學每週都要上傳照片和心得',
    '這個方法可以幫助學生整理思緒但是需要老師先示範一次給大家看',
  ];
  for (const text of cases) {
    const parts = naturalSplitText(text);
    console.log(`  斷句：${parts.join('／')}`);
    assert.equal(parts.join(''), text, '不改字不刪字');
    for (const part of parts) {
      assert.ok([...part].length <= 15, `超過15字：${part}`);
      assert.ok([...part].length >= 4, `太碎：${part}`);
      assert.ok(!/^[的了嗎呢吧]/.test(part), `句首孤字：${part}`);
      assert.ok(!/(所以|因此|可是|但是|因為|這個|那個|一個|不能|都要)$/.test(part), `句尾切開詞組：${part}`);
      assert.ok(!['之後', '的', '了'].includes(part), `孤零零碎句：${part}`);
    }
  }
  const screenshot = naturalSplitText(cases[0]);
  assert.ok(screenshot.some((p) => p.startsWith('奧德賽公司宣稱')), '機構主詞不斷開');
  assert.ok(screenshot.some((p) => p.startsWith('可是西班牙政府')), '轉折詞前斷');
  assert.ok(screenshot[screenshot.length - 1].endsWith('五年之後'), '之後併回前句');
  assert.ok(!screenshot.some((p) => p.startsWith('的')), '無句首的');
});

check('自然斷句後時間自動對齊，總起訖不變不重疊', () => {
  const cues = naturalSegmentCues([
    { id: '1', start: 10, end: 18, text: '裡面的價值有5億的價值奧德賽公司宣稱這是他們找到' },
    { id: '2', start: 18, end: 24, text: '的所以他們應該屬於他們的財寶可是西班牙政府認為' },
  ], [], { force: true });
  assert.equal(cues[0].start, 10);
  assert.equal(cues[cues.length - 1].end, 24);
  for (let i = 0; i < cues.length; i++) {
    assert.ok(cues[i].end > cues[i].start, '每句時間遞增');
    if (i > 0) assert.ok(cues[i].start >= cues[i - 1].end - 0.001, '不重疊');
  }
});

check('空檔偵測保留原時間，確認清單列空檔，匯出不含空檔標示', () => {
  const input = [
    { id: 'a', start: 0, end: 2, text: '第一句話說完了' },
    { id: 'b', start: 5.5, end: 8, text: '第二句話開始了' },
    { id: 'c', start: 8.4, end: 10, text: '第三句接著說' },
  ];
  const gaps = detectCueGaps(input);
  assert.equal(gaps.length, 2);
  assert.equal(gaps[0].seconds, 3.5);
  assert.equal(gaps[0].large, true);
  assert.equal(gaps[1].large, false);
  const segmented = naturalSegmentCues(input, [], { force: true });
  const segGaps = detectCueGaps(segmented);
  assert.ok(segGaps.some((g) => g.large && Math.abs(g.seconds - 3.5) < 0.01), '大空檔保留不填滿');
  const gapIssues = detectIssues(segmented).filter((i) => i.category === 'gap');
  assert.equal(gapIssues.length, 1);
  assert.equal(gapIssues[0].gapSeconds, 3.5);
  assert.match(gapIssues[0].reason, /空3\.5秒/);
  for (const exported of [cuesToSrt(segmented), cuesToVtt(segmented), cuesToTxt(segmented)]) {
    assert.ok(!exported.includes('空檔'), '匯出不含空檔標示');
  }
});

check('預計時間依速度估算，剛開始顯示計算中', () => {
  assert.equal(estimateEtaSeconds({ done: 0, total: 10, elapsedMs: 5000 }), null);
  assert.equal(formatEta(null), '預計計算中');
  assert.equal(formatEta(estimateEtaSeconds({ done: 5, total: 10, elapsedMs: 60000 })), '預計1分鐘');
  assert.equal(formatEta(30), '預計30秒');
  assert.match(formatAutoProgress({ phase: '辨識中', percent: 50, block: 5, totalBlocks: 10, etaSeconds: 180 }), /預計3分鐘/);
  assert.match(formatAutoProgress({ phase: '翻譯中', percent: 10, block: 2, totalBlocks: 20, etaSeconds: null, unit: '句' }), /2\/20句.*預計計算中/);
});

checkAsync('翻譯批次處理，回譯只查有問題句', async () => {
  const cues = [
    { id: '1', start: 0, end: 2, text: '今天天氣很好' },
    { id: '2', start: 2, end: 4, text: '如果不能完成就不要送出' },
    { id: '3', start: 4, end: 6, text: '我們明天見' },
  ];
  let batchCalls = 0;
  let singleCalls = 0;
  let backCalls = 0;
  const result = await translateCues(cues, ['en'],
    async () => { singleCalls++; return 'Single translation here'; },
    {
      batchTranslator: async (texts) => {
        batchCalls++;
        return texts.map((t) => (t.includes('不能') ? 'Submit it when done' : 'A fine translation here'));
      },
      backTranslator: async () => { backCalls++; return '如果完成就送出'; },
    });
  assert.equal(batchCalls, 1, '同語言一批送');
  assert.equal(singleCalls, 0, '批次成功不逐句');
  assert.equal(backCalls, 1, '只有否定遺失的問題句回譯');
  assert.equal(result.cues[0].translationStatus.en, 'ok');
  assert.equal(result.cues[1].translationStatus.en, 'check');
});


check('輸出不能簡體，雲端簡體樣本全轉繁體', () => {
  const simplified = '这是个承诺见解四主未时禁忌请不吝点赞订阅转发打赏支持';
  const traditional = '這是個承諾見解四主未時禁忌請不吝點讚訂閱轉發打賞支持';
  assert.equal(basicSimplifiedToTraditional(simplified), traditional);
  assert.equal(cleanCueText(simplified), traditional);
  const cues = [{ id: 's1', start: 0, end: 3, text: simplified, translations: { en: 'Please subscribe' } }];
  for (const exported of [cuesToSrt(cues), cuesToVtt(cues), cuesToTxt(cues), cuesToBilingualSrt(cues, 'en')]) {
    assert.ok(!/[这个时请点赞订阅转发]/.test(exported), exported);
    assert.ok(exported.includes('這是個承諾'), exported);
  }
  const imported = parseSrt('1\n00:00:00,000 --> 00:00:03,000\n' + simplified + '\n');
  assert.equal(imported[0].text, traditional);
  assert.ok(!/[这个时请点赞订阅转发]/.test(issuesToTxt([{ category: 'format', start: 0, original: simplified, term: '点赞', suggestion: simplified, backTranslation: simplified, statusLabel: '未確認' }])));
  assert.ok(!/[这个时请点赞订阅转发]/.test(chaptersToTxt([{ start: 0, title: simplified }])));
});



check('波形拖拉夾在鄰居內不重疊', () => {
  const cues = [
    { id: '1', start: 0, end: 2, text: '一' },
    { id: '2', start: 3, end: 5, text: '二' },
    { id: '3', start: 6, end: 8, text: '三' },
  ];
  assert.deepEqual(clampCueDrag(cues, 1, 'move', { start: 10, end: 12 }, 20), { start: 4, end: 6 });
  assert.deepEqual(clampCueDrag(cues, 1, 'move', { start: -5, end: -3 }, 20), { start: 2, end: 4 });
  assert.deepEqual(clampCueDrag(cues, 1, 'start', { start: 4.9, end: 5 }, 20), { start: 4.6, end: 5 });
  assert.deepEqual(clampCueDrag(cues, 1, 'end', { start: 3, end: 99 }, 20), { start: 3, end: 6 });
  assert.equal(cues[1].start, 3, '不改原陣列');
  const peaks = waveformPeaks(new Float32Array([0, 0.5, -1, 0.2]), 2);
  assert.equal(peaks.length, 2);
  assert.ok(peaks[1] >= 0.99);
});

check('字幕防閃爍小空檔橋接、大空檔留白、最短顯示', () => {
  const cues = [
    { id: '1', start: 0, end: 2, text: '第一句' },
    { id: '2', start: 2.4, end: 2.7, text: '短句' },
    { id: '3', start: 6, end: 8, text: '第三句' },
  ];
  assert.equal(displayCueAt(cues, 2.2).id, '1', '0.4秒空檔不閃掉');
  assert.equal(displayCueAt(cues, 2.5).id, '2');
  assert.equal(displayCueAt(cues, 3.1).id, '2', '短句至少顯示0.8秒');
  assert.equal(displayCueAt(cues, 4.5), null, '大空檔留白');
  assert.equal(displayCueAt(cues, 6.5).id, '3');
  assert.equal(cues[0].end, 2, '不改SRT時間');
});

check('燒字幕樣式與無標點、繁體', () => {
  const st = normalizeSubtitleStyle({ size: 999, position: 'top', color: 'yellow' });
  assert.equal(st.size, 64);
  assert.equal(st.fill, '#ffe45c');
  assert.equal(st.yRatio, 0.1);
  assert.equal(normalizeSubtitleStyle({ color: 'pink', position: 'x' }).color, 'white');
  assert.equal(subtitleDisplayText('这是个承诺，点赞订阅。', st), '這是個承諾點讚訂閱');
  assert.equal(subtitleDisplayText('這是個承諾，點讚訂閱', { noPunctuation: false }), '這是個承諾，點讚訂閱');
  assert.equal(pickRecorderMime(RECORDER_MIME_CANDIDATES, (m) => m === 'video/webm'), 'video/webm');
  assert.equal(pickRecorderMime(RECORDER_MIME_CANDIDATES, () => false), '');
  assert.deepEqual(
    [EXPORT_VIDEO_SPEC.container, EXPORT_VIDEO_SPEC.codec, EXPORT_VIDEO_SPEC.width, EXPORT_VIDEO_SPEC.height,
      EXPORT_VIDEO_SPEC.fps, EXPORT_VIDEO_SPEC.videoBitsPerSecond],
    ['MP4', 'H.264', 1920, 1080, 29.97, 8000000]);
  assert.equal(RECORDER_MIME_CANDIDATES[0], 'video/mp4;codecs=avc1');
  assert.equal(pickRecorderMime(RECORDER_MIME_CANDIDATES, (m) => m.startsWith('video/mp4')), 'video/mp4;codecs=avc1');
  const html2 = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app2 = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  assert.ok(html2.includes('MP4 H.264 1920×1080 29.97fps 8000Kbps'));
  assert.ok(html2.includes('不支援時改WebM'));
  assert.ok(app2.includes('canvas.width = EXPORT_VIDEO_SPEC.width'));
  assert.ok(app2.includes('canvas.captureStream(EXPORT_VIDEO_SPEC.fps)'));
  assert.ok(app2.includes('videoBitsPerSecond: EXPORT_VIDEO_SPEC.videoBitsPerSecond'));
  assert.ok(app2.includes('drawVideoContain'), '固定1080p不能拉歪原影片');
});

check('修正記憶萃取差異並合併規則', () => {
  assert.deepEqual(correctionRule('把中養承諾拆開', '把終養承諾拆開'),
    { from: '中養', to: '終養', line: '中養→終養' });
  assert.equal(correctionRule('同一句', '同一句'), null);
  assert.equal(correctionRule('', '新句'), null);
  const merged = mergeCorrectionRule('舊詞→新詞\n中養→錯的', correctionRule('中養承諾', '終養承諾'));
  assert.equal(merged, '舊詞→新詞\n中養→終養');
  assert.ok(!/[这个时请点赞订阅转发]/.test(correctionRule('请点赞', '請按讚').line));
});


check('超過10分鐘平均自然切段，9分鐘1段、12分19秒2段各約6分10秒、20分鐘2段、25分鐘3段', () => {
  assert.deepEqual(planNaturalParts(540).map((p) => [p.start, p.end]), [[0, 540]]);
  // 739秒不能切成586加153，平均目標是369.5秒，586秒的遠處靜音不能把切點拉走
  const teaching = planNaturalParts(739, [{ time: 586, duration: 3 }]);
  assert.equal(teaching.length, 2);
  assert.ok(Math.abs(teaching[0].end - 369.5) < 1, `切點應接近370秒，實際${teaching[0].end}`);
  assert.ok(teaching.every((p) => p.duration > 300 && p.duration < 440), '兩段都要約6分鐘，不能一段只剩2分鐘');
  // 平均目標附近有靜音就切靜音，仍維持平均
  const teachingNatural = planNaturalParts(739, [{ time: 365, duration: 1 }, { time: 586, duration: 3 }]);
  assert.equal(teachingNatural[0].end, 365);
  assert.deepEqual(teachingNatural.map((p) => p.duration), [365, 374]);
  const twenty = planNaturalParts(1200, [{ time: 585, duration: 2 }]);
  assert.equal(twenty.length, 2);
  assert.equal(twenty[0].end, 585, '切在585秒靜音，不硬切600');
  assert.equal(twenty[1].start, 585);
  assert.equal(twenty[1].end, 1200);
  const twentyFive = planNaturalParts(1500, [{ time: 492, duration: 2 }, { time: 1008, duration: 2 }]);
  assert.equal(twentyFive.length, 3);
  assert.deepEqual(twentyFive.map((p) => p.end), [492, 1008, 1500]);
  assert.ok(twentyFive.every((p) => p.duration >= 450 && p.duration <= 550), '25分鐘3段各約8分20秒');
});

check('自然切段不切句中，優先句間空檔', () => {
  const cues = [
    { id: 'a', start: 580, end: 604, text: '這一句還沒講完' },
    { id: 'b', start: 608, end: 620, text: '下一句開始' },
  ];
  const parts = planNaturalParts(1200, { silences: [{ time: 600, duration: 3 }], cues });
  assert.equal(parts.length, 2);
  assert.ok(!(parts[0].end > 580 && parts[0].end < 604), '不切在句中');
  assert.equal(parts[0].end, 606, '切在句間空檔中間');
});

check('音訊靜音偵測與分段SRT時間歸零、繁體', () => {
  const rate = 16000;
  const samples = new Float32Array(rate * 8).fill(0.3);
  samples.fill(0, rate * 3, rate * 5);
  const silences = silenceCandidatesFromSamples(samples, rate);
  assert.ok(silences.some((item) => item.start >= 2.9 && item.end <= 5.1 && item.duration >= 1.8));
  const part = { index: 2, start: 585, end: 1200 };
  const cues = [
    { id: '1', start: 580, end: 590, text: '这是跨段句' },
    { id: '2', start: 600, end: 603, text: '第二段第一句' },
    { id: '3', start: 1300, end: 1303, text: '段外' },
  ];
  const partCues = cuesForPart(cues, part);
  assert.equal(partCues.length, 2);
  assert.equal(partCues[0].start, 0);
  assert.equal(partCues[1].start, 15);
  const file = partSrtDownload(cues, '老師影片.mp4', part);
  assert.equal(file.filename, '老師影片-第2段-字幕.srt');
  assert.ok(file.text.startsWith('\ufeff1\n00:00:00,000'));
  assert.ok(file.text.includes('這是跨段句'));
  assert.ok(!/[这]/.test(file.text));
});

check('辨識小段不跨自然段，合併時間全域', () => {
  const parts = planNaturalParts(1200, [{ time: 585, duration: 2 }]);
  const blocks = transcriptionBlocks(parts, 120);
  assert.ok(blocks.every((b) => b.end <= 585 || b.start >= 585));
  assert.equal(blocks.find((b) => b.partIndex === 2).start, 585);
  assert.equal(blocks.at(-1).end, 1200);
});


check('分段切點優先字幕主題空檔，不只看靜音', () => {
  const cues = [
    { id: '1', start: 350, end: 368, text: '博卡喇號的故事講完了' },
    { id: '2', start: 370, end: 390, text: '這一段還在同一主題' },
    { id: '3', start: 390, end: 402, text: '這類似一個這樣的一個事件' },
    { id: '4', start: 403, end: 420, text: '廣丙艦這一艘船也是很有歷史' },
    { id: '5', start: 420, end: 440, text: '另外再講下一艘' },
  ];
  // 平均目標369.5附近有一般句尾，但403換主題更適合上下集
  const parts = planNaturalParts(739, { cues });
  assert.equal(parts.length, 2);
  assert.ok(parts[0].end >= 402 && parts[0].end <= 403, `應切在主題交界，實際${parts[0].end}`);
  const second = cuesForPart(cues, parts[1]);
  assert.equal(second[0].text, '廣丙艦這一艘船也是很有歷史');
  assert.ok(second[0].start < 1, '第二段字幕時間歸零');
});

check('影片預覽不消失回歸檢查', () => {
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.ok(css.includes('aspect-ratio:16/9'), '預覽要有固定高度，metadata未載入也不能塌掉');
  assert.ok(html.includes('preload="metadata"'));
  assert.ok(app.includes('file.size > 50 * 1024 * 1024'), '大檔選完不能整支解碼爆記憶體');
  assert.ok(app.indexOf('const importedCues') < app.indexOf("state.importedName = ''") || !app.includes("state.importedName = '';\n  const result"),
    '先匯入SRT再選影片不能清掉字幕');
  assert.ok(app.includes('第${part.index}段影片+字幕'), '每段要有影片+字幕一起匯出主按鈕');
  assert.ok(app.includes('選影片才能一起匯出影片'), '沒影片時要短句提示');
});

check('AI剪片教學邏輯切點、剪停頓、字幕重排', () => {
  const cues = [
    { id: '1', start: 10, end: 14, text: '水下文化資產的價值' },
    { id: '2', start: 20, end: 24, text: '有歷史的價值' },
    { id: '3', start: 24, end: 25, text: '嗯啊' },
    { id: '4', start: 330, end: 334, text: '也有很多故事的價值' },
    { id: '5', start: 334, end: 340, text: '例如這個博卡喇號' },
    { id: '6', start: 400, end: 403, text: '這類似一個事件' },
    { id: '7', start: 403, end: 410, text: '廣丙艦這一艘船' },
    { id: '8', start: 730, end: 739, text: '水下文化資產的再利用' },
  ];
  const plan = planAiEdit(cues, 739);
  assert.equal(plan.parts.length, 2);
  assert.ok(plan.cuts[0] >= 333 && plan.cuts[0] <= 335, `教學切點應在舉例前，實際${plan.cuts[0]}`);
  assert.ok(plan.trimCount >= 2 && plan.totalTrimSeconds > 100);
  assert.equal(plan.fillerCount, 1);
  assert.ok(plan.parts[0].editedDuration < plan.parts[0].duration - 100);
  assert.ok(plan.parts[1].cues[0].start < 1, '第二段字幕歸零');
  assert.ok(!plan.parts.flatMap((p) => p.cues).some((c) => c.text === '嗯啊'));
  const noTrim = planAiEdit(cues, 739, { trimSilences: false });
  assert.equal(noTrim.trimCount, 0);
  assert.equal(verifyAiEdit(plan).ok, true);
  const file = aiEditSrtDownload({ ...plan.parts[1], cues: offsetCues(plan.parts[1].cues, 3) }, '2-2.mp4');
  assert.equal(file.filename, '2-2-AI剪片第2段-字幕.srt');
  assert.ok(file.text.startsWith('\ufeff1\n00:00:03,'));
});

check('片頭片尾規則產生與位移', () => {
  const io = ruleBasedIntroOutro([{ start: 0, end: 4, text: '水下文化資產的價值' }], '2-2.mp4', 1, 2);
  assert.equal(io.title, '2 2');
  assert.ok(io.subtitle.includes('上集'));
  assert.equal(io.outro, '下集見');
  assert.equal(normalizeIntroOutro({ enabled: false }).enabled, false);
  assert.equal(offsetCues([{ start: 1, end: 2, text: '好' }], 3)[0].start, 4);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const id of ['btn-ai-edit', 'ai-trim-silence', 'btn-ai-export', 'intro-title', 'btn-ai-intro', 'asset-image-input', 'asset-music-input', 'asset-clip-input']) {
    assert.ok(html.includes(`id="${id}"`), id);
  }
  assert.ok(html.includes('完成一部片') && html.includes('AI剪片'));
  assert.ok(app.includes('completeFilm') && app.includes('drawTitleCard') && app.includes('drawAssetOverlay'));
});


check('匯出模式一起燒字幕、分開乾淨影片+SRT', () => {
  assert.equal(normalizeExportMode('separate'), 'separate');
  assert.equal(normalizeExportMode('分開模式'), 'separate');
  assert.equal(normalizeExportMode('亂寫'), 'together');
  assert.equal(exportModePlan('together').burnSubtitles, true);
  assert.equal(exportModePlan('together').videoSuffix, '字幕版');
  const sep = exportModePlan('separate');
  assert.equal(sep.burnSubtitles, false);
  assert.equal(sep.separateSrt, true);
  assert.equal(sep.videoSuffix, '乾淨版');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  assert.ok(html.includes('一起模式') && html.includes('分開模式'));
  assert.ok(app.includes('整支乾淨影片+SRT'), '整支也要分開模式');
  assert.ok(app.includes('段乾淨影片+SRT'), '每段也要分開模式');
  assert.ok(app.includes('if (burnSubtitles) drawBurnedSubtitle'), '分開模式不能燒字幕');
  assert.ok(app.includes("exportPlan().burnSubtitles ? '4/5 燒字幕匯出'"), '完成一部片要尊重模式');
});

check('對照分段中英泰同切點、下集歸零', () => {
  assert.equal(detectSubtitleLanguage('2-2-en.srt', []), 'en');
  assert.equal(detectSubtitleLanguage('字幕.srt', [{ text: 'สวัสดีครับ' }]), 'th');
  assert.equal(detectSubtitleLanguage('2-2.srt', [{ text: '水下文化資產' }]), 'zh');
  const zh = [
    { start: 320, end: 334, text: '也有很多故事的價值' },
    { start: 334, end: 340, text: '例如這個博卡喇號' },
    { start: 400, end: 403, text: '這類似一個事件' },
  ];
  const en = [
    { start: 320, end: 332, text: 'It also has historical value' },
    { start: 332, end: 340, text: 'For example, the Bokhara' },
  ];
  const th = [
    { start: 330, end: 333, text: 'มีคุณค่าทางประวัติศาสตร์' },
    { start: 333, end: 339, text: 'ตัวอย่างเช่น เรือโบการา' },
  ];
  const plan = planAlignedSplit({ zh, en, th }, 334, '2-2.mp4');
  assert.equal(plan.files.length, 6);
  assert.deepEqual(plan.files.map((f) => f.filename), [
    '2-2-中文-上集.srt', '2-2-中文-下集.srt',
    '2-2-英文-上集.srt', '2-2-英文-下集.srt',
    '2-2-泰文-上集.srt', '2-2-泰文-下集.srt',
  ]);
  for (const file of plan.files) assert.ok(file.text.startsWith('\ufeff1\n'), file.filename);
  const enLower = plan.files.find((f) => f.lang === 'en' && f.part === 2);
  assert.equal(enLower.cues[0].start, 0, '英文跨切點句移下集且第一句00:00');
  assert.ok(enLower.text.includes('00:00:00,000 --> 00:00:06,000'));
  const thLower = plan.files.find((f) => f.lang === 'th' && f.part === 2);
  assert.equal(thLower.cues[0].start, 0, '泰文跨切點句移下集且不負數');
  const zhLower = plan.files.find((f) => f.lang === 'zh' && f.part === 2);
  assert.equal(zhLower.cues[0].start, 0);
  assert.ok(plan.reports.some((r) => r.includes('英文跨切點句移到下集')));
  assert.ok(plan.reports.some((r) => r.includes('泰文跨切點句移到下集')));
  const nearEnd = splitCuesAtCut([{ start: 330, end: 335, text: 'crossing' }, { start: 340, end: 344, text: 'next' }], 334);
  assert.equal(nearEnd.crossingSide, '上集');
  assert.equal(nearEnd.lower[0].start, 6);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const id of ['aligned-input', 'aligned-cut', 'btn-aligned-split', 'aligned-report']) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.includes('對照分段') && html.includes('multiple'));
  assert.ok(app.includes('detectAlignedCut') && app.includes('中文基準偵測切點'), '切點要每支影片由中文基準偵測');
  assert.ok(!html.includes('05:34'), '切點不能寫死');
});

check('對照分段同一切點切上集影片與下集影片，尊重一起分開模式', () => {
  const together = planAlignedVideoParts(334, 739, '2-2.mp4', 'together');
  assert.equal(together.valid, true);
  assert.equal(together.burnSubtitles, true);
  assert.deepEqual(together.parts.map((p) => [p.label, p.start, p.end, p.filenameStem]), [
    ['上集', 0, 334, '2-2-上集-字幕版'],
    ['下集', 334, 739, '2-2-下集-字幕版'],
  ]);
  const separate = planAlignedSplit({ zh: [{ start: 0, end: 2, text: '價值' }] }, 334, '2-2.mp4', {
    duration: 739, exportMode: 'separate',
  });
  assert.equal(separate.video.burnSubtitles, false);
  assert.deepEqual(separate.videoParts.map((p) => p.filenameStem), ['2-2-上集-乾淨版', '2-2-下集-乾淨版']);
  assert.equal(planAlignedVideoParts(334, 0, '2-2.mp4').valid, false);
  assert.ok(planAlignedVideoParts(334, 0, '2-2.mp4').reason.includes('選影片'));
  assert.equal(planAlignedVideoParts(800, 739, '2-2.mp4').valid, false);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('照切點切上下集影片+字幕'));
  assert.ok(app.includes('沒有影片，只下載字幕上下集'), '沒影片只下載字幕');
  assert.ok(app.includes('for (const part of plan.videoParts)'), '同一次動作依序匯出上下集影片');
  assert.ok(app.includes('exportMode: state.exportMode'), '影片要尊重一起分開模式');
  assert.ok(app.includes('cues: tracks.zh || state.cues'), '一起模式燒中文基準字幕');
});

check('三步驟精靈第一眼與編輯隱藏', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  for (const t of ['放影片','放字幕','完成上下集','選中英泰字幕','btn-toggle-editor','wizard-finish']) assert.ok(html.includes(t), t);
  assert.ok(html.includes('class="wizard-mode"') || html.includes('wizard-mode'));
  assert.ok(css.includes('body.wizard-mode .editor'));
  assert.ok(css.includes('grid-template-columns:minmax(0,1fr)'), '手機精靈要單欄全寬');
  assert.ok(css.includes('.wizard-card{grid-column:1/-1}'), '手機卡片要佔滿整列');
  assert.ok(css.includes('word-break:keep-all'), '手機按鈕文字不能被切碎');
  assert.ok(app.includes('syncWizard') && app.includes('DataTransfer'));
  for (const f of ['styles.css','app.js','lib.js']) assert.ok(html.includes(f+'?v=20270101-0100'), f+'要加快取版本號');
  assert.ok(app.includes("./lib.js?v=20270101-0100"), 'lib.js匯入要同版本');
  assert.ok(css.includes('.wizard-steps{display:flex;flex-direction:column;width:100%}'), '手機精靈flex單欄滿版');
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size, ids.length, 'ID不能重複');
});

check('OvO兩入口上字幕切片與語言切換', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.equal((html.match(/data-entry=/g) || []).length, 2, '只留上字幕與切片兩個入口');
  for (const t of ['上字幕','切片','data-entry="caption"','data-entry="slice"','data-ui-lang="zh"','data-ui-lang="en"','data-ui-lang="th"','playing-title','demo-track','demo-range']) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('block-select'), '不要下拉功能選單');
  assert.ok(app.includes("wizardBlock === 'slice' ? !hasSubs : !hasVideo"), '切片只放字幕可完成，上字幕放影片');
  assert.ok(app.includes('setDemoPlayhead') && app.includes('pointerdown'), '示範時間軸可拖曳');
  assert.ok(app.includes('setUiLang') && app.includes('entryCaptionDesc'), 'zh/en/th語言切換');
  assert.ok(css.includes('--accent:#ffd21f'), '字幕黃強調色');
  assert.ok(css.includes('grid-template-areas:"rail center inspector" "timeline timeline timeline"'), '左圖示欄中預覽右逐字稿底時間軸');
  assert.ok(html.indexOf('workspace-timeline') > html.indexOf('panel-right'), '時間軸在工作區底部');
  assert.ok(html.includes('<details class="ai-assistant"'), 'AI助手內嵌不是獨立入口');
});

check('推薦切點與AI助手掃描目前狀態', () => {
  const cues = [];
  for (let i = 0; i < 40; i++) cues.push({ start: i * 18, end: i * 18 + 10, text: i === 20 ? '例如這個博卡喇號' : i === 19 ? '也有它很多的歷史的價值' : `第${i + 1}句教學內容` });
  const rec = recommendCut(cues, 720);
  assert.ok(rec && rec.cut > 300 && rec.cut < 430, `推薦切點要在中段，${rec?.cut}`);
  assert.ok(rec.upperSummary.includes('上集到'));
  assert.ok(rec.lowerSummary.includes('下集從'));
  assert.ok(rec.upperDuration + rec.lowerDuration === rec.total);
  const state = scanPageState({ block: 'subtitle', tracks: { zh: { cues }, en: { cues: cues.slice(0, 3) } }, recommendation: rec });
  assert.equal(state.counts.zh, 40); assert.equal(state.ready, true);
  const reply = assistantReply('現在怎麼了', cues, 720, { block: 'subtitle', tracks: { zh: { cues } }, recommendation: rec });
  assert.match(reply.text, /切片/); assert.match(reply.text, /中40／英0／泰0句/); assert.match(reply.text, /推薦切/); assert.ok(reply.text.length < 90, '狀態回覆要簡短');
  assert.ok(reply.actions.some((a) => a.id === 'use-cut'));
  assert.ok(reply.actions.some((a) => a.id === 'finish'));
  const trim = assistantReply('不要剪停頓', cues, 720, { block: 'ai', hasVideo: true });
  assert.equal(trim.action, 'trim-off');
  const missing = assistantReply('怎麼改', [], 0, { block: null });
  assert.match(missing.text, /還差/);
  assert.ok(missing.actions.some((a) => a.id === 'block-slice'));
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const s of ['推薦切點','用這個切點','自己改時間','AI助手','切哪裡好','現在怎麼了','assistant-input']) assert.ok(html.includes(s), s);
  assert.ok(app.includes('renderCutRecommend') && app.includes('askAssistant') && app.includes('scanPageState'));
  assert.ok(app.includes("cloudFetch('/generate'"), '雲端生成只作可選補充');
});

check('剪輯軟體版面左欄中預覽右逐字稿底多軌頂匯出', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const rail = html.indexOf('editor-rail');
  assert.ok(rail > html.indexOf('<main class="editor">') && rail < html.indexOf('panel-center'), '圖示欄在編輯區左邊');
  for (const label of ['素材','字幕','確認','匯出']) assert.ok(html.slice(rail, rail + 1400).includes(label), label);
  assert.ok(html.includes('class="primary top-export"') && html.includes('>匯出</button>'), '頂欄匯出');
  assert.ok(html.includes('free-badge') && html.includes('>免費</span>'), '免費標示');
  assert.ok(html.indexOf('data-track="video"') < html.indexOf('data-track="subtitle"')
    && html.indexOf('data-track="subtitle"') < html.indexOf('data-track="audio"'), '多軌順序影片字幕聲音');
  assert.ok(css.includes('grid-template-areas:"rail center inspector" "timeline timeline timeline"'));
  assert.ok(css.includes('body[data-tab="material"] .panel-right{display:none}'), '圖示欄切換檢查器');
  assert.ok(app.includes('if (y >= 48 && y < 86)'), '字幕軌可拖');
  assert.ok(app.includes('alignedCueFor') && app.includes('data-aligned-index'), '中英泰同畫面逐句編輯');
  assert.ok(app.includes('推薦切點 ${formatClock(rec.cut)}'), '推薦切點畫在時間軸');
  assert.ok(css.includes('.ai-assistant{position:fixed!important'), '浮動AI助手');
  assert.ok(readme.includes('OpenReel') && readme.includes('ComeCut') && readme.includes('只借'), '開源只借概念');
});


check('範例庫分類篩選、套用設定正規化與複製文字', () => {
  assert.deepEqual(TEMPLATE_CATEGORIES.map((c) => c.label), ['教學', '雙語對照', '切片', '片頭']);
  for (const cat of TEMPLATE_CATEGORIES) assert.ok(filterTemplates(cat.id).length >= 2, cat.id);
  assert.equal(filterTemplates('不存在').every((t) => t.category === 'teaching'), true);
  const teaching = normalizeTemplateSettings('teaching-big');
  assert.equal(teaching.subtitle.size, 38);
  assert.equal(teaching.subtitle.position, 'bottom');
  const bilingual = normalizeTemplateSettings('bilingual-zh-en');
  assert.equal(bilingual.subtitle.preset, 'yellow');
  assert.deepEqual(bilingual.languages, ['en']);
  const slice = normalizeTemplateSettings('slice-separate');
  assert.equal(slice.exportMode, 'separate');
  assert.equal(slice.trimSilences, false);
  const intro = normalizeTemplateSettings('intro-minimal');
  assert.deepEqual(intro.intro.layers, { background: false, logo: false, title: true, timeline: false });
  assert.equal(intro.intro.effectLevel, 'simple');
  assert.equal(normalizeTemplateSettings('沒有這個'), null);
  const text = templateSettingsText('intro-studio');
  for (const needle of ['範例，剪輯室片頭', '片頭圖層，背景、Logo、標題、底部時間軸', '特效強度標準']) {
    assert.ok(text.includes(needle), text);
  }
  assert.ok(!text.includes('。'), '複製設定不用句號');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ['applyTemplate(template.id)', 'copyTextWithFeedback(templateSettingsText(template.id)',
    '複製失敗，瀏覽器擋住剪貼簿', 'els.subSize.value = settings.subtitle.size', 'setExportMode(settings.exportMode)']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['id="template-library"', 'id="template-chips"', 'id="template-grid"', '範例庫', '前後對照', '上字幕前', '切片後']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
});

check('候選切點2到4個、理由長度與示範軸吸附', () => {
  const cues = [];
  for (let i = 0; i < 74; i++) {
    cues.push({ start: i * 10, end: i * 10 + 8, text: i === 37 ? '例如博卡喇號就是一個例子' : i === 25 ? '接下來換一個主題說明' : `第${i + 1}句教學內容說明` });
  }
  const candidates = cutCandidates(cues, 740, { silences: [{ start: 368, end: 372 }] });
  assert.ok(candidates.length >= 2 && candidates.length <= 4, `候選${candidates.length}個`);
  assert.equal(candidates[0].rank, 1);
  for (const cand of candidates) {
    assert.ok(cand.cut > 0 && cand.cut < 740);
    assert.ok(Math.abs(cand.upperDuration + cand.lowerDuration - 740) < 0.01);
    assert.ok(cand.reason.length >= 8, cand.reason);
    assert.ok(cand.upperCount + cand.lowerCount === cues.length);
  }
  assert.ok(candidates.some((c) => Math.abs(c.cut - 370) < 12), '教學邏輯切點要在候選裡');
  assert.deepEqual(cutCandidates(cues.slice(0, 3), 60), []);
  assert.deepEqual(snapToCut(51, [52], 2.5), { value: 52, snapped: true, cut: 52 });
  assert.equal(snapToCut(10, candidates.map((c) => c.cut / c.total * 100), 2.5).snapped, false);
  assert.equal(snapToCut(candidates[0].cut + 1, candidates, 2).value, candidates[0].cut);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const needle of ['cut-candidates', '候選切點${candidates.length}個', 'applyCut(cand.cut, false)', 'snapToCut(pct, points, 2.5)', '已吸附候選切點']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
});

check('授權清單內容、BOM與付費工具邊界', () => {
  const file = creditsDownload({ fileName: '2-2.mp4', templateId: 'teaching-clean', assetImageName: '校徽.png' });
  assert.equal(file.filename, '2-2-授權清單.txt');
  assert.equal(file.text.charCodeAt(0), 0xfeff, 'UTF-8 with BOM');
  for (const needle of ['授權清單，2-2', '本次套用範例，教學乾淨白字', '校徽.png',
    '【字型】', '【素材】', '【範本】', '【模型】', '【開源概念】',
    'Motion Prompt', 'Anime.js', 'Amicro', 'MIT', 'SimReady', 'CC BY，使用時必須標示來源與作者',
    '付費工具', '本站不嵌入、不接付費API、不複製模板素材', '是否修改，']) {
    assert.ok(file.text.includes(needle), `授權清單要有${needle}`);
  }
  assert.ok(!file.text.includes('。'), '授權清單不用句號');
  assert.ok(CREDIT_ENTRIES.every((e) => e.kind && e.name && e.source && e.license && e.modified));
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.ok(app.includes('creditsDownload({'));
  assert.ok(html.includes('id="btn-download-credits"'));
});

check('片頭圖層開關序列化、專案檔還原與淡出留白', () => {
  const layers = normalizeIntroLayers({ background: false, title: true, 多的: false });
  assert.deepEqual(layers, { background: false, logo: true, title: true, timeline: true });
  assert.deepEqual(parseIntroLayers(serializeIntroLayers(layers)), layers);
  assert.deepEqual(parseIntroLayers('壞掉'), { background: true, logo: true, title: true, timeline: true });
  const project = serializeProject({ cues: [{ start: 0, end: 2, text: '第一句' }],
    intro: { enabled: true, title: '標題', layers, effectLevel: 'bold', templateId: 'intro-bold' } });
  assert.deepEqual(project.intro.layers, layers);
  assert.equal(project.intro.effectLevel, 'bold');
  assert.equal(project.intro.templateId, 'intro-bold');
  assert.equal(introFadeAlpha(0.5), 1);
  assert.ok(introFadeAlpha(0.95) > 0 && introFadeAlpha(0.95) < 1);
  assert.equal(introFadeAlpha(1), 0);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ['data-intro-layer="background"', 'data-intro-layer="timeline"', 'id="intro-layer-preview"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  for (const needle of ['renderIntroLayerPreview()', 'layers.timeline ? frame.timelineAlpha : 0',
    'options.fadeOut', 'intro-fading', '預覽與匯出和封面都照這個']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
});

check('特效強度三檔、預設標準與動畫幅度', () => {
  assert.deepEqual(EFFECT_LEVELS.map((e) => e.label), ['簡潔', '標準', '吸睛']);
  assert.equal(normalizeEffectLevel('不存在'), 'standard');
  assert.equal(normalizeEffectLevel('bold'), 'bold');
  assert.ok(effectMotion('simple').overshoot < effectMotion('standard').overshoot);
  assert.ok(effectMotion('bold').overshoot > effectMotion('standard').overshoot);
  assert.ok(effectMotion('bold').travel > effectMotion('simple').travel);
  assert.ok(titleCardFrame(0.2, 'bold').logoScale !== titleCardFrame(0.2, 'simple').logoScale);
  assert.equal(titleCardFrame(1).fadeOutAlpha, 0);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  for (const needle of ['data-effect-level="simple"', 'data-effect-level="standard"', 'data-effect-level="bold"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  assert.ok(app.includes("localStorage.setItem('ai-subtitle:effect-level', state.effectLevel)"));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
  assert.ok(css.includes('.micro-toast'));
  assert.ok(css.includes('.steps-indicator'));
});

await Promise.all(pendingChecks);
console.log(`\n全部${passed}項測試通過`);

check('OvO編輯式介面不重複卡片牆',()=>{const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');assert.ok(html.includes('playing-highlight'));assert.ok(!html.includes('value="generate"'));assert.ok(css.includes('.entry-nav'));assert.ok(css.includes('subtitle-play'));});

check('AI助手不重複回覆與浮動按鈕',()=>{
  const ctx={block:'caption',hasVideo:false};
  const hi=assistantReply('嗨',[],0,ctx), how=assistantReply('怎麼操作',[],0,ctx), st=assistantReply('現在怎麼了',[],0,ctx), unk=assistantReply('嗯嗯',[],0,ctx);
  assert.match(hi.text,/嗨/); assert.match(how.text,/1放影片/); assert.match(st.text,/上字幕/);
  assert.equal(new Set([hi.text,how.text,st.text,unk.text]).size,4,'四種問題不能回同一句');
  assert.ok(how.actions.some(a=>a.id==='pick-video'));
  const sliceHow=assistantReply('怎麼操作',[],0,{block:'slice'});
  assert.match(sliceHow.text,/中英泰/); assert.match(sliceHow.text,/00:00/);
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  assert.ok(css.includes('.ai-assistant{position:fixed!important;right:20px;bottom:20px'));
  assert.ok(css.includes('.ai-assistant[open]'));
});
check('編輯頁淺色短版無大片黑',()=>{const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');assert.ok(css.includes('body:not(.wizard-mode){background:#f4f4f1'));assert.ok(css.includes('.preview-wrap{aspect-ratio:16/9;max-height:48vh'));assert.ok(css.includes('grid-template-areas:"rail center inspector" "timeline timeline timeline"'));});

check('首頁不放YouTube連結只留上傳',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const lib=readFileSync(new URL('./lib.js',import.meta.url),'utf8');
  assert.ok(!/youtube|youtu\.be/i.test(html+app+lib));
  assert.ok(html.includes('選影片')||html.includes('放影片'));
  const r=assistantReply('怎麼操作',[],0,{block:'caption'});
  assert.ok(!/youtube/i.test(r.text));
});

check('AI片頭片尾生圖備案與品牌套件封面摘要逐字稿',()=>{
  const brand=normalizeBrandKit({name:'我的頻道',accent:'bad'});
  assert.equal(brand.name,'我的頻道'); assert.equal(brand.accent,'#ffd21f');
  const prompt=introImagePrompt('水下文化資產','上集');
  assert.match(prompt,/no text/); assert.match(prompt,/ffd21f/);
  assert.equal(titleCardFrame(0).highlightRatio,0); assert.equal(titleCardFrame(1).highlightRatio,1);
  assert.ok(titleCardFrame(.5).highlightRatio>0 && titleCardFrame(.5).highlightRatio<1);
  const cues=[{start:0,end:4,text:'水下文化資產的價值很高'},{start:10,end:14,text:'博卡喇號是重要的例子'},{start:20,end:24,text:'教育推廣可以這樣做'}];
  assert.ok(thumbnailTitle(cues,'2-2.mp4').length<=14);
  const sum=summarizeCues(cues,[{title:'價值'}]);
  assert.ok(sum.points.length>=1); assert.match(sum.text,/章節/);
  const paras=transcriptParagraphs(cues);
  assert.equal(paras.length,3); assert.equal(paras[1].start,10);
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const worker=readFileSync(new URL('./worker/src/index.js',import.meta.url),'utf8');
  for(const id of ['brand-name','btn-thumbnail','btn-summary','summary-box','btn-transcript-view']) assert.ok(html.includes(`id="${id}"`),id);
  assert.ok(app.includes("cloudFetch('/intro-image'")); assert.ok(app.includes('暗色剪輯室片頭'));
  assert.ok(app.includes('drawTitleCard(ctx, canvas, io.title, io.subtitle, phaseProgress, { fadeOut: true'),'匯出帶動畫進度');
  assert.ok(worker.includes('@cf/black-forest-labs/flux-1-schnell') && worker.includes("'/intro-image'"));
  const readme=readFileSync(new URL('./README.md',import.meta.url),'utf8');
  assert.ok(readme.includes('HyperFrames') && readme.includes('只借概念'));
});

check('字幕同步平移與自動對齊估計',()=>{
  const cues=[{start:2,end:4,text:'第一句'},{start:6,end:9,text:'第二句'}];
  assert.deepEqual(shiftCues(cues,1.5).map(c=>[c.start,c.end]),[[3.5,5.5],[7.5,10.5]]);
  assert.deepEqual(shiftCues(cues,-3).map(c=>[c.start,c.end]),[[0,1],[3,6]],'負平移夾0');
  assert.equal(shiftCues(cues,-10).length,0,'全移到0以前丟棄');
  const late=shiftCues(cues,2);
  const est=estimateSyncOffset(cues,late);
  assert.equal(est.offsetSeconds,-2,'晚2秒的字幕要往前移2秒');
  assert.ok(est.confidence>0.5);
  // 合成聲音，2到4秒與6到9秒有聲，字幕晚1秒
  const samples=new Float32Array(16000*12);
  for(let i=16000*2;i<16000*4;i++)samples[i]=0.5;
  for(let i=16000*6;i<16000*9;i++)samples[i]=0.5;
  const fromAudio=estimateSyncOffsetFromSamples(shiftCues(cues,1),samples,16000);
  assert.equal(fromAudio.offsetSeconds,-1,'用聲音能量估計平移');
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  for(const id of ['sync-offset','btn-sync-shift','btn-sync-auto','sync-status'])assert.ok(html.includes(`id="${id}"`),id);
  assert.ok(app.includes('estimateSyncOffsetFromSamples(state.cues, state.audioData, 16000)'));
  assert.ok(app.includes("pushUndo(label)"),'平移可復原');
});
check('ASS匯出與格式轉換匯入',()=>{
  const cues=[{start:1.25,end:3.5,text:'水下文化資產很重要'},{start:3661,end:3663,text:'第二句，測試'}];
  const ass=cuesToAss(cues,'yellow');
  assert.match(ass,/\[V4\+ Styles\]/); assert.match(ass,/Dialogue: 0,0:00:01\.25,0:00:03\.50,Default/);
  assert.match(ass,/1:01:01\.00/,'ASS時間格式');
  assert.ok(ass.includes('&H001FD2FF'),'字幕黃ffd21f轉ASS BGR');
  assert.ok(!ass.includes('。'),'ASS套無標點');
  const dl=assDownload(cues,'2-2.mp4','clean');
  assert.equal(dl.filename,'2-2-字幕.ass'); assert.ok(dl.text.startsWith('\ufeff'),'UTF-8 with BOM');
  for(const fmt of ['srt','vtt','ass','txt']){
    const out=convertSubtitleFormat(cues,fmt,'clean');
    assert.equal(out.ext,fmt); assert.ok(out.text.includes('水下文化資產'));
  }
  const parsed=parseAss(ass);
  assert.equal(parsed.length,2); assert.equal(parsed[0].start,1.25);
  assert.equal(parseSubtitleFile(ass,'x.ass').length,2);
  assert.equal(parseSubtitleFile(convertSubtitleFormat(cues,'vtt').text,'x.vtt').length,2,'VTT匯入');
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="btn-export-ass"')); assert.ok(html.includes('.ass'));
});
check('字幕樣式預設乾淨與字幕黃',()=>{
  assert.equal(SUBTITLE_STYLE_PRESETS.clean.fill,'#ffffff');
  assert.equal(SUBTITLE_STYLE_PRESETS.yellow.fill,'#ffd21f');
  const clean=normalizeSubtitleStyle({preset:'clean'});
  assert.equal(clean.color,'white'); assert.equal(clean.background,'transparent'); assert.equal(clean.bold,false);
  const yellow=normalizeSubtitleStyle({preset:'yellow'});
  assert.equal(yellow.color,'yellow'); assert.equal(yellow.fill,'#ffd21f');
  assert.equal(yellow.background,'#111111'); assert.equal(yellow.bold,true); assert.ok(yellow.size>clean.size);
  assert.equal(subtitleStylePreset('不存在').preset,'clean','未知預設退回乾淨');
  assert.equal(normalizeSubtitleStyle({preset:'yellow',color:'white'}).fill,'#ffffff','手動改色蓋過預設');
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="sub-preset"')&&html.includes('乾淨白字')&&html.includes('字幕黃'));
  const readme=readFileSync(new URL('./README.md',import.meta.url),'utf8');
  for(const s of ['ffsubsync','SubtitleEdit','VideoCaptioner','auto-subs','只借概念'])assert.ok(readme.includes(s),s);
});
check('編輯頁可拖分隔線記住版面可重設',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  for(const id of ['splitter-v','splitter-h','btn-reset-layout'])assert.ok(html.includes(`id="${id}"`),id);
  assert.ok(html.includes('重設版面'));
  assert.ok(css.includes('--inspector-w:420px')&&css.includes('--timeline-h:184px'));
  assert.ok(css.includes('grid-template-columns:60px minmax(0,1fr) var(--inspector-w)'));
  assert.ok(css.includes('.splitter-v')&&css.includes('cursor:col-resize')&&css.includes('cursor:row-resize'));
  assert.ok(css.includes('@media(max-width:900px)')&&css.includes('.splitter{display:none}'),'手機不顯示分隔線');
  assert.ok(app.includes("const LAYOUT_KEY = 'ai-subtitle:layout'"));
  assert.ok(app.includes('localStorage.setItem(LAYOUT_KEY'),'拖完存版面');
  assert.ok(app.includes('localStorage.removeItem(LAYOUT_KEY)'),'重設清版面');
  assert.ok(app.includes("bindSplitter('splitter-v', 'v')")&&app.includes("bindSplitter('splitter-h', 'h')"));
  assert.ok(app.includes('Math.max(300')&&app.includes('Math.max(128'),'寬高有下限不拖壞');
  assert.ok(app.includes('canvas.clientHeight'),'時間軸拉高軌道等比');
});
check('片頭Logo動畫標題斷行不溢出預覽重播',()=>{
  const lines=wrapTitleLines('2 2臺灣水下文化資產調查結果');
  assert.deepEqual(lines,['2 2臺灣水下','文化資產調查結果'],'截圖長標題照詞組斷兩行');
  for(const line of lines)assert.ok([...line].length<=11,'每行不超過11字');
  const long=wrapTitleLines('這是一個非常非常長的教學影片標題需要自動斷行不要切掉');
  assert.ok(long.length>=3&&long.every(l=>[...l].length<=11),'超長標題多行');
  assert.equal(long.join(''),'這是一個非常非常長的教學影片標題需要自動斷行不要切掉','斷行不刪字');
  assert.deepEqual(wrapTitleLines('水下文化資產'),['水下文化資產'],'短標題一行');
  assert.equal(titleCardFrame(0).logoRatio,0);assert.equal(titleCardFrame(1).logoRatio,1);
  assert.ok(titleCardFrame(.5).logoScale>0&&titleCardFrame(1).subAlpha===1);
  assert.ok(titleLineRatio(.45,0,2)>titleLineRatio(.45,1,2),'標題逐行錯開揭開');
  assert.equal(titleLineRatio(1,1,2),1);
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  assert.ok(app.includes('intro-logo-svg')&&app.includes('logo-frame'),'預覽有Logo標誌');
  assert.ok(app.includes('wrapTitleLines(title)')&&app.includes('intro-line'),'預覽標題逐行');
  assert.ok(app.includes("void els.introOverlay.offsetWidth"),'每次預覽重播動畫');
  assert.ok(app.includes('state.assets.image?.src'),'有上傳Logo就用自己的');
  assert.ok(app.includes('ctx.roundRect')&&app.includes('titleLineRatio(progress'),'匯出同一個Logo動畫');
  assert.ok(css.includes('container-type:inline-size')&&css.includes('6cqw'),'字級跟預覽框走');
  assert.ok(css.includes('max-width:88%')&&css.includes('overflow-wrap:anywhere'),'標題不溢出');
  assert.ok(css.includes('@keyframes intro-logo-pop')&&css.includes('@keyframes intro-line-in'),'Logo與標題動畫');
  assert.ok(css.includes('prefers-reduced-motion'),'減少動態也看得到完整片頭');
});
check('OvO全屏片頭暗剪輯室左下標題播放頭跳過不擋按鈕',()=>{
  assert.equal(titleCardFrame(0).playheadRatio,0);
  assert.equal(titleCardFrame(.5).playheadRatio,.5,'播放頭線性走2.5秒');
  assert.equal(titleCardFrame(1).playheadRatio,1);
  assert.equal(ruleBasedIntroOutro([{start:0,end:3,text:'水下文化資產的價值'}],'2-2.mp4').introSeconds,2.5);
  assert.match(introImagePrompt('水下文化資產','上集'),/editing room/);
  assert.match(introImagePrompt('水下文化資產','上集'),/lower-left/);
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  assert.ok(app.includes('drawEditingRoom'),'無AI圖用canvas暗色剪輯室');
  assert.ok(app.includes('intro-bg-canvas')&&app.includes('intro-black-overlay'),'全屏背景加黑遮罩');
  assert.ok(app.includes('state.introImage')&&app.includes('els.introOverlay.style.backgroundImage'),'有AI圖用AI圖');
  assert.ok(app.includes('logo-play')&&app.includes('logo-line'),'Logo三角加字幕線');
  assert.ok(app.includes('intro-timeline')&&app.includes('intro-playhead'),'時間軸播放頭');
  assert.ok(app.includes('intro-skip')&&app.includes('跳過'),'可跳過');
  assert.ok(app.includes('document.body.append(els.introOverlay)'),'全屏掛body');
  assert.ok(app.includes('setTimeout(finish, 5000)'),'片頭片尾各2.5秒');
  assert.ok(css.includes('#intro-overlay{position:fixed;inset:0'),'全屏');
  assert.ok(css.includes('pointer-events:none'),'不擋底下按鈕可先按');
  assert.ok(css.includes('.intro-skip{')&&css.includes('pointer-events:auto'),'只有跳過鈕可點');
  assert.ok(css.includes('.intro-content{position:absolute;left:7vw;bottom:15vh'),'桌機標題左下');
  assert.ok(css.includes('@media(max-width:700px)')&&css.includes('align-items:center;text-align:center'),'手機標題置中');
  assert.ok(css.includes('animation:intro-playhead 2.5s linear both'),'播放頭2.5秒');
});

check('酷炫電影Hero捲動敘事時間軸動畫',()=>{
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  assert.ok(css.includes('body.wizard-mode{background:#08080a'),'電影暗Hero');
  assert.ok(css.includes('@keyframes cut-pulse')&&css.includes('.demo-playhead{box-shadow'),'時間軸發光動畫');
  assert.ok(css.includes('.reveal{opacity:0')&&css.includes('.reveal.is-inview'),'捲動逐段浮現');
  assert.ok(css.includes('.entry-btn:hover')&&css.includes('.wizard-card:hover'),'hover微互動');
  assert.ok(css.includes('prefers-reduced-motion'),'減少動態不亂動');
  assert.ok(app.includes('demoSweep')&&app.includes('stopDemoAuto'),'播放頭自動掃一拖就停');
  assert.ok(app.includes('IntersectionObserver')&&app.includes("classList.add('reveal')"),'捲動敘事JS');
});

check('編輯器電影感空狀態素材庫空軌道',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  for(const id of ['preview-empty','media-bin-count','timeline-note'])assert.ok(html.includes(`id="${id}"`),id);
  assert.ok(html.includes('尚未匯入影片')&&html.includes('素材庫')&&html.includes('匯入影片'));
  assert.ok(app.includes('syncEditorEmptyState')&&app.includes("classList.toggle('editor-empty'"));
  assert.ok(app.includes('media-bin-empty')&&app.includes('素材庫是空的'));
  assert.ok(app.includes('loadMediaFiles')&&app.includes("addEventListener('drop'"),'預覽與素材庫可拖放匯入');
  assert.ok(app.includes('emptyTimeline')&&app.includes('影片軌')&&app.includes('字幕軌')&&app.includes('聲音軌'),'空時間軸三軌');
  assert.ok(app.includes('startEmptyTimelineAnimation')&&app.includes('performance.now() / 4200'),'空軌道播放頭動畫');
  assert.ok(app.includes("classList.add('panel-switch')"),'面板切換動畫');
  assert.ok(css.includes('.preview-empty{')&&css.includes('@keyframes preview-scan'),'暗預覽匯入提示');
  assert.ok(css.includes('.media-bin-empty')&&css.includes('.media-card.current'),'素材庫空狀態與目前素材');
  assert.ok(css.includes('@keyframes panel-in')&&css.includes('.editor.panel-switch'),'面板平滑切換');
  assert.ok(css.includes('body:not(.wizard-mode) .workspace-timeline'),'深色時間軸');
  assert.ok(css.includes('prefers-reduced-motion'),'減少動態');
});

check('威力導演式結構頂選單左素材室中預覽右檢查器底多軌',()=>{
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  assert.ok(css.includes('grid-template-areas:"rail media center inspector" "timeline timeline timeline timeline"'));
  assert.ok(css.includes('.panel-left{grid-area:media')&&css.includes('.panel-right{grid-area:inspector'));
  assert.ok(css.includes('body:not(.wizard-mode) .steps{display:block}'),'頂部選單');
  assert.ok(css.includes('--media-w:272px'),'左素材室寬度');
});

check('AI助手懂全部功能主題與疑難排解',()=>{
  const ctx={block:'caption',hasVideo:true,fileName:'2-2.mp4',duration:739,exportMode:'separate',trimSilences:true,introEnabled:true};
  const cases=[
    ['AI剪片會剪什麼','ai-edit',/1\.5秒/],['完成一部片是什麼','ai-edit',/驗收/],
    ['辨識準確率怎麼樣','asr',/專有名詞/],['翻譯怎麼做','translation',/中泰/],
    ['片頭怎麼加','intro',/2\.5秒/],['怎麼加背景音樂','assets',/混音/],
    ['匯出格式有哪些','export',/ASS/],['匯出規格是什麼','export',/8000Kbps/],
    ['分開模式是什麼','export',/乾淨影片/],['字幕對不上怎麼辦','sync',/自動對齊聲音/],
    ['怎麼改字校對','proof',/逐字稿/],['確認清單是什麼','issues',/口誤/],
    ['章節摘要怎麼產生','chapters',/不編造/],['字幕樣式怎麼改','style',/字幕黃/],
    ['雲端會上傳什麼','privacy',/本機/],['編輯在哪裡','layout',/逐字稿/],
    ['亂碼怎麼辦','troubleshoot',/UTF-8 with BOM/],['字幕會不會閃爍','style',/不會閃/],
    ['匯出變成WebM','export',/MP4 H\.264/],['免費額度用完怎麼辦','privacy',/不會自動扣款/],
    ['貼連結可以下載影片嗎','troubleshoot',/上傳/],
  ];
  for(const [q,topic,pattern] of cases){
    const r=assistantReply(q,[],739,ctx);
    assert.equal(r.topic,topic,`${q} 主題應為${topic}，實際${r.topic}`);
    assert.match(r.text,pattern,q);
    assert.equal(r.needsCloud,false,`${q} 規則要先答，不該先打雲端`);
    assert.ok(r.actions.length>=1&&r.actions.length<=4,`${q} 要有快捷動作`);
    assert.ok(!r.text.includes('。'),`${q} 回覆不用句號`);
  }
  assert.ok(ASSISTANT_TOPICS.includes('powerdirector-mcp'));
  const help=assistantReply('有哪些功能',[],0,ctx);
  for(const t of ['上字幕','切片','AI剪片','片頭片尾','翻譯','匯出','威力導演'])assert.ok(help.text.includes(t),`功能總覽缺${t}`);
});

check('AI助手正常聊天追問與指令直接套用',()=>{
  const ctx={block:'slice',tracks:{zh:{cues:Array.from({length:40},(_,i)=>({start:i*18,end:i*18+10,text:i===20?'例如博卡喇號':'教學內容'}))},en:{cues:[{start:0,end:2,text:'Hello'}]}},lastTopic:'split'};
  for(const q of ['你好嗎','你是誰','好累','哈哈','謝謝','嗯嗯','再見']){
    const r=assistantReply(q,[],720,ctx);
    assert.notEqual(r.action,'unknown',`${q} 要能正常聊天`);
    assert.equal(r.needsCloud,false,q);
  }
  const follow=assistantReply('那英文呢',[],720,ctx);
  assert.match(follow.text,/英文也照同一個切點/);
  const setCut=assistantReply('切在05:34',[],739,ctx);
  assert.equal(setCut.action,'set-cut');
  assert.equal(setCut.actions.find(a=>a.id==='use-cut').cut,334);
  const edge=assistantReply('切在00:05',[],739,ctx);
  assert.equal(edge.action,'cut-out-of-range','太靠邊的切點要擋');
  assert.equal(assistantReply('不要片頭',[],0,ctx).action,'intro-off');
  assert.equal(assistantReply('改分開模式',[],0,ctx).action,'separate');
  const unknown=assistantReply('幫我想一個晚餐菜單',[],0,ctx);
  assert.equal(unknown.needsCloud,true,'規則答不出才用雲端補充');
  const state=scanPageState({...ctx,fileName:'2-2.mp4',duration:739,issueCount:3,assets:{image:true,clips:2},history:[{role:'user',text:'嗨'}]});
  assert.equal(state.fileName,'2-2.mp4');assert.equal(state.issueCount,3);
  assert.equal(state.assets.clips,2);assert.equal(state.history.length,1);
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  assert.ok(app.includes('assistantHistory')&&app.includes('assistantLastTopic'),'助手要記得對話與上一題');
  assert.ok(app.includes("reply.needsCloud && cloudBase()"),'規則優先，答不出才打雲端');
  assert.ok(app.includes("cloudFetch('/generate'"),'雲端補充走/generate');
  assert.ok(app.includes("'trim-off', 'trim-on', 'separate', 'together', 'intro-off', 'intro-on'"),'明確指令直接套用');
  for(const id of ['open-editor','ai-intro','translate','natural','issues','sync-auto','export-srt','pd-mcp-download'])
    assert.ok(app.includes(`action.id === '${id}'`),`快捷動作${id}要有處理`);
});

check('威力導演匯入規格與MCP誠實邊界',()=>{
  const pd=assistantReply('威力導演怎麼匯入SRT',[],0,{block:'caption',hasVideo:true});
  assert.equal(pd.topic,'powerdirector');
  for(const t of ['SRT','字幕工房','VTT','ASS','MP4 H.264 1920×1080 29.97fps 8000Kbps','NVENC','疊兩層','不能直接控制'])
    assert.ok(pd.text.includes(t),`威力導演回答缺${t}`);
  const mcp=assistantReply('威力導演MCP怎麼裝',[],0,{block:'caption'});
  assert.equal(mcp.topic,'powerdirector-mcp');
  for(const t of ['不能直接控制','Windows','PowerDirector MCP server','指令檔'])
    assert.ok(mcp.text.includes(t),`MCP回答缺${t}`);
  assert.ok(mcp.actions.some(a=>a.id==='pd-mcp-download'));
  assert.match(powerDirectorMcpGuide(),/瀏覽器沒有權限/);
  const file=powerDirectorMcpInstructionFile({fileName:'2-2.mp4',cut:334,exportMode:'separate'});
  assert.equal(file.filename,'2-2-威力導演MCP指令檔.md');
  assert.ok(file.text.startsWith('\ufeff'),'指令檔UTF-8 with BOM');
  for(const t of ['mcpServers','<MCP server執行檔或啟動指令>','05:34','分開模式','字幕工房','8000Kbps','不要假裝完成','網站本身不能直接控制'])
    assert.ok(file.text.includes(t),`指令檔缺${t}`);
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  for(const id of ['pd-mcp-section','pd-mcp-guide','btn-pd-mcp-download','btn-pd-mcp-ask','pd-mcp-status'])
    assert.ok(html.includes(`id="${id}"`),`站上MCP區缺${id}`);
  assert.ok(html.includes('威力導演MCP')&&html.includes('網站不能直接控制'));
  assert.ok(html.includes('data-assistant-q="威力導演怎麼匯入SRT"'),'助手快捷問威力導演');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  assert.ok(app.includes('downloadPowerDirectorMcpFile')&&app.includes('powerDirectorMcpGuide()'),'MCP區要接上指令檔產生');
  const worker=readFileSync(new URL('./worker/src/index.js',import.meta.url),'utf8');
  assert.ok(worker.includes("url.pathname === '/generate'"),'Worker要有/generate');
  assert.ok(worker.includes('llama-3.1-8b-instruct-fast'),'雲端聊天模型');
  assert.ok(worker.includes('不能直接控制威力導演'),'雲端回答也要守邊界');
});

check('逐字稿長句自然斷句與配色緊湊列',()=>{
  const long='今天我們要講的是臺灣四周海域的水下文化資產價值所以大家要先看調查結果';
  const cues=segmentLongCues([
    {id:'a',start:0,end:3,text:'接下來我就對',translations:{en:'Next'}},
    {id:'b',start:3,end:12,text:long},
  ]);
  assert.ok(cues.length>2,'長句要拆成多句');
  assert.ok(cues.every(c=>[...c.text].length<=15),cues.map(c=>c.text).join('/'));
  assert.equal(cues[0].translations.en,'Next','短句譯文不動');
  assert.equal(cues[1].start,3); assert.equal(cues[cues.length-1].end,12);
  for(let i=1;i<cues.length;i++) assert.ok(cues[i].start>=cues[i-1].end-0.001,'不重疊');
  const paras=transcriptParagraphs([{start:0,end:12,text:long},{start:13,end:16,text:'我們臺灣四周海域'}]);
  assert.ok(paras[0].lines.length>1 && paras[0].lines.every(l=>[...l].length<=15),'逐字稿視圖逐行15字');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');
  assert.ok(app.includes('segmentLongCues(state.cues, glossary(), { preserveAligned:'),'顯示編輯前強制斷句');
  assert.ok(app.includes('rows="1" data-lang="zh"'),'中文列不再預留兩行空白');
  assert.ok(app.includes("rgba(255,210,31,.18)"),'時間軸字幕塊半透明不整片黃牆');
  assert.ok(css.includes('.cue-highlight{display:none}'),'重複標示行預設收起');
  assert.ok(css.includes('field-sizing:content'),'輸入框依內容高度');
});

check('參考模型斷句詞庫修正翻譯記憶與三語對齊', () => {
  const model = JSON.parse(readFileSync(new URL('./reference-model.json', import.meta.url), 'utf8'));
  assert.ok(model.meta.zhCues > 10000, '訓練中文句數');
  assert.ok(model.meta.avgCueChars > 9 && model.meta.avgCueChars < 10.5, '平均約10字');
  assert.ok(model.segmentation.holdout.f1 > 0.3, '邊界模型留出評估');
  assert.ok(model.glossary.some((g) => g.term === '水下文化資產' && g.en && g.th), '詞庫中英泰');
  assert.ok(model.glossary.some((g) => g.term === 'RAG'), 'RAG詞庫');
  assert.ok(model.translationMemory.length >= 100 && model.translationMemory.length <= 500, '翻譯記憶有上限不整包原始字幕');
  assert.equal(setReferenceModel(model), true);
  const parts = naturalSplitText('接下來我就對我們臺灣四周海域這個水下文化調查的成果做一個介紹剛上面有提到我們自2007年開始我們就對臺灣四周海域');
  assert.equal(parts[0], '接下來', parts.join('／'));
  assert.equal(parts[1], '我就對我們臺灣四周海域', parts.join('／'));
  assert.ok(parts.every((x) => [...x].length <= 15), parts.join('／'));
  const avg = parts.join('').length / parts.length;
  assert.ok(avg >= 7 && avg <= 11, `平均${avg}`);
  assert.equal(referenceTranslationMemoryLookup('接下來', 'en'), 'Next,');
  assert.equal(referenceTranslationMemoryLookup('接下來', 'th'), 'ต่อไป');
  assert.ok(referenceCorrectionSuggestions('水下考骨').some((x) => x.suggestion === '水下考古'));
  assert.ok(detectIssues([{ id: 'x', start: 0, end: 2, text: '水下考骨很重要' }], [])
    .some((i) => i.reason.includes('參考詞庫')));
  // 已對齊中英泰不重切，維持同句數同時間
  const aligned = [
    { id: 'a', start: 0, end: 4, text: '這些活動包括運輸貿易戰爭等等這些活動呢', translations: { en: 'These activities include transport, trade, war and so on.', th: 'กิจกรรมเหล่านี้' } },
    { id: 'b', start: 4, end: 6, text: '接下來', translations: { en: 'Next,', th: 'ต่อไป' } },
  ];
  const kept = segmentLongCues(aligned, []);
  assert.equal(kept.length, 2, '對齊句不拆');
  assert.equal(kept[0].translations.en, aligned[0].translations.en);
  assert.equal(naturalSegmentCues(aligned, []).length, 2, '對齊句不合併重切');
  assert.ok(wrapChineseText(aligned[0].text).split('\n').every((l) => [...l].length <= 15), '長句匯出逐行15字');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("fetch('reference-model.json?v=20270101-0100')"), '網站載入模型');
  assert.ok(app.includes('preserveAligned'), '對照軌存在時保留對齊');
});

checkAsync('翻譯記憶命中不打翻譯器，詞庫譯法受保護', async () => {
  let calls = 0;
  const result = await translateCues(
    [{ id: 'a', start: 0, end: 1, text: '接下來' }, { id: 'b', start: 1, end: 3, text: '水下文化資產很重要' }],
    ['en', 'th'],
    async (text, lang) => { calls++; return lang === 'en' ? 'Underwater cultural heritage is important' : 'มรดกวัฒนธรรมใต้น้ำสำคัญ'; },
    { glossary: [] },
  );
  assert.equal(result.cues[0].translations.en, 'Next,');
  assert.equal(result.cues[0].translations.th, 'ต่อไป');
  assert.equal(calls, 2, '只有非記憶句打翻譯器');
});

check('鍵盤校對拆合、專有名詞標示、一鍵去贅詞、匯出說明', () => {
  const cues = [
    { id: 'a', start: 0, end: 6, text: '好，我們講水下文化資產的價值', translations: { en: 'value' } },
    { id: 'b', start: 6, end: 10, text: '好多同學都覺得好像很難' },
  ];
  const split = splitCueAtOffset(cues, 0, 8);
  assert.equal(split.cues.length, 3);
  assert.equal(split.cues[0].text, '好，我們講水下文');
  assert.equal(split.cues[1].text, '化資產的價值');
  assert.ok(split.cues[0].end > 0.3 && split.cues[1].start === split.cues[0].end && split.cues[1].end === 6, '拆句時間連續不重疊');
  assert.equal(split.focusIndex, 1);
  assert.equal(split.cues[1].translationStatus.en, 'stale', '拆句後譯文待重翻不冒充');
  assert.equal(splitCueAtOffset(cues, 0, 0), null, '句首Enter不拆');
  assert.equal(splitCueAtOffset(cues, 0, cues[0].text.length), null, '句尾Enter不拆');
  const merged = mergeCueWithPrevious(split.cues, 1);
  assert.equal(merged.cues.length, 2);
  assert.equal(merged.cursor, split.cues[0].text.length, '合併後游標在接點');
  assert.ok(!merged.cues[0].text.includes('，，'), '合併不硬加逗號');
  const longMerged = mergeCueWithPrevious([
    { id: 'x', start: 0, end: 4, text: '我們臺灣四周海域的水下' },
    { id: 'y', start: 4, end: 8, text: '文化資產調查結果很重要' },
  ], 1);
  assert.equal(segmentLongCues(longMerged.cues, []).length, 1, '手動合併的長句不被自動拆回去');
  // 標示：專有名詞、疑聽錯、贅詞分開，好多好像不標贅詞
  const segs = highlightSegments('好，我們把中養承諾講完，水下文化資產很重要', ['終養承諾', '水下文化資產']);
  assert.ok(segs.some((x) => x.mark === 'filler' && x.text === '好'), '單獨好標贅詞');
  assert.ok(segs.some((x) => x.mark === 'near' && x.text === '中養承諾' && x.label.includes('終養承諾')), '疑聽錯標示');
  assert.ok(segs.some((x) => x.mark === 'glossary' && x.text === '水下文化資產'), '專有名詞標示');
  const keep = highlightSegments('好多同學覺得好像很好看', []);
  assert.ok(!keep.some((x) => x.mark === 'filler'), '好多好像好看不標贅詞');
  assert.ok(!detectIssues(cues, ['水下文化資產']).some((i) => i.category === 'term-check' && i.term.includes('好')), '贅詞不混進專有名詞確認');
  // 一鍵去贅詞用的同一套預覽：排除法保留詞組
  const plan = userRulesPreview(cues, parseUserRules('嗯\n啊\n呃\n欸\n好', ''), ['水下文化資產']);
  assert.equal(plan.deletedCount, 1, '只刪單獨的好');
  assert.equal(plan.items[0].after.includes('水下文化資產'), true);
  assert.ok(!plan.items.some((i) => i.cueId === 'b'), '好多好像那句不動');
  // 匯出說明一句講清
  assert.ok(exportSummary({ cueCount: 0 }).includes('還沒有字幕'));
  assert.ok(exportSummary({ cueCount: 120, mode: 'together', hasVideo: true, partCount: 2 }).includes('字幕版影片加SRT'));
  assert.ok(exportSummary({ cueCount: 120, mode: 'separate', hasVideo: true }).includes('乾淨影片加SRT'));
  assert.ok(exportSummary({ cueCount: 120, hasVideo: false }).includes('只下載SRT'));
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  for (const needle of ['btn-filler-oneclick', 'splitCueAtOffset(state.cues, i, offset)', 'mergeCueWithPrevious(state.cues, i)', "event.altKey && (event.key === 'ArrowDown'", 'exportSummary({']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['一鍵去贅詞', 'Enter拆句', 'export-summary', '其他格式與樣式']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  assert.ok(css.includes('.cue-row:focus-within .cue-actions'), '動作鈕編輯時才出現');
  assert.ok(css.includes('mark.near'), '疑聽錯標示樣式');
});

check('剪輯風格Skill，風格卡資料、套用風格、匯出SKILL.md', () => {
  const model = JSON.parse(readFileSync(new URL('./reference-model.json', import.meta.url), 'utf8'));
  setReferenceModel(model);
  const profile = editingStyleProfile(model, [
    { id: 'a', start: 0, end: 4, text: '好，我們今天要介紹水下文化資產的價值與調查結果' },
    { id: 'b', start: 4, end: 8, text: '好多同學都覺得好像很難' },
  ]);
  assert.equal(profile.learned, true);
  assert.ok(profile.source.zhCues > 10000 && profile.source.zhFiles >= 50, '風格來源是參考字幕');
  assert.equal(profile.segmentation.targetChars, 10);
  assert.equal(profile.segmentation.maxChars, 15);
  assert.ok(profile.glossaryCount >= 40 && profile.translationMemoryCount >= 100);
  assert.ok(profile.current.over15Count >= 1, '目前字幕長句有被看出來');
  const lines = editingStyleSummary(profile);
  assert.ok(lines[0].includes('學到') && lines.some((x) => x.includes('好多') && x.includes('不刪')), lines.join('／'));
  // 套用：單獨好刪、好多好像保留、長句自然斷到15字內、時間不重疊
  const applied = applyEditingStyle([
    { id: 'a', start: 0, end: 8, text: '好，我們今天要介紹水下文化資產的價值與調查結果。' },
    { id: 'b', start: 8, end: 12, text: '好多同學都覺得好像很難' },
  ], ['水下文化資產'], parseUserRules('嗯\n啊\n呃\n欸\n好', ''));
  assert.ok(applied.cues.every((c) => [...c.text].length <= 15), applied.cues.map((c) => c.text).join('／'));
  assert.ok(!applied.cues.some((c) => c.text.startsWith('好，') || c.text === '好'), '單獨好刪掉');
  assert.ok(applied.cues.some((c) => c.text.includes('好多') && c.text.includes('好像')), '好多好像保留');
  assert.ok(!applied.cues.some((c) => c.text.includes('。')), '不用句號');
  assert.equal(applied.deletedCount, 1);
  for (let i = 1; i < applied.cues.length; i++) assert.ok(applied.cues[i].start >= applied.cues[i - 1].end - 0.001, '不重疊');
  // 已對齊中英泰不重切，改中文標待重翻
  const aligned = applyEditingStyle([
    { id: 'x', start: 0, end: 6, text: '好，這些活動包括運輸貿易戰爭等等這些活動呢', translations: { en: 'These activities', th: 'กิจกรรม' } },
  ], [], parseUserRules('好', ''));
  assert.equal(aligned.alignedPreserved, true);
  assert.equal(aligned.cues.length, 1, '對齊句不拆');
  assert.equal(aligned.cues[0].translations.en, 'These activities');
  assert.equal(aligned.cues[0].translationStatus.en, 'stale', '改中文標待重翻');
  // 匯出SKILL.md
  const file = editingStyleSkillMarkdown(profile);
  assert.equal(file.filename, '剪輯風格-skill.md');
  assert.ok(file.text.startsWith('\ufeff---\nname: ai-subtitle-editing-style'), 'frontmatter');
  for (const needle of ['## 工作流程', '約10字一句', '好多', '水下文化資產', 'UTF-8 with BOM', '不是大模型訓練', '只用免費工具', 'PowerDirector MCP']) {
    assert.ok(file.text.includes(needle), `SKILL.md要有${needle}`);
  }
  assert.ok(!file.text.includes('。'), 'Skill不用句號');
  // 助手與介面接線
  const reply = assistantReply('剪輯風格Skill', [], 0, {});
  assert.ok(reply.text.includes('套用風格') && reply.actions.some((a) => a.id === 'download-skill'), reply.text);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  for (const needle of ['renderStyleCard()', 'applyEditingStyle(state.cues, glossary(), userRules())', 'editingStyleSkillMarkdown(editingStyleProfile(state.cues))', "action.id === 'apply-style'"]) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['剪輯風格Skill', 'id="style-card"', 'id="btn-apply-style"', 'id="btn-download-skill"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  assert.ok(css.includes('.style-card .style-stats'), '風格卡樣式');
});

check('設計品味定版，焦點看得見、微互動快、減少動態全停', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ['--ease-out:cubic-bezier(.23,1,.32,1)', '--dur-fast:120ms',
    ':focus-visible{outline:none;box-shadow:var(--focus-ring)}',
    'button:active:not(:disabled)', 'transform:scale(.98)',
    '@media(hover:none)', '.cue-actions button{min-height:32px',
    'font-family:var(--mono)', '::selection{background:#ffd21f',
    'animation-iteration-count:1!important', '.preview-empty:after{display:none}']) {
    assert.ok(css.includes(needle), `設計層要有${needle}`);
  }
  assert.ok(html.includes('name="theme-color"'), '主題色');
  assert.ok(html.includes('styles.css?v=20270101-0100'), '快取版本20270101-0100');
});

check('指令面板搜尋指令、字幕與註記', () => {
  const cues = [
    { id: 'a', start: 10, end: 14, text: '水下文化資產的價值', translations: { en: 'Underwater cultural heritage' } },
    { id: 'b', start: 334, end: 338, text: '接下來看博卡喇號' },
  ];
  const tacks = [{ id: 't1', time: 334, text: '這裡是下集開頭' }];
  assert.ok(COMMAND_PALETTE_COMMANDS.length >= 15);
  assert.ok(searchCommandPalette('', cues, tacks).every((x) => x.kind === 'command'), '空搜尋只列指令');
  assert.ok(searchCommandPalette('斷句', cues, tacks).some((x) => x.id === 'natural'));
  assert.ok(searchCommandPalette('專案', cues, tacks).some((x) => x.id === 'export-project'));
  const cueHit = searchCommandPalette('博卡喇', cues, tacks).find((x) => x.kind === 'cue');
  assert.equal(cueHit.start, 334);
  assert.ok(cueHit.hint.includes('05:34'));
  assert.ok(searchCommandPalette('下集開頭', cues, tacks).some((x) => x.kind === 'tack'));
  assert.equal(searchCommandPalette('完全找不到的詞xyz', cues, tacks).length, 0);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ['openCommandPalette()', "event.key.toLowerCase() === 'k'", 'ArrowDown', 'choosePaletteItem(paletteItems[paletteActive])']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['id="btn-command-palette"', 'id="command-palette"', 'id="command-palette-input"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
});

check('時間註記Tacks增刪、排序、繁體與預設目前句', () => {
  let result = addTack([], { time: 334.25, text: '', cueText: '接下來看博卡喇號。' });
  assert.equal(result.tack.text, '接下來看博卡喇號');
  assert.equal(result.tack.time, 334.25);
  result = addTack(result.tacks, { time: 10, text: '這裡检查專有名詞' });
  assert.deepEqual(result.tacks.map((t) => t.time), [10, 334.25], '照時間排序');
  assert.ok(result.tacks[0].text.includes('檢查'), '註記強制繁體');
  assert.ok(!result.tacks.some((t) => t.text.includes('。')), '註記不用句號');
  assert.equal(addTack(result.tacks, { time: 1, text: '', cueText: '' }).tack, null, '沒文字不新增');
  const removed = removeTack(result.tacks, result.tacks[0].id);
  assert.equal(removed.length, 1);
  assert.deepEqual(normalizeTacks([{ time: 'x', text: '壞' }, null, { time: 5, text: '好' }]).map((t) => t.time), [5]);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ["localStorage.setItem('ai-subtitle:tacks'", 'renderTacks()', '時間註記Tacks']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['id="tack-text"', 'id="btn-add-tack"', 'id="tack-list"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
});

check('專案檔JSON序列化、還原與錯誤格式不壞資料', () => {
  const input = {
    fileName: '2-2.mp4',
    cues: [{ id: 'a', start: 13.279, end: 17, text: '水下文化資產的價值。', translations: { en: 'Value', th: 'คุณค่า' }, translationStatus: { en: 'done' } }],
    originalCues: [{ id: 'o', start: 13.279, end: 17, text: '原稿' }],
    tacks: [{ id: 't1', time: 334, text: '下集從這裡開始' }],
    subtitleStyle: { preset: 'yellow', size: 34, position: 'bottom', color: 'yellow', noPunctuation: true },
    exportMode: 'separate', cut: 334,
    intro: { enabled: true, title: '水下文化資產', subtitle: '上集', outro: '謝謝觀看', brand: 'AI字幕' },
    rules: { glossary: '水下文化資產', deleteWords: '嗯\n好', replaceRules: '考骨→考古' },
    exportedAt: '2026-12-31T12:00:00.000Z',
  };
  const file = projectFileDownload(input);
  assert.equal(file.filename, '2-2-專案.json');
  assert.ok(!file.text.includes('。'), '專案檔中文不用句號');
  const parsed = parseProjectFile(file.text);
  assert.equal(parsed.ok, true, parsed.error);
  assert.equal(parsed.project.cues[0].translations.en, 'Value');
  assert.equal(parsed.project.cues[0].translations.th, 'คุณค่า');
  assert.equal(parsed.project.tacks[0].time, 334);
  assert.equal(parsed.project.exportMode, 'separate');
  assert.equal(parsed.project.cut, 334);
  assert.equal(parsed.project.subtitleStyle.preset, 'yellow');
  assert.equal(serializeProject(input).format, 'ai-subtitle-project');
  for (const bad of ['不是json', '{"format":"別的","version":1,"cues":[]}',
    '{"format":"ai-subtitle-project","version":99,"cues":[]}',
    '{"format":"ai-subtitle-project","version":1}',
    '{"format":"ai-subtitle-project","version":1,"cues":[{"start":"x","end":2,"text":"壞"}]}',
    '{"format":"ai-subtitle-project","version":1,"cues":[],"tacks":{}}']) {
    const result = parseProjectFile(bad);
    assert.equal(result.ok, false, bad);
    assert.ok(result.error.includes('現有字幕沒有被動到'), result.error);
  }
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const needle of ['projectFileDownload(currentProjectInput())', 'parseProjectFile(await file.text())', "pushUndo('匯入專案檔')"]) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  for (const needle of ['id="btn-export-project"', 'id="project-input"', '專案檔']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
});

check('批次變更清單與OvO共享UI/UX數值', () => {
  const summary = batchChangeSummary({ label: '去贅詞完成', afterCount: 120, changedCount: 8, deletedCount: 11, replacedCount: 2 });
  for (const needle of ['共120句', '改8句', '刪贅詞11個', '替換2處', '可按復原還原']) {
    assert.ok(summary.includes(needle), summary);
  }
  assert.ok(batchChangeSummary({ label: '自然斷句完成', beforeCount: 100, afterCount: 140 }).includes('100句變140句'));
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  for (const needle of ['min-height:56px', 'max-width:1200px', 'padding-left:32px', 'padding-left:16px',
    'clamp(56px,6vw,72px)', 'clamp(36px,11vw,44px)', 'transform:scale(.98)',
    'outline:2px solid #ffd21f', '.command-palette-item.active', '.tack-time']) {
    assert.ok(css.includes(needle), `css要有${needle}`);
  }
});


check('處理位置講清楚，雲端送音訊片段、失敗退本機狀態跟著改', () => {
  const cloud = processingLocationNotice({ cloudUrl: 'https://example.workers.dev' });
  assert.equal(cloud.mode, 'cloud');
  assert.ok(cloud.label.includes('雲端免費辨識'));
  assert.ok(cloud.detail.includes('只把音訊片段送到免費雲端'));
  assert.ok(cloud.detail.includes('影片不會被本站保存'));
  assert.ok(!cloud.detail.includes('完全不上傳'));
  const local = processingLocationNotice({ cloudUrl: '' });
  assert.equal(local.mode, 'local');
  assert.ok(local.label.includes('本機辨識'));
  const fallback = processingLocationNotice({ cloudUrl: 'https://example.workers.dev', mode: 'fallback-local' });
  assert.equal(fallback.mode, 'fallback-local');
  assert.ok(fallback.detail.includes('已改在這台裝置'));
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const needle of ['id="processing-location-home"', 'id="processing-location-editor"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  for (const needle of ['renderProcessingLocation(\'cloud\')', 'renderProcessingLocation(\'fallback-local\')', 'processingLocationNotice({']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  assert.ok(html.includes('styles.css?v=20270101-0100'), '快取版本20270101-0100');
});

check('術語自動萃取英文、數字單位與重複中文詞組，勾選加入詞庫', () => {
  const cues = [
    { id: 'a', start: 0, end: 3, text: '水下文化資產需要RAG檢索，保存30分鐘' },
    { id: 'b', start: 3, end: 6, text: '水下文化資產的價值與RAG應用' },
    { id: 'c', start: 6, end: 9, text: '再次介紹水下文化資產與博卡喇號' },
  ];
  const candidates = extractTermCandidates(cues, []);
  const terms = candidates.map((item) => item.term);
  assert.ok(terms.includes('水下文化資產'), terms.join('、'));
  assert.ok(terms.includes('RAG'), terms.join('、'));
  assert.ok(terms.includes('30分鐘'), terms.join('、'));
  assert.ok(candidates.find((item) => item.term === 'RAG').example.includes('RAG'));
  assert.ok(!extractTermCandidates(cues, [{ term: 'RAG' }]).some((item) => item.term === 'RAG'), '已在詞庫不重複列');
  assert.deepEqual(extractTermCandidates([{ text: '大家好' }], []), [], '找不到回空清單');
  const merged = mergeGlossaryTerms('既有詞', ['RAG', '水下文化資產', 'RAG']);
  assert.equal(merged.added, 2);
  assert.ok(merged.text.includes('既有詞\nRAG\n水下文化資產'));
  assert.equal(mergeGlossaryTerms(merged.text, ['RAG']).added, 0, '重複加入不重複');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const needle of ['id="btn-extract-terms"', 'id="btn-add-terms"', 'id="term-candidates"']) {
    assert.ok(html.includes(needle), `html要有${needle}`);
  }
  for (const needle of ['extractTermCandidates(state.cues, glossaryEntries())', 'mergeGlossaryTerms(els.glossary.value, checked)', '找不到新的術語候選']) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
});

check('翻譯反思過長、照抄與術語不一致，只建議不自動改', () => {
  const glossary = [{ term: '水下文化資產', translation: 'underwater cultural heritage' }];
  const long = translationReflection(
    '水下文化資產的價值',
    'It is important to note that in order to understand the value of underwater cultural heritage, we really need to look at a large number of very detailed examples from many different places and periods of history',
    'en', glossary,
  );
  assert.ok(long.some((item) => item.kind === 'too-long' && item.suggestion), JSON.stringify(long));
  const shortened = long.find((item) => item.kind === 'too-long').suggestion;
  assert.ok(shortened.length < 120 && shortened.includes('underwater cultural heritage'));
  const copied = translationReflection('水下文化資產', '水下文化資產', 'en', glossary);
  assert.ok(copied.some((item) => item.kind === 'copied' && item.suggestion === 'underwater cultural heritage'));
  const term = translationReflection('水下文化資產的價值', 'The value of heritage', 'en', glossary);
  assert.ok(term.some((item) => item.kind === 'term' && item.suggestion.includes('underwater cultural heritage')));
  const issues = translationCheckIssues([
    { id: 'x', start: 0, end: 3, text: '水下文化資產的價值', translations: { en: 'The value of heritage' }, translationStatus: { en: 'ok' } },
  ], ['en'], glossary);
  assert.equal(issues.length, 1);
  assert.ok(issues[0].suggestion.includes('underwater cultural heritage'), '清單帶反思建議');
  assert.ok(Array.isArray(issues[0].reflections) && issues[0].reflections.length >= 1);
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const needle of ['套用反思建議', '反思建議，', "cue.translations[issue.lang] = cleanTranslationText(issue.suggestion, issue.lang)"]) {
    assert.ok(app.includes(needle), `app要有${needle}`);
  }
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('OpenSubs（AGPL）') && readme.includes('VideoLingo（Apache-2.0）'));
  assert.ok(CREDIT_ENTRIES.some((entry) => entry.name.includes('OpenSubs') && entry.license === 'AGPL'));
  assert.ok(CREDIT_ENTRIES.some((entry) => entry.name.includes('VideoLingo') && entry.license === 'Apache-2.0'));
});
