// 翻譯 Web Worker：免費瀏覽器端模型，文字不離開這台電腦
// 英文用 OPUS-MT 中英／英中，泰文用 NLLB-200 中泰／泰中
// 第一次使用下載量化模型並存進瀏覽器快取，之後不用重抓
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

env.allowLocalModels = false;
env.useBrowserCache = true;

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
    const loading = pipeline('translation', model, {
      quantized: true,
      progress_callback: (p) => {
        if (p.status === 'progress' && p.file && p.file.endsWith('.onnx')) {
          self.postMessage({
            type: 'model-progress', id: requestId, model, file: p.file,
            progress: p.progress || 0, loaded: p.loaded || 0, total: p.total || 0,
          });
        } else if (p.status === 'ready') {
          self.postMessage({ type: 'model-ready', id: requestId, model });
        }
      },
    });
    pipelines.set(model, loading);
    loading.catch(() => pipelines.delete(model));
  }
  return pipelines.get(model);
}

async function translate(msg) {
  const { id, text, source = 'zh', target = 'en' } = msg;
  const route = `${source}-${target}`;
  const translator = await loadPipeline(route, id);
  const options = { max_new_tokens: 256 };
  if (MODELS[route].includes('nllb')) {
    options.src_lang = NLLB_CODES[source];
    options.tgt_lang = NLLB_CODES[target];
  }
  const output = await translator(text, options);
  const first = Array.isArray(output) ? output[0] : output;
  const translated = String(first?.translation_text || first?.generated_text || '').trim();
  if (!translated) throw new Error('譯文空白');
  self.postMessage({ type: 'translated', id, text: translated, model: MODELS[route] });
}

self.onmessage = (event) => {
  const msg = event.data;
  if (msg.type !== 'translate') return;
  queue = queue.then(() => translate(msg)).catch((err) => {
    self.postMessage({
      type: 'error', id: msg.id,
      message: String(err && err.message ? err.message : err),
    });
  });
};
