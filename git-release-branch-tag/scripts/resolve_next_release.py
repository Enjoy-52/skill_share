#!/usr/bin/env python3
"""Collect the latest project version and propose the next incremental release name.

Prints KEY=VALUE lines for the agent:
  default_branch, latest_name, latest_version, next_name, next_version, source
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

VERSION_RE = re.compile(
    r"(?P<prefix>(?:releases/)?)(?P<v>v)?(?P<major>\d+)\.(?P<minor>\d+)(?:\.(?P<patch>\d+))?",
    re.IGNORECASE,
)
COMMIT_VERSION_RE = re.compile(
    r"(?:releases/)?v?\d+\.\d+(?:\.\d+)?",
    re.IGNORECASE,
)


@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int
    patch: int
    width: int
    prefix: str
    has_v: bool
    raw: str

    @property
    def dotted(self) -> str:
        if self.width <= 2:
            return f"{self.major}.{self.minor}"
        return f"{self.major}.{self.minor}.{self.patch}"

    def bump_patch(self) -> "Version":
        width = 3 if self.width < 3 else self.width
        return Version(
            major=self.major,
            minor=self.minor,
            patch=self.patch + 1,
            width=width,
            prefix=self.prefix,
            has_v=True if self.has_v or self.prefix else self.has_v,
            raw="",
        )

    def release_name(self) -> str:
        body = self.dotted if self.width >= 3 else f"{self.major}.{self.minor}.{self.patch}"
        v = "v" if self.has_v or self.prefix else ""
        return f"{self.prefix}{v}{body}"


def run_git(repo: Path, *args: str, check: bool = True) -> str:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if check and proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or f"git {' '.join(args)} failed")
    return (proc.stdout or "").strip()


def detect_default_branch(repo: Path) -> str:
    remote_head = run_git(
        repo, "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD", check=False
    )
    if remote_head.startswith("origin/"):
        return remote_head.split("/", 1)[1]
    if remote_head:
        return remote_head

    for candidate in ("main", "master", "dev"):
        if run_git(repo, "show-ref", "--verify", "--quiet", f"refs/heads/{candidate}", check=False) == "":
            exists = subprocess.run(
                ["git", "show-ref", "--verify", "--quiet", f"refs/heads/{candidate}"],
                cwd=str(repo),
            )
            if exists.returncode == 0:
                return candidate
        remote_exists = subprocess.run(
            ["git", "show-ref", "--verify", "--quiet", f"refs/remotes/origin/{candidate}"],
            cwd=str(repo),
        )
        if remote_exists.returncode == 0:
            return candidate

    current = run_git(repo, "branch", "--show-current", check=False)
    return current or "main"


def parse_version(text: str) -> Version | None:
    raw = text.strip()
    if not raw:
        return None
    raw = raw.replace("refs/tags/", "").replace("refs/heads/", "").replace("origin/", "")
    match = VERSION_RE.search(raw)
    if not match:
        return None
    # Avoid matching unrelated numbers inside longer tokens unless the whole ref looks version-like.
    token = match.group(0)
    if raw not in {token, match.group("prefix") + token} and not raw.endswith(token) and "release" not in raw.lower() and not raw.startswith("v"):
        # Keep tags/branches that are exactly version-like; skip noisy commit fragments later.
        if "/" in raw and not raw.startswith("releases/"):
            return None
    patch = match.group("patch")
    prefix = match.group("prefix") or ""
    if raw.startswith("releases/") or "/releases/" in raw:
        prefix = "releases/"
    return Version(
        major=int(match.group("major")),
        minor=int(match.group("minor")),
        patch=int(patch or 0),
        width=3 if patch is not None else 2,
        prefix=prefix,
        has_v=bool(match.group("v")) or prefix == "releases/",
        raw=raw,
    )


def collect_candidates(repo: Path) -> list[tuple[Version, str]]:
    found: list[tuple[Version, str]] = []

    for tag in run_git(repo, "tag", "-l", check=False).splitlines():
        parsed = parse_version(tag)
        if parsed:
            found.append((parsed, "tag"))

    remote_tags = run_git(repo, "ls-remote", "--tags", "--refs", "origin", check=False)
    for line in remote_tags.splitlines():
        parts = line.split()
        if len(parts) == 2:
            parsed = parse_version(parts[1])
            if parsed:
                found.append((parsed, "remote-tag"))

    branches = run_git(repo, "branch", "-a", check=False)
    for line in branches.splitlines():
        name = line.strip().lstrip("* ").strip()
        parsed = parse_version(name)
        if parsed and (name.startswith("releases/") or name.startswith("origin/releases/") or re.fullmatch(r"(?:origin/)?v?\d+\.\d+(?:\.\d+)?", name)):
            found.append((parsed, "branch"))

    subjects = run_git(repo, "log", "-30", "--pretty=%s", check=False)
    for subject in subjects.splitlines():
        for token in COMMIT_VERSION_RE.findall(subject):
            parsed = parse_version(token)
            if parsed:
                found.append((parsed, "commit"))

    return found


def pick_latest(candidates: list[tuple[Version, str]]) -> tuple[Version, str] | None:
    if not candidates:
        return None
    # Prefer higher semver; if equal, prefer tag over branch over commit, and releases/ prefix.
    source_rank = {"remote-tag": 4, "tag": 3, "branch": 2, "commit": 1}

    def key(item: tuple[Version, str]) -> tuple:
        ver, source = item
        return (
            ver.major,
            ver.minor,
            ver.patch,
            1 if ver.prefix == "releases/" else 0,
            source_rank.get(source, 0),
        )

    return max(candidates, key=key)


def name_taken(repo: Path, name: str) -> bool:
    local_tag = subprocess.run(
        ["git", "show-ref", "--verify", "--quiet", f"refs/tags/{name}"], cwd=str(repo)
    )
    local_branch = subprocess.run(
        ["git", "show-ref", "--verify", "--quiet", f"refs/heads/{name}"], cwd=str(repo)
    )
    if local_tag.returncode == 0 or local_branch.returncode == 0:
        return True
    remote_heads = run_git(repo, "ls-remote", "--heads", "origin", name, check=False)
    remote_tags = run_git(repo, "ls-remote", "--tags", "origin", name, check=False)
    return bool(remote_heads or remote_tags)


def next_available(repo: Path, latest: Version) -> Version:
    nxt = latest.bump_patch()
    # Keep bumping if the computed name already exists.
    for _ in range(50):
        if not name_taken(repo, nxt.release_name()):
            return nxt
        nxt = nxt.bump_patch()
    raise RuntimeError(f"unable to find a free next version after {latest.release_name()}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Resolve next incremental release name")
    parser.add_argument("--repo", default="", help="Git repo root; default is current toplevel")
    parser.add_argument("--fetch", action="store_true", help="Fetch origin tags/heads before scanning")
    parser.add_argument("--json", action="store_true", help="Print JSON instead of KEY=VALUE")
    args = parser.parse_args()

    if args.repo:
        repo = Path(args.repo).resolve()
    else:
        root = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if root.returncode != 0:
            print("error: not inside a git repository", file=sys.stderr)
            return 1
        repo = Path(root.stdout.strip())

    if args.fetch:
        subprocess.run(["git", "fetch", "--tags", "origin"], cwd=str(repo), capture_output=True)

    default_branch = detect_default_branch(repo)
    latest_pair = pick_latest(collect_candidates(repo))
    if latest_pair is None:
        payload = {
            "default_branch": default_branch,
            "latest_name": "",
            "latest_version": "",
            "next_name": "releases/v0.1.0",
            "next_version": "0.1.0",
            "source": "none",
        }
    else:
        latest, source = latest_pair
        nxt = next_available(repo, latest)
        payload = {
            "default_branch": default_branch,
            "latest_name": latest.raw or latest.release_name(),
            "latest_version": latest.dotted if latest.width >= 3 else f"{latest.dotted}.0",
            "next_name": nxt.release_name(),
            "next_version": f"{nxt.major}.{nxt.minor}.{nxt.patch}",
            "source": source,
        }

    if args.json:
        print(json.dumps(payload, ensure_ascii=False))
    else:
        for key, value in payload.items():
            print(f"{key}={value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
