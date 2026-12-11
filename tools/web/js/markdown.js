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
