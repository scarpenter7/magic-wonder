#!/usr/bin/env python3
"""Claude Code PreToolUse hook (matcher: Bash).

Blocks sleep-based polling (any `sleep N` with N >= 5, looped or not) and tells
Claude how to wait on the actual event instead. Exit code 2 blocks the call and
feeds stderr back to the model, so it rewrites the command rather than giving up.
"""
import json
import re
import sys

MSG = """Blocked: sleep-based polling. Wait on the event itself instead:
- A command you are about to start: run it with run_in_background and end your turn;
  you'll be notified when it exits. Or run it in the foreground with a timeout up to 600000 ms.
- A process that is already running: `tail --pid=<PID> -f /dev/null` returns the moment it exits.
- Files that must appear: `until [ -f A ] && [ -f B ]; do inotifywait -qq -t 60 -e close_write,moved_to <dir>; done`
  (install inotify-tools if missing; have the writer write to .tmp then mv, so a present file is a finished file).
- Background subagents: end your turn; their results arrive as notifications."""

try:
    cmd = json.load(sys.stdin).get("tool_input", {}).get("command", "")
except Exception:
    sys.exit(0)  # never break the session on a malformed payload

# Short sleeps (e.g. `until curl ...; do sleep 1; done` waiting on a port) stay allowed.
if re.search(r"\bsleep\s+([5-9]|[1-9]\d+)(\.\d+)?\b", cmd):
    print(MSG, file=sys.stderr)
    sys.exit(2)

sys.exit(0)
