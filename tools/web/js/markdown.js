function resolveAttachmentWebUrl(href) {
  if (typeof window === "undefined" || !window.location || !/^https?:$/i.test(window.location.protocol)) {
    return null;
  }
  const match = href.match(/^\.\.\/attachments\/(.+)$/);
  if (!match) return null;
  return "/attachments/" + match[1];
}

function resolveUrl(base, href) {
  if (href == null) return href;
  href = String(href);
  if (href === "" || href.startsWith("#")) return href;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  if (href.startsWith("//")) return href;
  const attachmentUrl = resolveAttachmentWebUrl(href);
  if (attachmentUrl) return attachmentUrl;
  try { return new URL(href, base).href; } catch (e) { return href; }
}

function referenceHref(target) {
  return "#mt-card-" + encodeURIComponent(target.id).replace(/[!'()*]/g,
    char => "%" + char.charCodeAt(0).toString(16));
}

function referenceSource(task, field, value, spanList) {
  // Python offsets count Unicode characters; Array.from does the same in JS.
  let source = Array.from(value == null ? (task[field] || "") : value);
  const spans = spanList || (task.reference_spans || {})[field] || [];
  // Offsets come from the shared core scanner. Work backwards to preserve them.
  for (const occurrence of [...spans].reverse()) {
    if (occurrence.state !== "resolved") continue;
    source = source.slice(0, occurrence.start).concat(
      "[" + source.slice(occurrence.start, occurrence.end).join("") + "](" + referenceHref(occurrence.target) + ")",
      source.slice(occurrence.end));
  }
  return source.join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function protectMathSpans(source) {
  const text = String(source || "");
  const mathList = [];
  let token = "MTMATH";
  while (text.includes("@@" + token)) token += "_";
  const pattern = /(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1(?=\r?\n|$)|(`+)[^\r\n`]+\2|(\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$)|(\\\([\s\S]*?\\\)|\$(?!\s|\$)((?:\\\$|[^\$\r\n])+?)(?<!\s|\$)\$)/g;

  const protectedSource = text.replace(pattern, (match, fence, inlineCode, displayMath, inlineMath) => {
    if (fence || inlineCode) return match;
    const math = displayMath || inlineMath;
    if (math) {
      const index = mathList.length;
      mathList.push(math);
      return "@@" + token + index + "@@";
    }
    return match;
  });
  return { protectedSource, mathList, token };
}

function restoreMathSpans(html, mathList, token = "MTMATH") {
  if (!mathList || !mathList.length) return html;
  const escapedToken = String(token).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("@@" + escapedToken + "(\\d+)@@", "g");
  return String(html || "").replace(re, (match, indexStr) => {
    const index = parseInt(indexStr, 10);
    const math = mathList[index];
    return math != null ? escapeHtml(math) : match;
  });
}

function isSafeImageLinkHref(src) {
  const value = String(src || "").trim();
  if (!value) return false;
  if (value.startsWith("/") || value.startsWith("./") || value.startsWith("../")) return !value.startsWith("//");
  return /^https?:\/\//i.test(value);
}

function renderMarkdown(task, source) {
  const renderer = new marked.Renderer();
  const origLink = renderer.link.bind(renderer);
  renderer.link = function (...args) {
    const token = args[0];
    if (token && typeof token === "object" && "href" in token) {
      const isCardRef = (token.href && token.href.startsWith("#mt-card-")) ||
        (task.references || []).some(ref => ref.state === "resolved" &&
          token.href === referenceHref(ref.target));
      args[0] = Object.assign({}, token, {
        href: resolveUrl(task.base_uri || "", token.href),
        title: isCardRef ? undefined : token.title,
      });
    } else if (typeof token === "string") {
      const isCardRef = token.startsWith("#mt-card-") ||
        (task.references || []).some(ref => ref.state === "resolved" &&
          token === referenceHref(ref.target));
      args[0] = resolveUrl(task.base_uri || "", token);
      if (isCardRef) args[1] = undefined;
    }
    return origLink(...args);
  };
  const origImage = renderer.image.bind(renderer);
  renderer.image = function (...args) {
    const token = args[0];
    if (token && typeof token === "object" && "href" in token) {
      args[0] = Object.assign({}, token, { href: resolveUrl(task.base_uri || "", token.href) });
    } else if (typeof token === "string") {
      args[0] = resolveUrl(task.base_uri || "", token);
    }
    return origImage(...args);
  };
  const parseOptions = { gfm: true, breaks: false, renderer };
  if (typeof marked.Tokenizer === "function") {
    const tokenizer = new marked.Tokenizer();
    const origInlineText = tokenizer.inlineText.bind(tokenizer);
    tokenizer.inlineText = function (src) {
      // Work around marked 15.0.12's GFM inline.text regex `^([`~]+|[^`~])`, which
      // consumes adjacent `~` and `` ` `` together (e.g. ~`0.5` eats the opening backtick).
      const match = src.match(/^(~+)(?=`)|^(`+)(?=~)/);
      if (match) {
        return {
          type: "text",
          raw: match[0],
          text: match[0],
          escaped: this.lexer.state.inRawBlock,
        };
      }
      return origInlineText(src);
    };
    parseOptions.tokenizer = tokenizer;
  }
  const protectedMath = protectMathSpans(source || "");
  const raw = marked.parse(protectedMath.protectedSource, parseOptions);
  const restored = restoreMathSpans(raw, protectedMath.mathList, protectedMath.token);
  const sanitized = DOMPurify.sanitize(restored, { USE_PROFILES: { html: true }, ADD_ATTR: ["target", "rel"] });
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const container = document.createElement("div");
    // DOMPurify has already sanitized the HTML. setHTML's default sanitizer strips task checkbox inputs.
    container.innerHTML = sanitized;
    if (typeof window !== "undefined" && window.renderMathInElement) {
      window.renderMathInElement(container, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false,
        ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"]
      });
    }
    container.querySelectorAll("img[src]").forEach(img => {
      if (img.closest("a")) return;
      const src = img.getAttribute("src");
      if (!isSafeImageLinkHref(src)) return;
      const link = document.createElement("a");
      link.className = "mt-image-link";
      link.setAttribute("href", src);
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
      img.parentNode.insertBefore(link, img);
      link.appendChild(img);
    });
    container.querySelectorAll('a[href^="/attachments/"]').forEach(link => {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
    });
    return container.innerHTML;
  }
  return sanitized;
}

function hasMarkdownLibs() {
  return typeof window !== "undefined" && Boolean(window.marked && window.DOMPurify);
}

const DIAGRAM_SVG_CACHE_MAX = 100;
const VENDOR_SCRIPT_PROMISES = new Map();

function currentDiagramTheme() {
  if (typeof document !== "undefined" && document.documentElement) {
    const explicit = document.documentElement.dataset && document.documentElement.dataset.theme;
    if (explicit === "dark") return "dark";
    if (explicit === "light") return "light";
  }
  try {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch (_) {}
  return "light";
}

function loadVendorScript(url, getGlobal, label) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(null);
  }
  const existing = getGlobal();
  if (existing) return Promise.resolve(existing);
  if (!window.location || !/^https?:$/i.test(window.location.protocol)) {
    return Promise.resolve(null);
  }
  if (VENDOR_SCRIPT_PROMISES.has(url)) return VENDOR_SCRIPT_PROMISES.get(url);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.addEventListener("load", () => {
      const loaded = getGlobal();
      if (loaded) {
        resolve(loaded);
      } else {
        VENDOR_SCRIPT_PROMISES.delete(url);
        reject(new Error(label + " library did not initialize."));
      }
    }, { once: true });
    script.addEventListener("error", () => {
      VENDOR_SCRIPT_PROMISES.delete(url);
      reject(new Error("Could not load the " + label + " diagram library."));
    }, { once: true });
    (document.head || document.documentElement).appendChild(script);
  });
  VENDOR_SCRIPT_PROMISES.set(url, promise);
  return promise;
}

function cacheDiagramSvg(cache, key, svg) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, svg);
  while (cache.size > DIAGRAM_SVG_CACHE_MAX) {
    cache.delete(cache.keys().next().value);
  }
}

function setDiagramError(target, className, message) {
  if (!target || !target.parentNode) return;
  const next = target.nextElementSibling;
  const existing = next && next.classList && next.classList.contains(className) ? next : null;
  if (!message) {
    if (existing) existing.remove();
    return;
  }
  const note = existing || document.createElement("p");
  note.className = className;
  note.setAttribute("role", "status");
  note.textContent = message;
  if (!existing) target.insertAdjacentElement("afterend", note);
}

const MERMAID_SCRIPT_URL = "/vendor/mermaid/dist/mermaid.min.js";
const MERMAID_SVG_CACHE = new Map();
let mermaidRenderCounter = 0;
let mermaidInitializedTheme = "";

function loadMermaidLibrary() {
  return loadVendorScript(
    MERMAID_SCRIPT_URL,
    () => (window.mermaid && typeof window.mermaid.render === "function" ? window.mermaid : null),
    "Mermaid",
  );
}

function createMermaidFigure(source, theme, svg) {
  const figure = document.createElement("div");
  figure.className = "mt-mermaid";
  figure.setAttribute("data-mt-mermaid-theme", theme);
  figure.setAttribute("data-mt-mermaid-source", source);
  figure.innerHTML = svg;
  return figure;
}

function renderMermaidBlocks(root) {
  if (!root || typeof root.querySelectorAll !== "function") return Promise.resolve();
  const theme = currentDiagramTheme() === "dark" ? "dark" : "default";
  const pending = [];

  // Re-render already-rendered diagrams if the active theme changed.
  root.querySelectorAll(".mt-mermaid[data-mt-mermaid-source]").forEach(el => {
    if (el.getAttribute("data-mt-mermaid-theme") === theme) return;
    const source = el.getAttribute("data-mt-mermaid-source") || "";
    if (!source.trim()) return;
    const cacheKey = theme + "\0" + source;
    if (MERMAID_SVG_CACHE.has(cacheKey)) {
      el.replaceWith(createMermaidFigure(source, theme, MERMAID_SVG_CACHE.get(cacheKey)));
    } else {
      pending.push({ target: el, source, cacheKey });
    }
  });

  // Render newly inserted ```mermaid fenced code blocks.
  root.querySelectorAll("pre > code.language-mermaid").forEach(code => {
    const pre = code.parentElement;
    if (!pre || pre.getAttribute("data-mt-mermaid-rendering") === theme) return;
    const source = (code.textContent || "").trim();
    if (!source) return;
    const cacheKey = theme + "\0" + source;
    if (MERMAID_SVG_CACHE.has(cacheKey)) {
      setDiagramError(pre, "mt-mermaid-error", "");
      pre.replaceWith(createMermaidFigure(source, theme, MERMAID_SVG_CACHE.get(cacheKey)));
    } else {
      pre.setAttribute("data-mt-mermaid-rendering", theme);
      pending.push({ target: pre, source, cacheKey });
    }
  });

  if (!pending.length) return Promise.resolve();

  return loadMermaidLibrary().then(async mermaid => {
    if (!mermaid) {
      pending.forEach(item => item.target.removeAttribute("data-mt-mermaid-rendering"));
      return;
    }
    if (mermaidInitializedTheme !== theme) {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme,
      });
      mermaidInitializedTheme = theme;
    }
    for (const item of pending) {
      if (!item.target.isConnected) continue;
      if (MERMAID_SVG_CACHE.has(item.cacheKey)) {
        setDiagramError(item.target, "mt-mermaid-error", "");
        item.target.replaceWith(createMermaidFigure(item.source, theme, MERMAID_SVG_CACHE.get(item.cacheKey)));
        continue;
      }
      const renderId = "mt-mermaid-" + (++mermaidRenderCounter);
      try {
        const result = await mermaid.render(renderId, item.source);
        const svg = typeof result === "string" ? result : (result && result.svg) || "";
        if (!svg) throw new Error("Empty diagram output.");
        cacheDiagramSvg(MERMAID_SVG_CACHE, item.cacheKey, svg);
        if (!item.target.isConnected) continue;
        setDiagramError(item.target, "mt-mermaid-error", "");
        item.target.replaceWith(createMermaidFigure(item.source, theme, svg));
      } catch (error) {
        if (typeof document !== "undefined") {
          for (const strayId of [renderId, "d" + renderId]) {
            const stray = document.getElementById(strayId);
            if (stray && stray.parentNode === document.body) stray.remove();
          }
        }
        if (item.target.isConnected) {
          item.target.removeAttribute("data-mt-mermaid-rendering");
          const detail = error && error.message ? String(error.message).split("\n")[0] : "invalid syntax";
          setDiagramError(item.target, "mt-mermaid-error", "Diagram could not be rendered: " + detail);
        }
      }
    }
  }).catch(() => {
    pending.forEach(item => {
      if (item.target.isConnected) item.target.removeAttribute("data-mt-mermaid-rendering");
    });
  });
}

const VIZ_SCRIPT_URL = "/vendor/viz/dist/viz-global.js";
const DOT_SVG_CACHE = new Map();
const DOT_LANGUAGE_ENGINES = {
  dot: "dot",
  graphviz: "dot",
  neato: "neato",
  fdp: "fdp",
  sfdp: "sfdp",
  circo: "circo",
  twopi: "twopi",
};
let vizInstancePromise = null;

function dotThemeAttributes(theme) {
  if (theme === "dark") {
    return {
      graphAttributes: { bgcolor: "transparent", color: "#9ba4b4", fontcolor: "#e6e9ef", fontname: "sans-serif" },
      nodeAttributes: { color: "#9ba4b4", fontcolor: "#e6e9ef", fontname: "sans-serif" },
      edgeAttributes: { color: "#9ba4b4", fontcolor: "#e6e9ef", fontname: "sans-serif" },
    };
  }
  return {
    graphAttributes: { bgcolor: "transparent", color: "#475569", fontcolor: "#1b2230", fontname: "sans-serif" },
    nodeAttributes: { color: "#475569", fontcolor: "#1b2230", fontname: "sans-serif" },
    edgeAttributes: { color: "#5d6779", fontcolor: "#1b2230", fontname: "sans-serif" },
  };
}

function dotEngineForCodeElement(code) {
  if (!code || !code.classList) return null;
  for (const cls of code.classList) {
    const match = /^language-([a-z0-9_-]+)$/i.exec(cls);
    if (!match) continue;
    const engine = DOT_LANGUAGE_ENGINES[match[1].toLowerCase()];
    if (engine) return engine;
  }
  return null;
}

function loadVizInstance() {
  if (vizInstancePromise) return vizInstancePromise;
  vizInstancePromise = loadVendorScript(
    VIZ_SCRIPT_URL,
    () => (window.Viz && typeof window.Viz.instance === "function" ? window.Viz : null),
    "Graphviz",
  ).then(Viz => {
    if (!Viz) {
      vizInstancePromise = null;
      return null;
    }
    return Viz.instance();
  }).catch(error => {
    vizInstancePromise = null;
    throw error;
  });
  return vizInstancePromise;
}

function createDotFigure(source, engine, theme, svg) {
  const figure = document.createElement("div");
  figure.className = "mt-dot";
  figure.setAttribute("data-mt-dot-theme", theme);
  figure.setAttribute("data-mt-dot-engine", engine);
  figure.setAttribute("data-mt-dot-source", source);
  figure.innerHTML = svg;
  return figure;
}

function renderDotBlocks(root) {
  if (!root || typeof root.querySelectorAll !== "function") return Promise.resolve();
  const theme = currentDiagramTheme();
  const pending = [];

  // Re-render already-rendered diagrams if the active theme changed.
  root.querySelectorAll(".mt-dot[data-mt-dot-source]").forEach(el => {
    if (el.getAttribute("data-mt-dot-theme") === theme) return;
    const source = el.getAttribute("data-mt-dot-source") || "";
    const engine = el.getAttribute("data-mt-dot-engine") || "dot";
    if (!source.trim()) return;
    const cacheKey = theme + "\0" + engine + "\0" + source;
    if (DOT_SVG_CACHE.has(cacheKey)) {
      el.replaceWith(createDotFigure(source, engine, theme, DOT_SVG_CACHE.get(cacheKey)));
    } else {
      pending.push({ target: el, source, engine, cacheKey });
    }
  });

  // Render newly inserted ```dot / ```graphviz fenced code blocks.
  root.querySelectorAll('pre > code[class*="language-"]').forEach(code => {
    const engine = dotEngineForCodeElement(code);
    if (!engine) return;
    const pre = code.parentElement;
    if (!pre || pre.getAttribute("data-mt-dot-rendering") === theme) return;
    const source = (code.textContent || "").trim();
    if (!source) return;
    const cacheKey = theme + "\0" + engine + "\0" + source;
    if (DOT_SVG_CACHE.has(cacheKey)) {
      setDiagramError(pre, "mt-dot-error", "");
      pre.replaceWith(createDotFigure(source, engine, theme, DOT_SVG_CACHE.get(cacheKey)));
    } else {
      pre.setAttribute("data-mt-dot-rendering", theme);
      pending.push({ target: pre, source, engine, cacheKey });
    }
  });

  if (!pending.length) return Promise.resolve();

  return loadVizInstance().then(viz => {
    if (!viz) {
      pending.forEach(item => item.target.removeAttribute("data-mt-dot-rendering"));
      return;
    }
    const themeAttrs = dotThemeAttributes(theme);
    for (const item of pending) {
      if (!item.target.isConnected) continue;
      if (DOT_SVG_CACHE.has(item.cacheKey)) {
        setDiagramError(item.target, "mt-dot-error", "");
        item.target.replaceWith(createDotFigure(item.source, item.engine, theme, DOT_SVG_CACHE.get(item.cacheKey)));
        continue;
      }
      try {
        const rawSvg = viz.renderString(item.source, {
          format: "svg",
          engine: item.engine,
          ...themeAttrs,
        });
        const svg = typeof window !== "undefined" && window.DOMPurify
          ? window.DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true, svgFilters: true } })
          : rawSvg;
        if (!svg || !svg.includes("<svg")) throw new Error("Empty diagram output.");
        cacheDiagramSvg(DOT_SVG_CACHE, item.cacheKey, svg);
        if (!item.target.isConnected) continue;
        setDiagramError(item.target, "mt-dot-error", "");
        item.target.replaceWith(createDotFigure(item.source, item.engine, theme, svg));
      } catch (error) {
        if (item.target.isConnected) {
          item.target.removeAttribute("data-mt-dot-rendering");
          const detail = error && error.message ? String(error.message).split("\n")[0] : "invalid syntax";
          setDiagramError(item.target, "mt-dot-error", "Diagram could not be rendered: " + detail);
        }
      }
    }
  }).catch(() => {
    pending.forEach(item => {
      if (item.target.isConnected) item.target.removeAttribute("data-mt-dot-rendering");
    });
  });
}

function renderDiagramBlocks(root) {
  return Promise.all([renderMermaidBlocks(root), renderDotBlocks(root)]);
}

function renderPreview(task, el) {
  if (!hasMarkdownLibs()) return;
  const source = referenceSource(task, "body");
  el.innerHTML = renderMarkdown(task, source);
}

// Dashboard body preview only: make task-list checkboxes clickable, numbered in document order.
function enableTaskCheckboxes(el) {
  if (!el || typeof el.querySelectorAll !== "function") return 0;
  const boxes = Array.from(el.querySelectorAll('li input[type="checkbox"]'));
  boxes.forEach((box, index) => {
    box.removeAttribute("disabled");
    box.classList.add("mt-task-checkbox");
    box.setAttribute("data-mt-task-index", String(index));
  });
  return boxes.length;
}

// A text property (next action, processing instructions) as Markdown with card references linked.
function renderTextProperty(task, field) {
  const value = String(task && task[field] || "");
  if (!value || !hasMarkdownLibs()) return escapeHtml(value);
  return renderMarkdown(task, referenceSource(task, field, value));
}

function formatTimeEntryRange(start, end) {
  const startRaw = String(start || "");
  const endRaw = String(end || "");
  const startDate = startRaw ? parseCardDueDate(startRaw) : null;
  const endDate = endRaw ? parseCardDueDate(endRaw) : null;
  const validStart = startDate && !Number.isNaN(startDate.getTime());
  const validEnd = endDate && !Number.isNaN(endDate.getTime());
  if (validStart && validEnd && typeof CARD_DATE_FORMATTER !== "undefined" && CARD_DATE_FORMATTER && CARD_TIME_FORMATTER) {
    const sameDay = startDate.getFullYear() === endDate.getFullYear()
      && startDate.getMonth() === endDate.getMonth()
      && startDate.getDate() === endDate.getDate();
    if (sameDay) {
      return {
        date: CARD_DATE_FORMATTER.format(startDate),
        range: CARD_TIME_FORMATTER.format(startDate) + " – " + CARD_TIME_FORMATTER.format(endDate),
      };
    }
  }
  const startLabel = startRaw ? formatCardDate(startRaw) : "";
  const endLabel = endRaw ? formatCardDate(endRaw) : "";
  return {
    date: "",
    range: startLabel && endLabel ? startLabel + " – " + endLabel : (startLabel || endLabel),
  };
}

function renderCommentsHtml(task) {
  if (!hasMarkdownLibs()) return "";
  const comments = Array.isArray(task && task.comments) ? task.comments : [];
  if (!comments.length) return "";
  const spans = ((task.reference_spans || {}).comments || []);
  const entries = comments.map((comment, index) => {
    const value = comment && typeof comment.text === "string" ? comment.text : "";
    const at = comment && comment.at || "";
    const edited = comment && typeof comment.edited === "string" ? comment.edited : "";
    const by = comment && typeof comment.by === "string" ? comment.by : "";
    const editedHtml = edited
      ? '<span class="mt-comment-edited" title="Edited ' + escapeHtml(edited) + '">(edited)</span>'
      : "";
    const meta = (by ? '<span class="mt-comment-author">' + escapeHtml(by) + "</span>" : "") +
      '<time datetime="' + escapeHtml(at) + '" title="' + escapeHtml(at) + '">' +
      escapeHtml(at ? formatCardDate(at) : "") + "</time>" + editedHtml;
    return '<article class="mt-comment-entry"><div class="mt-comment-meta">' + meta +
      '</div><div class="mt-comment-body">' +
      renderMarkdown(task, referenceSource(task, "comments", value, spans[index])) + "</div></article>";
  }).join("");
  return '<div class="mt-comment-history">' + entries + "</div>";
}

function renderTimeEntriesHtml(task) {
  const entries = Array.isArray(task && task.time_entries) ? task.time_entries : [];
  if (!entries.length) return "";
  const rows = entries.map(entry => {
    const start = entry && entry.start || "";
    const end = entry && entry.end || "";
    const formatted = formatTimeEntryRange(start, end);
    const title = start && end ? start + " – " + end : (start || end);
    const when = (formatted.date ? '<span class="mt-time-entry-date">' + escapeHtml(formatted.date) + "</span>" : "") +
      '<span class="mt-time-entry-range" title="' + escapeHtml(title) + '">' + escapeHtml(formatted.range) + "</span>";
    return '<li class="mt-time-entry"><span class="mt-time-entry-when">' + when +
      '</span><span class="mt-time-entry-duration">' +
      escapeHtml(formatTrackedDuration(entry && entry.elapsed_seconds)) + "</span></li>";
  }).join("");
  return '<ol class="mt-time-entry-list">' + rows + "</ol>";
}

// Comment and time history panels for standalone preview (`mt show`).
function renderPropertyPanels(task, el) {
  if (!hasMarkdownLibs()) return;
  const sections = [];

  const comments = Array.isArray(task && task.comments) ? task.comments : [];
  if (comments.length) {
    sections.push('<details class="mt-history-panel" open><summary>Comments (' + comments.length +
      ")</summary>" + renderCommentsHtml(task) + "</details>");
  }

  const entries = Array.isArray(task && task.time_entries) ? task.time_entries : [];
  if (entries.length) {
    sections.push('<details class="mt-history-panel"><summary>Time entries (' + entries.length +
      ")</summary>" + renderTimeEntriesHtml(task) + "</details>");
  }
  el.innerHTML = sections.join("");
}
