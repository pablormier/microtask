from pathlib import Path
import os
import shutil
import subprocess
import unittest


HELPERS = Path(__file__).resolve().parents[1] / "tools/web/js/card_helpers.js"


class CardHelperTests(unittest.TestCase):
    def run_helpers(self, scenario: str) -> None:
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js is unavailable")
        result = subprocess.run(
            [node], input='const assert = require("assert/strict");\n' + HELPERS.read_text() + scenario,
            text=True, capture_output=True, env={**os.environ, "TZ": "Europe/London"},
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_date_boundaries_and_progress_without_browser_state(self) -> None:
        self.run_helpers(r"""
const now = new Date('2026-03-28T12:00:00');
assert.equal(parseCardDueDate('2026-03-28').getHours(), 23);
assert.equal(cardDueDayDifference(parseCardDueDate('2026-03-30'), now), 2);
assert.equal(formatCardDate('invalid'), 'invalid');
assert.equal(formatCardDate(null), '—');
assert.equal(formatTimeUntil(new Date(now.getTime() + 90 * 60000), now.getTime()), '01h 30m left');
assert.equal(formatTimeUntil(new Date(now.getTime() - 60000), now.getTime()), 'overdue by 00h 01m');
assert.equal(elapsedPercentage(100, 200, 150), 50);
assert.equal(elapsedPercentage(100, 200, 250), 100);
assert.equal(elapsedPercentage(100, 100, 99), 0);
assert.equal(elapsedPercentage('invalid', 200, 150), 0);
assert.equal(formatTrackedDuration(-1), '00h 00m 00s');
assert.equal(formatTrackedDuration(3723.9), '01h 02m 03s');
assert.equal(formatCompactDuration(3723.9), '1h 02m');
assert.equal(formatCompactDuration(125), '2m');
assert.equal(formatCompactDuration(-5), '0s');
assert.equal(formatCardShortDate('2026-11-23', new Date(2026, 0, 5).getTime()), new Date(2026, 10, 23).toLocaleString(undefined, { day: 'numeric', month: 'short' }));
assert.equal(formatCardShortDate('2027-01-02', new Date(2026, 0, 5).getTime()), formatCardDate('2027-01-02'));
""")

    def test_metadata_defaults_and_tags_are_independent_copies(self) -> None:
        self.run_helpers(r"""
const config = {task_defaults:{status:'active',priority:'high',type:'idea'}};
const source = {tags:['one, two','say "hello"','line\nbreak'],due:'2026-12-01T09:30:00',due_kind:'target'};
const first = normalizeMetadataValue(source,config);
const second = normalizeMetadataValue(source,config);
assert.equal(first.status,'active'); assert.equal(first.priority,'high'); assert.equal(first.type,'idea');
assert.deepEqual(parseMetadataTags(formatMetadataTags(first.tags)), source.tags);
first.tags.push('changed');
assert.deepEqual(second.tags,source.tags);
assert.deepEqual(parseMetadataTags('a, a, "b, c"'),['a','b, c']);
assert.equal(normalizeMetadataValue(null,{}).status,'inbox');
assert.equal(normalizeMetadataValue(null,{task_statuses:['waiting']}).status,'waiting');
assert.equal(second.due,source.due); assert.equal(second.due_kind,'target');
""")

    def test_visible_topic_tree_nodes_respects_expanded_state(self) -> None:
        self.run_helpers(r"""
const tree = [
  { path: 'Learning', name: 'Learning', depth: 0, count: 3, own: 0 },
  { path: 'Learning/Rust', name: 'Rust', depth: 1, count: 2, own: 1 },
  { path: 'Learning/Rust/Async', name: 'Async', depth: 2, count: 1, own: 1 },
  { path: 'Learning/Go', name: 'Go', depth: 1, count: 1, own: 1 },
  { path: 'Work', name: 'Work', depth: 0, count: 4 },
];
assert.deepEqual(
  visibleTopicTreeNodes(tree, {}).map(n => [n.path, n.hasChildren, n.expanded, n.count, n.own]),
  [['Learning', true, false, 3, 0], ['Work', false, false, 4, 4]]
);
assert.deepEqual(
  visibleTopicTreeNodes(tree, { learning: true }).map(n => [n.path, n.hasChildren, n.expanded, n.own]),
  [
    ['Learning', true, true, 0],
    ['Learning/Rust', true, false, 1],
    ['Learning/Go', false, false, 1],
    ['Work', false, false, 4],
  ]
);
assert.deepEqual(
  visibleTopicTreeNodes(tree, { learning: true, 'learning/rust': true }).map(n => n.path),
  ['Learning', 'Learning/Rust', 'Learning/Rust/Async', 'Learning/Go', 'Work']
);
""")


class TemplateMethodTests(unittest.TestCase):
    def test_every_method_a_template_calls_is_defined_in_the_dashboard_js(self) -> None:
        import re
        web = Path(__file__).resolve().parents[1] / "tools" / "web"
        markup = "\n".join(path.read_text(encoding="utf-8")
                           for path in [web / "index.html", *sorted((web / "templates").rglob("*.html"))])
        expressions = re.findall(r'(?:@[\w.:-]+|x-[\w:.-]+|:[\w-]+)="([^"]*)"', markup)
        called = {name for expression in expressions for name in re.findall(r"\b([A-Za-z_]\w*)\(", expression)}
        script = "\n".join(path.read_text(encoding="utf-8") for path in sorted((web / "js").glob("*.js")))
        defined = set(re.findall(r"\b([A-Za-z_]\w*)\s*(?:\(|:\s*(?:async\s*)?function|=\s*(?:async\s*)?\()", script))
        browser = {"ResizeObserver", "blur", "click", "disconnect", "observe", "requestSubmit", "translateY",
                   "String", "Number", "Boolean", "Array", "Object", "Math", "Date", "JSON", "Set", "Map"}
        self.assertEqual(sorted(called - defined - browser), [])


class WebBackendHardeningTests(unittest.TestCase):
    def test_hosted_identify_enforces_members_file_and_reloads_user_map(self) -> None:
        from email.message import Message
        import tempfile
        from tools import web_hosted

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            members = root / "members.txt"
            user_map = root / "user-map.txt"
            members.write_text("alice@example.org\n", encoding="utf-8")
            user_map.write_text("alice@example.org alice1\n", encoding="utf-8")
            config = web_hosted.HostedConfig(
                "s" * 24,
                user_map=web_hosted.read_user_map(str(user_map)),
                members_file=str(members),
                user_map_file=str(user_map),
                require_secret=False,
            )
            headers = Message()
            headers["X-Auth-Request-Email"] = "alice@example.org"
            self.assertEqual(config.identify(headers).user, "alice1")

            # Removing member revokes proxy/Tailscale identify() access.
            members.write_text("bob@example.org\n", encoding="utf-8")
            with self.assertRaises(web_hosted.HostedAuthError) as ctx:
                config.identify(headers)
            self.assertEqual(ctx.exception.status, 403)

            # Re-adding member and updating user_map reloads without restart.
            members.write_text("alice@example.org\n", encoding="utf-8")
            user_map.write_text("alice@example.org alice2\n", encoding="utf-8")
            self.assertEqual(config.identify(headers).user, "alice2")

    def test_sign_out_url_rejects_backslash_open_redirect(self) -> None:
        from tools import web_hosted
        with self.assertRaises(ValueError):
            web_hosted.read_sign_out_url("/\\evil.example")
        self.assertEqual(web_hosted.read_sign_out_url("/oauth2/sign_out"), "/oauth2/sign_out")

    def test_identify_bearer_does_not_leak_file_paths(self) -> None:
        from email.message import Message
        from tools import web_hosted

        secret_path = "/nonexistent/secret-dir/members.txt"
        config = web_hosted.HostedConfig(
            "s" * 24,
            tokens_file="/nonexistent/secret-dir/tokens.json",
            members_file=secret_path,
            require_secret=False,
        )
        headers = Message()
        headers["Authorization"] = "Bearer mt_dummy"
        with self.assertRaises(web_hosted.HostedAuthError) as ctx:
            config.identify_bearer(headers)
        self.assertEqual(ctx.exception.status, 403)
        self.assertNotIn(secret_path, ctx.exception.message)

    def test_host_header_parsing_and_etag_matching_and_ipv6_url(self) -> None:
        from tools import taskweb

        self.assertEqual(taskweb.split_host_header("[::1]junk"), ("", -1))
        self.assertEqual(taskweb.split_host_header("[::1"), ("", -1))
        self.assertEqual(taskweb.split_host_header("example.com:bad"), ("example.com", -1))
        self.assertEqual(taskweb.split_host_header("[::1]:8080"), ("[::1]", 8080))
        self.assertEqual(taskweb.dashboard_url("::1", 8080), "http://[::1]:8080/")

        etag = '"abc123"'
        self.assertTrue(taskweb.etag_matches('*', etag))
        self.assertTrue(taskweb.etag_matches('W/"abc123"', etag))
        self.assertTrue(taskweb.etag_matches('"other", W/"abc123"', etag))
        self.assertFalse(taskweb.etag_matches('"other"', etag))

    def test_background_sync_recovers_after_exception(self) -> None:
        from unittest.mock import patch
        from tools import web_actions
        from scripts.workspace import Workspace

        sync = web_actions.BackgroundSync()
        ws = Workspace.at(Path(__file__).resolve().parents[1] / "templates")
        calls = []

        def fake_sync_once(_ws):
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("boom")
            return ""

        with patch.object(web_actions.store, "policy", return_value={"rules": {"auto_sync": True}}), \
             patch.object(web_actions, "sync_once", side_effect=fake_sync_once):
            sync.request(ws)
            sync.wait(timeout=5)
            self.assertFalse(sync.status()["syncing"])
            self.assertIn("boom", sync.current_warning())
            sync.request(ws)
            sync.wait(timeout=5)
            self.assertEqual(len(calls), 2)
            self.assertEqual(sync.current_warning(), "")

    def test_v1_rejects_string_booleans(self) -> None:
        from http import HTTPStatus
        from tools import web_v1
        from scripts.workspace import Workspace

        ws = Workspace.at(Path(__file__).resolve().parents[1] / "templates")
        status, payload = web_v1.handle_v1_post(ws, "/api/v1/move", {
            "query": "@abc", "destination": "doing", "takeover": "false",
        })
        self.assertEqual(status, HTTPStatus.BAD_REQUEST)
        self.assertIn("takeover", str(payload["error"]))
        self.assertFalse(web_v1.v1_requires_snapshot("/api/v1/move", {"takeover": "false"}))


