// One-Click Page Translate
// Кнопка RU/EN в правом нижнем углу: переводит текстовые узлы страницы
// (включая Slate/contenteditable, которые пропускает встроенный переводчик Chrome)
// через бесплатный Google Translate (gtx). Повторный клик возвращает оригинал.

(() => {
  const BTN_ID = "opt-btn";
  const MIN_TEXT_LEN = 20;      // минимальная длина узла для перевода
  const CHUNK_LEN = 2500;       // батч символов на запрос
  const SEP = "\n§§§§\n";       // разделитель внутри батча

  let translated = false;
  let originals = null; // Map<Element, string>
  const rus = /[а-яё]/i;
  const lat = /[a-z]/i;

  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.textContent = "RU";
  btn.style.cssText =
    "position:fixed;bottom:20px;right:20px;z-index:2147483647;border:none;border-radius:10px;" +
    "padding:10px 16px;font:600 14px system-ui,sans-serif;cursor:grab;color:#fff;" +
    "background:#2456e6;box-shadow:0 6px 20px rgba(0,0,0,.3);touch-action:none;user-select:none;";
  btn.title = "Клик — перевести/вернуть оригинал. Перетащите, чтобы переместить кнопку.";

  function collectNodes() {
    // Листовые элементы с собственным текстовым узлом, содержащим латиницу.
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.nodeValue.trim();
      if (text.length < MIN_TEXT_LEN) continue;
      if (!lat.test(text)) continue;          // уже русский или не текст
      if (node.parentElement.closest("script,style,noscript,svg,code,pre,#" + BTN_ID)) continue;
      const host = node.parentElement;
      if (seen.has(host)) continue;
      seen.add(host);
      out.push(host);
    }
    return out;
  }

  async function gtx(text) {
    const url = "https://translate.googleapis.com/translate_a/single" +
      "?client=gtx&sl=auto&tl=ru&dt=t&q=" + encodeURIComponent(text);
    const r = await fetch(url);
    const j = await r.json();
    return (j[0] || []).map((seg) => seg[0]).join("");
  }

  async function translateChunks(nodes) {
    const texts = nodes.map((n) => n.textContent.trim());
    const batches = [];
    let cur = [], len = 0;
    for (const t of texts) {
      if (len + t.length > CHUNK_LEN && cur.length) { batches.push(cur); cur = []; len = 0; }
      cur.push(t); len += t.length;
    }
    if (cur.length) batches.push(cur);
    const translatedAll = [];
    for (const b of batches) {
      const joined = b.join(SEP);
      const res = await gtx(joined);
      translatedAll.push(...res.split(SEP).map((s) => s.trim()));
    }
    return translatedAll;
  }

  async function toRussian() {
    btn.textContent = "…";
    const nodes = collectNodes();
    originals = new Map();
    const translatedTexts = await translateChunks(nodes);
    nodes.forEach((n, i) => {
      originals.set(n, n.textContent);
      const t = translatedTexts[i] || "";
      if (t) {
        // заменяем только текстовые узлы, чтобы не порушить обработчики
        const tn = [...n.childNodes].find((c) => c.nodeType === Node.TEXT_NODE && c.nodeValue.trim().length >= MIN_TEXT_LEN);
        if (tn) tn.nodeValue = t;
        else n.textContent = t;
      }
    });
    btn.textContent = "EN";
    translated = true;
  }

  function toOriginal() {
    if (originals) {
      for (const [n, original] of originals) {
        const tn = [...n.childNodes].find((c) => c.nodeType === Node.TEXT_NODE && c.nodeValue.trim().length >= MIN_TEXT_LEN);
        if (tn) tn.nodeValue = original; else n.textContent = original;
      }
      originals = null;
    }
    btn.textContent = "RU";
    translated = false;
  }

  // Drag + клик: перетаскивание за кнопку, клик без смещения — переключение перевода.
  let drag = null, moved = false;
  btn.addEventListener("mousedown", (e) => {
    const r = btn.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY };
    moved = false;
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    if (!moved && (Math.abs(e.clientX - drag.sx) > 4 || Math.abs(e.clientY - drag.sy) > 4)) moved = true;
    if (!moved) return;
    const w = btn.offsetWidth, h = btn.offsetHeight;
    const x = Math.min(Math.max(e.clientX - drag.dx, 8), window.innerWidth - w - 8);
    const y = Math.min(Math.max(e.clientY - drag.dy, 8), window.innerHeight - h - 8);
    btn.style.right = "auto";
    btn.style.bottom = "auto";
    btn.style.left = x + "px";
    btn.style.top = y + "px";
  });
  window.addEventListener("mouseup", () => {
    const wasMoved = moved;
    drag = null;
    moved = false;
    if (!wasMoved) {
      if (translated) toOriginal(); else toRussian();
    }
  });

  document.body.appendChild(btn);
})();
