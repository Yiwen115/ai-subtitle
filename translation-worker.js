// 翻譯 Web Worker：免費瀏覽器端模型，文字不離開這台電腦
// 英文用OPUS-MT中英／英中，泰文用NLLB-200中泰／泰中
// 加速：優先Transformers.js v3 WebGPU，失敗退WASM，再失敗退v2量化版；支援批次翻譯
// 模型第一次下載後存瀏覽器快取，之後不重下載

const MODELS = {
  'zh-en': 'Xenova/opus-mt-zh-en',
  'en-zh': 'Xenova/opus-mt-en-zh',
  'zh-th': 'Xenova/nllb-200-distilled-600M',
  'th-zh': 'Xenova/nllb-200-distilled-600M',
};
const NLLB_CODES = { zh: 'zho_Hant', en: 'eng_Latn', th: 'tha_Thai' };
const pipelines = new Map();
let queue = Promise.resolve();

async function loadPipeline(route, requestId) {
  const model = MODELS[route];
  if (!model) throw new Error('不支援的翻譯方向');
  if (!pipelines.has(model)) {
    const loading = (async () => {
      const onProgress = (p) => {
        if (p.status === 'progress' && p.file && p.file.endsWith('.onnx')) {
          self.postMessage({
            type: 'model-progress', id: requestId, model, file: p.file,
            progress: p.progress || 0, loaded: p.loaded || 0, total: p.total || 0,
          });
        } else if (p.status === 'ready') {
          self.postMessage({ type: 'model-ready', id: requestId, model });
        }
      };
      const attempts = [];
      if (typeof navigator !== 'undefined' && navigator.gpu) attempts.push({ version: 3, device: 'webgpu' });
      attempts.push({ version: 3, device: 'wasm' }, { version: 2, device: 'wasm' });
      let lastError = null;
      for (const attempt of attempts) {
        try {
          if (attempt.version === 3) {
            const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2');
            env.allowLocalModels = false;
            env.useBrowserCache = true;
            return await pipeline('translation', model, {
              device: attempt.device, dtype: 'q8', progress_callback: onProgress,
            });
          }
          const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
          env.allowLocalModels = false;
          env.useBrowserCache = true;
          return await pipeline('translation', model, { quantized: true, progress_callback: onProgress });
        } catch (err) { lastError = err; }
      }
      throw lastError || new Error('翻譯模型載入失敗');
    })();
    pipelines.set(model, loading);
    loading.catch(() => pipelines.delete(model));
  }
  return pipelines.get(model);
}

function optionsFor(route, source, target) {
  const options = { max_new_tokens: 256 };
  if (MODELS[route].includes('nllb')) {
    options.src_lang = NLLB_CODES[source];
    options.tgt_lang = NLLB_CODES[target];
  }
  return options;
}

async function translate(msg) {
  const { id, text, source = 'zh', target = 'en' } = msg;
  const route = `${source}-${target}`;
  const translator = await loadPipeline(route, id);
  const output = await translator(text, optionsFor(route, source, target));
  const first = Array.isArray(output) ? output[0] : output;
  const translated = String(first?.translation_text || first?.generated_text || '').trim();
  if (!translated) throw new Error('譯文空白');
  self.postMessage({ type: 'translated', id, text: translated, model: MODELS[route] });
}

async function translateBatch(msg) {
  const { id, texts, source = 'zh', target = 'en' } = msg;
  const route = `${source}-${target}`;
  const translator = await loadPipeline(route, id);
  const output = await translator(texts, optionsFor(route, source, target));
  const list = Array.isArray(output) ? output : [output];
  const translated = list.map((item) => String(item?.translation_text || item?.generated_text || '').trim());
  if (translated.length !== texts.length || translated.some((t) => !t)) throw new Error('譯文空白');
  self.postMessage({ type: 'translated', id, text: translated, model: MODELS[route] });
}

self.onmessage = (event) => {
  const msg = event.data;
  if (msg.type !== 'translate' && msg.type !== 'translate-batch') return;
  queue = queue.then(() => (msg.type === 'translate-batch' ? translateBatch(msg) : translate(msg))).catch((err) => {
    self.postMessage({
      type: 'error', id: msg.id,
      message: String(err && err.message ? err.message : err),
    });
  });
};
