#!/usr/bin/env bash
# Create release branch(es) + same-named annotated tag(s), push, checkout default branch.
# Usage:
#   create-release-refs.sh <分支名称> [分支名称...]
#   create-release-refs.sh --auto
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

detect_default_branch() {
  local remote_head candidate
  remote_head="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null || true)"
  if [[ "${remote_head}" == origin/* ]]; then
    echo "${remote_head#origin/}"
    return 0
  fi
  if [[ -n "${remote_head}" ]]; then
    echo "${remote_head}"
    return 0
  fi
  for candidate in main master dev; do
    if git show-ref --verify --quiet "refs/heads/${candidate}" \
      || git show-ref --verify --quiet "refs/remotes/origin/${candidate}"; then
      echo "${candidate}"
      return 0
    fi
  done
  git branch --show-current
}

resolve_auto_name() {
  local py=""
  if command -v python3 >/dev/null 2>&1; then
    py=python3
  elif command -v python >/dev/null 2>&1; then
    py=python
  elif command -v py >/dev/null 2>&1; then
    py=py
  else
    echo "error: python is required for --auto version increment" >&2
    exit 1
  fi
  "${py}" "${SCRIPT_DIR}/resolve_next_release.py" --fetch | awk -F= '/^next_name=/{print $2}'
}

if [[ $# -lt 1 ]]; then
  cat <<'EOF' >&2
未传入 [分支名称] 时请使用 --auto，由脚本采集最新版本并递增。
示例：
  bash ~/.cursor/skills/git-release-branch-tag/scripts/create-release-refs.sh --auto
  bash ~/.cursor/skills/git-release-branch-tag/scripts/create-release-refs.sh releases/v0.3.3
EOF
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -z "${ROOT}" ]]; then
  echo "error: not inside a git repository" >&2
  exit 1
fi
cd "${ROOT}"

NAMES=()
if [[ "${1}" == "--auto" ]]; then
  AUTO_NAME="$(resolve_auto_name)"
  if [[ -z "${AUTO_NAME}" ]]; then
    echo "error: failed to resolve next release name" >&2
    exit 1
  fi
  NAMES+=("${AUTO_NAME}")
  echo "auto_name=${AUTO_NAME}"
else
  NAMES=("$@")
fi

TIP="$(git rev-parse HEAD)"
DEFAULT_BRANCH="$(detect_default_branch)"
echo "tip=${TIP}"
echo "default_branch=${DEFAULT_BRANCH}"
echo "names=${NAMES[*]}"

for NAME in "${NAMES[@]}"; do
  if [[ -z "${NAME}" ]]; then
    continue
  fi
  if git show-ref --verify --quiet "refs/tags/${NAME}"; then
    echo "error: tag already exists: ${NAME}" >&2
    exit 1
  fi
  if git show-ref --verify --quiet "refs/heads/${NAME}"; then
    echo "error: local branch already exists: ${NAME}" >&2
    exit 1
  fi
  if git ls-remote --exit-code --heads origin "${NAME}" >/dev/null 2>&1; then
    echo "error: remote branch already exists: ${NAME}" >&2
    exit 1
  fi
  if git ls-remote --exit-code --tags origin "${NAME}" >/dev/null 2>&1; then
    echo "error: remote tag already exists: ${NAME}" >&2
    exit 1
  fi

  git branch "${NAME}" "${TIP}"
  git tag -a "${NAME}" -m "${NAME}" "${TIP}"
  git push -u origin "refs/heads/${NAME}:refs/heads/${NAME}"
  git push origin "refs/tags/${NAME}"
  echo "ok branch+tag: ${NAME}"
done

git checkout "${DEFAULT_BRANCH}"
git status -sb
echo "done: back on $(git branch --show-current)"
