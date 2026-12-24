#!/usr/bin/env bash
# AI repo: thin wrapper. The real launcher lives in KHOEM_AI (single source of truth).
# Usage: ./ai.sh [run|stop|restart]
# Whole stack (IQ-AI + KHOEM_AI + AI + KSV gateway): run `ai` (~/KSV/ai.sh).
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
LAUNCHER="${KHOEM_LAUNCHER:-$HOME/KHOEM_AI/KHOEM_AI/ai.sh}"
if [ ! -f "$LAUNCHER" ]; then
  echo "Launcher not found: $LAUNCHER (set KHOEM_LAUNCHER to override)" >&2
  exit 1
fi
export AI_DIR="${AI_DIR:-$HERE}"
# CAI page + KI API (:5001): reuse CAI's own starter; it skips what already runs.
# KHOEM_LANG_DIR is blanked so :8790 stays managed by the KHOEM_AI launcher below.
CAI_SH="${CAI_SH:-$HOME/CAI/ai.sh}"
if [ -f "$CAI_SH" ]; then
  case "${1:-run}" in
    run) KHOEM_LANG_DIR=/nonexistent bash "$CAI_SH" start ;;
    stop) bash "$CAI_SH" stop ;;
    restart) bash "$CAI_SH" stop; KHOEM_LANG_DIR=/nonexistent bash "$CAI_SH" start ;;
  esac
else
  echo "  - CAI not found at $CAI_SH (KI/CAI skipped)"
fi
exec bash "$LAUNCHER" "$@"
