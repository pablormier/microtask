"""mt skills install/uninstall: microtask's agent skills, set up for another project."""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SOURCE_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SOURCE_ROOT / "scripts"))
from vendor import yaml


IGNORED = shutil.ignore_patterns(".git", ".mt", ".DS_Store", "cards", "drafts")
TARGETS = (".agents/skills", ".claude/skills")


def installed_text(project: Path) -> str:
    return "\n".join(path.read_text(encoding="utf-8") for target in TARGETS
                     for path in sorted((project / target).rglob("*")) if path.is_file())


class SkillsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.home = Path(self.temporary.name).resolve()
        self.app = self.home / "app"
        shutil.copytree(SOURCE_ROOT, self.app, ignore=IGNORED)
        (self.app / "cards").mkdir()
        # Skills are discovered, not listed: an extra one must be installed too.
        extra = self.app / ".agents" / "skills" / "extra"
        extra.mkdir()
        (extra / "SKILL.md").write_text("---\nname: extra\ndescription: Extra skill.\n---\n\nRun `./mt list`.\n",
                                        encoding="utf-8")
        self.names = sorted(path.parent.name for path in (self.app / ".agents" / "skills").glob("*/SKILL.md"))
        self.project = self.home / "my app"
        mine = self.project / ".claude" / "skills" / "mine"
        mine.mkdir(parents=True)
        (mine / "SKILL.md").write_text("---\nname: mine\ndescription: The user's own skill.\n---\n", encoding="utf-8")
        self.env = {key: value for key, value in os.environ.items()
                    if key not in {"MT_WORKSPACE", "MT_PROJECT", "MT_TOPIC"}}
        self.env.update({"HOME": str(self.home), "XDG_CONFIG_HOME": str(self.home / "config"),
                         "PATH": f"{self.app}{os.pathsep}{os.environ['PATH']}",
                         "GIT_AUTHOR_NAME": "Tester", "GIT_AUTHOR_EMAIL": "tester@example.invalid",
                         "GIT_COMMITTER_NAME": "Tester", "GIT_COMMITTER_EMAIL": "tester@example.invalid"})

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def mt(self, *arguments: str, ok: bool = True) -> subprocess.CompletedProcess[str]:
        result = subprocess.run(["mt", *arguments], cwd=self.project, env=self.env,
                                text=True, capture_output=True, check=False)
        if ok:
            self.assertEqual(result.returncode, 0, f"mt {' '.join(arguments)}\n{result.stdout}{result.stderr}")
        return result

    def assert_installed(self, invocation: str) -> str:
        for target in TARGETS:
            installed = sorted(path.parent.name for path in (self.project / target).glob("*/SKILL.md")
                               if path.parent.name != "mine")
            self.assertEqual(installed, self.names, target)
            for name in self.names:
                skill = (self.project / target / name / "SKILL.md").read_text(encoding="utf-8")
                source = (self.app / ".agents" / "skills" / name / "SKILL.md").read_text(encoding="utf-8")
                metadata = yaml.safe_load(source.split("---\n", 2)[1]).get("metadata", {})
                if name != "extra":
                    self.assertRegex(metadata.get("version", ""), r"^\d+\.\d+\.\d+$", name)
                frontmatter = yaml.safe_load(skill.split("---\n", 2)[1])
                self.assertEqual(frontmatter["metadata"], {**metadata, "installed-by": "microtask"}, name)
                for link in re.findall(r"\]\(([^)]+\.md)\)", skill):
                    if "://" not in link:
                        self.assertTrue((self.project / target / name / link).is_file(),
                                        f"missing installed reference: {name}/{link}")
        text = installed_text(self.project)
        self.assertNotRegex(text, r"(?<![.\w/])\./mt\b")
        # Every mt command was rewritten: none is left that would reach the mt on PATH unscoped.
        # (mt repo add is advice for the user, run with their own mt.)
        leftover = text.replace(invocation, "INVOCATION").replace("`mt repo add", "`MT-REPO-ADD")
        self.assertNotRegex(leftover, r"(?<![\w/.-])mt (?=[A-Za-z-])")
        self.assertIn(f"`{invocation} COMMAND`", text)
        self.assertIn(f"{invocation} list ", text)
        return text

    def test_install_for_the_personal_workspace_scoped_to_a_project(self) -> None:
        result = self.mt("skills", "install", "--project", "my app")
        text = self.assert_installed("MT_PROJECT='my app' mt")
        self.assertIn("`Scope:`", text)
        self.assertIn("mine", [path.name for path in (self.project / ".claude" / "skills").iterdir()])

        shutil.rmtree(self.app / ".agents" / "skills" / "extra")
        self.names.remove("extra")
        self.mt("skills", "install", "--project", "my app")
        self.assert_installed("MT_PROJECT='my app' mt")
        self.assertFalse((self.project / ".agents" / "skills" / "extra").exists())

        self.mt("skills", "uninstall")
        self.assertFalse((self.project / ".agents").exists())
        self.assertEqual([path.name for path in (self.project / ".claude" / "skills").iterdir()], ["mine"])
        self.assertIn("Installed", result.stdout)

    def test_unscoped_install_for_the_personal_workspace_warns(self) -> None:
        result = self.mt("skills", "install")
        self.assert_installed("mt")
        self.assertIn("--project", result.stderr)

    def test_refresh_preserves_skill_version_and_other_metadata(self) -> None:
        self.mt("skills", "install", "--project", "my app")
        extra = self.app / ".agents" / "skills" / "extra" / "SKILL.md"
        extra.write_text(
            '---\nname: extra\ndescription: Extra skill.\n'
            'metadata: {version: "2.0", author: Research team}\n---\n\nRun `./mt list`.\n',
            encoding="utf-8",
        )
        self.mt("skills", "install", "--project", "my app")
        self.assert_installed("MT_PROJECT='my app' mt")

    def test_install_for_a_data_workspace_uses_its_alias_or_path(self) -> None:
        data = self.home / "tasks"
        self.mt("init", str(data), "--data")
        unnamed = self.mt("-R", str(data), "skills", "install")
        self.assert_installed(f"mt -R {data}")
        self.assertIn("this machine", unnamed.stderr)

        self.mt("repo", "add", "proj", str(data))
        self.mt("-R", "proj", "skills", "install")
        text = self.assert_installed("mt -R proj")
        self.assertNotIn(str(self.home), text)

    def test_existing_skill_with_the_same_name_stops_the_install(self) -> None:
        clash = self.project / ".agents" / "skills" / "microtask"
        clash.mkdir(parents=True)
        custom = "---\nname: microtask\ndescription: |\n  installed-by: microtask\nmetadata:\n  version: '2.0.0'\n---\n"
        skill = clash / "SKILL.md"
        skill.write_text(custom, encoding="utf-8")
        result = self.mt("skills", "install", ok=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(str(clash), result.stderr)
        self.assertEqual(skill.read_text(encoding="utf-8"), custom)
        self.assertEqual(sorted(path.name for path in (self.project / ".agents" / "skills").iterdir()), ["microtask"])
        self.assertFalse((self.project / ".claude" / "skills" / "extra").exists())

    def test_install_and_uninstall_workspace_skills_from_another_directory(self) -> None:
        data = self.home / "work vault"
        self.mt("init", str(data), "--data")
        self.mt("-R", str(data), "skills", "uninstall", "--workspace")
        self.assertFalse((data / ".agents").exists())
        (data / "AGENTS.md").unlink()
        (data / "CLAUDE.md").write_text("my own\n")
        result = self.mt("-R", str(data), "skills", "install", "--workspace")
        self.assertIn("Added AGENTS.md,", result.stdout)
        self.assertIn("microtask workspace", (data / "AGENTS.md").read_text())
        self.assertEqual((data / "CLAUDE.md").read_text(), "my own\n")
        self.mt("-R", str(data), "skills", "install", "--dir", str(data))
        for target in TARGETS:
            skill = data / target / "microtask/SKILL.md"
            self.assertIn("Run microtask commands as `mt COMMAND`", skill.read_text())
            self.assertNotIn(str(data), skill.read_text())
            self.assertTrue((skill.parent / ".gitignore").is_file())
            self.assertFalse((self.project / target / "microtask").exists())

        tracked = data / ".claude/skills/microtask/SKILL.md"
        subprocess.run(["git", "add", "-f", str(tracked)], cwd=data, env=self.env, check=True)
        before = tracked.read_bytes()
        result = self.mt("-R", str(data), "skills", "install", "--workspace", "--project", "changed", ok=False)
        self.assertIn("Git-tracked files", result.stderr)
        self.assertEqual(tracked.read_bytes(), before)


    def test_a_skill_the_marker_cannot_go_into_stops_the_install(self) -> None:
        extra = self.app / ".agents" / "skills" / "extra" / "SKILL.md"
        for text in ("No frontmatter here.\n", "---\nname: extra\nmetadata: invalid\n---\n"):
            with self.subTest(text=text):
                extra.write_text(text, encoding="utf-8")
                result = self.mt("skills", "install", ok=False)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(str(extra), result.stderr)
                self.assertFalse((self.project / ".agents").exists())

if __name__ == "__main__":
    unittest.main()
