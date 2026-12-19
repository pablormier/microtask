"""HTML, CSS, JS, and template assembly for the local web dashboard."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re
import secrets
import threading


# Third-party libraries are served from tools/web/vendor (see VENDOR.json there).
VENDOR_URL = "/vendor/"
PICO_CSS = VENDOR_URL + "pico/css/pico.min.css"
ALPINE_JS = VENDOR_URL + "alpinejs/dist/cdn.min.js"
MARKED_JS = VENDOR_URL + "marked/lib/marked.umd.js"
DOMPURIFY_JS = VENDOR_URL + "dompurify/dist/purify.min.js"
KATEX_CSS = VENDOR_URL + "katex/dist/katex.min.css"
KATEX_JS = VENDOR_URL + "katex/dist/katex.min.js"
KATEX_AUTO_RENDER_JS = VENDOR_URL + "katex/dist/contrib/auto-render.min.js"
MERMAID_JS = VENDOR_URL + "mermaid/dist/mermaid.min.js"
VIZ_JS = VENDOR_URL + "viz/dist/viz-global.js"

VENDOR_CONTENT_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".woff2": "font/woff2",
}

APP_ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = Path(__file__).resolve().parent / "web"


def vendor_file(url_path: str, web_dir: Path | None = None) -> tuple[Path, str] | None:
    """Return the file and Content-Type for a `/vendor/...` URL path, or None.

    Only existing regular files of a served type inside web/vendor qualify.
    """
    if not url_path.startswith(VENDOR_URL):
        return None
    root = ((web_dir or WEB_DIR) / "vendor").resolve()
    relative = url_path[len(VENDOR_URL):]
    if not relative or "\\" in relative or "\0" in relative:
        return None
    path = (root / relative).resolve()
    if root not in path.parents or not path.is_file():
        return None
    content_type = "text/plain; charset=utf-8" if path.name == "LICENSE" else VENDOR_CONTENT_TYPES.get(path.suffix)
    return (path, content_type) if content_type else None


def application_version(app_root: Path = APP_ROOT) -> str:
    """Return a fingerprint of the dashboard and core application files on disk."""
    digest = hashlib.sha256()
    paths: list[Path] = []
    for folder in (app_root / "scripts", app_root / "tools"):
        if folder.is_dir():
            paths.extend(sorted(folder.rglob("*.py")))
    web_dir = app_root / "tools" / "web"
    if web_dir.is_dir():
        paths.extend(sorted(path for path in web_dir.rglob("*") if path.is_file()))
    for path in sorted(set(paths)):
        try:
            stat = path.stat()
        except OSError:
            continue
        rel = str(path.relative_to(app_root))
        digest.update(f"{rel}:{stat.st_mtime_ns}:{stat.st_size}\n".encode("utf-8"))
    return digest.hexdigest()


def load_css(web_dir: Path = WEB_DIR) -> str:
    css_files = [
        "theme.css",
        "components.css",
        "layout.css",
        "board.css",
        "views.css",
        "detail.css",
        "composer.css",
        "popover.css",
        "quick_search.css",
    ]
    return "\n".join((web_dir / "styles" / f).read_text(encoding="utf-8") for f in css_files)


def load_js(web_dir: Path = WEB_DIR) -> str:
    js_files = [
        "markdown.js",
        "attachments.js",
        "card_helpers.js",
        "board_api.js",
        "board_views.js",
        "picker.js",
        "metadata_editor.js",
        "draft_store.js",
        "editor_surface.js",
        "mention_autocomplete.js",
        "capture_composer.js",
        "property_editor.js",
        "content_editor.js",
        "filters_query.js",
        "draft_coordinator.js",
        "card_detail.js",
        "quick_search.js",
        "board.js",
    ]
    return "\n".join((web_dir / "js" / f).read_text(encoding="utf-8") for f in js_files)


def fill_placeholders(page: str, values: dict[str, str]) -> str:
    pattern = re.compile("|".join(re.escape(key) for key in values))
    return pattern.sub(lambda match: values[match.group(0)], page)


def _render_picker_list(template: str, field: str, *, empty_text: str, selected_expr: str,
                        label_expr: str = "row.name", depth_style: str = "") -> str:
    return fill_placeholders(template, {
        "{field}": field,
        "{empty_text}": empty_text,
        "{selected_expr}": selected_expr,
        "{label_expr}": label_expr,
        "{depth_style}": depth_style,
    })


def _render_mention_menu(template: str, *, mention_id: str, controller: str,
                         ctx_expr: str, input_expr: str) -> str:
    return fill_placeholders(template, {
        "{mention_id}": mention_id,
        "{mention_controller}": controller,
        "{mention_ctx}": ctx_expr,
        "{mention_input}": input_expr,
    })


def load_template(web_dir: Path = WEB_DIR) -> str:
    templates_dir = web_dir / "templates"
    index_html = (web_dir / "index.html").read_text(encoding="utf-8")
    card = (templates_dir / "card.html").read_text(encoding="utf-8")
    toolbar = (templates_dir / "toolbar.html").read_text(encoding="utf-8")
    timer_menu = (templates_dir / "timer_menu.html").read_text(encoding="utf-8")
    picker_list = (templates_dir / "picker_list.html").read_text(encoding="utf-8")
    mention_menu = (templates_dir / "mention_menu.html").read_text(encoding="utf-8")
    view_focus = (
        (templates_dir / "views" / "focus.html").read_text(encoding="utf-8")
        .replace("{card}", card)
        .replace("{timer_menu}", timer_menu.replace("{timer_task}", "focusTask()").replace("{timer_blocked}", ""))
    )
    view_cards = (templates_dir / "views" / "cards.html").read_text(encoding="utf-8").replace("{card}", card)
    view_deadlines = (templates_dir / "views" / "deadlines.html").read_text(encoding="utf-8")
    view_drafts = (templates_dir / "views" / "drafts.html").read_text(encoding="utf-8")
    drawer = (
        (templates_dir / "drawer.html").read_text(encoding="utf-8")
        .replace("{timer_menu}", timer_menu.replace("{timer_task}", "selected").replace("{timer_blocked}", " || !!contentEditor.open"))
        .replace("{detail_mention_menu}", _render_mention_menu(
            mention_menu,
            mention_id="mt-detail-mention",
            controller="contentEditor",
            ctx_expr="contentContext()",
            input_expr="$refs.detailContentInput",
        ))
        .replace("{comment_mention_menu}", _render_mention_menu(
            mention_menu,
            mention_id="mt-comment-mention",
            controller="commentMention",
            ctx_expr="commentMentionContext()",
            input_expr="$refs.commentInput",
        ))
        .replace("{comment_edit_mention_menu}", _render_mention_menu(
            mention_menu,
            mention_id="mt-comment-edit-mention",
            controller="commentEditMention",
            ctx_expr="commentEditMentionContext()",
            input_expr="$refs.commentEditInput",
        ))
    )
    capture_composer = (
        (templates_dir / "capture_composer.html").read_text(encoding="utf-8")
        .replace("{composer_mention_menu}", _render_mention_menu(
            mention_menu,
            mention_id="mt-composer-mention",
            controller="captureComposer",
            ctx_expr="captureContext()",
            input_expr="$refs.composerBody",
        ))
    )
    quick_search = (templates_dir / "quick_search.html").read_text(encoding="utf-8")
    shortcuts_modal = (templates_dir / "shortcuts_modal.html").read_text(encoding="utf-8")
    card_metadata_editor = fill_placeholders(
        (templates_dir / "card_metadata_editor.html").read_text(encoding="utf-8"),
        {
            "{picker_list_project}": _render_picker_list(
                picker_list, "project",
                empty_text="No projects yet. Type to create one.",
                selected_expr="String(row.kind === 'option' && row.name === value.project)",
            ),
            "{picker_list_topic}": _render_picker_list(
                picker_list, "topic",
                empty_text="No topics yet. Type a path such as learning/rust.",
                selected_expr="String(row.kind === 'option' && row.name === value.topic)",
                label_expr="row.label",
                depth_style=':style="row.depth ? { paddingLeft: (8 + row.depth * 14) + \'px\' } : null" ',
            ),
            "{picker_list_tags}": _render_picker_list(
                picker_list, "tags",
                empty_text="Type to add a tag.",
                selected_expr="String(row.kind === 'option' && false)",
            ),
        },
    )

    return (
        index_html
        .replace("{toolbar}", toolbar)
        .replace("{view_focus}", view_focus)
        .replace("{view_cards}", view_cards)
        .replace("{view_deadlines}", view_deadlines)
        .replace("{view_drafts}", view_drafts)
        .replace("{drawer}", drawer)
        .replace("{capture_composer}", capture_composer)
        .replace("{quick_search}", quick_search)
        .replace("{shortcuts_modal}", shortcuts_modal)
        .replace("{card_metadata_editor}", card_metadata_editor)
    )


def safe_json(value: object) -> str:
    return (
        json.dumps(value, ensure_ascii=False)
        .replace("<", "\\u003c")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


_ASSET_CACHE_LOCK = threading.Lock()
_ASSET_CACHE: dict[Path, tuple[tuple[tuple[str, int, int], ...], str, str, str]] = {}


def _web_asset_signature(web_dir: Path) -> tuple[tuple[str, int, int], ...]:
    entries: list[tuple[str, int, int]] = []
    for folder in (web_dir / "styles", web_dir / "js", web_dir / "templates"):
        if folder.is_dir():
            for path in sorted(folder.rglob("*")):
                if path.is_file():
                    try:
                        st = path.stat()
                    except OSError:
                        continue
                    entries.append((str(path.relative_to(web_dir)), st.st_mtime_ns, st.st_size))
    index_path = web_dir / "index.html"
    if index_path.is_file():
        try:
            st = index_path.stat()
            entries.append(("index.html", st.st_mtime_ns, st.st_size))
        except OSError:
            pass
    return tuple(entries)


def _load_bundle(web_dir: Path) -> tuple[str, str, str]:
    resolved = web_dir.resolve()
    sig = _web_asset_signature(resolved)
    with _ASSET_CACHE_LOCK:
        cached = _ASSET_CACHE.get(resolved)
        if cached is not None and cached[0] == sig:
            return cached[1], cached[2], cached[3]
    template = load_template(resolved)
    css = load_css(resolved)
    js = load_js(resolved)
    with _ASSET_CACHE_LOCK:
        _ASSET_CACHE[resolved] = (sig, template, css, js)
    return template, css, js


def build_html_with_nonce(config: dict, *, web_dir: Path = WEB_DIR) -> tuple[str, str]:
    nonce = secrets.token_urlsafe(18)
    template, css, js = _load_bundle(web_dir)

    replacements = {
        "{pico_css}": PICO_CSS,
        "{katex_css}": KATEX_CSS,
        "{alpine_js}": ALPINE_JS,
        "{marked_js}": MARKED_JS,
        "{dompurify_js}": DOMPURIFY_JS,
        "{katex_js}": KATEX_JS,
        "{katex_auto_render_js}": KATEX_AUTO_RENDER_JS,
        "{dashboard_css}": css,
        "{nonce}": nonce,
        "{app_script}": js,
        "{config_json}": safe_json(config),
    }
    template_placeholders = set(re.findall(r"\{[a-z_]+\}", template))
    unknown = sorted(template_placeholders - set(replacements))
    if unknown:
        raise ValueError(f"unreplaced placeholders in dashboard HTML: {unknown}")
    return fill_placeholders(template, replacements), nonce


def build_html(config: dict, *, web_dir: Path = WEB_DIR) -> str:
    page, _nonce = build_html_with_nonce(config, web_dir=web_dir)
    return page
