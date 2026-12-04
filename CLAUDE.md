# CLAUDE.md

## Waiting on background work

Never poll with `sleep` loops. Wait on the event itself instead:

- A command you start: run it with `run_in_background` and end your turn; you'll be notified when it exits. Or run it in the foreground with a timeout up to 600000 ms.
- A process already running: `tail --pid=<PID> -f /dev/null`.
- Files that must appear: `inotifywait -e close_write,moved_to <dir>`. Writers should write to a `.tmp` name and `mv` it into place, so a file that exists is a finished file.
- Background subagents: end your turn; their results arrive as notifications.

A PreToolUse hook (`.claude/hooks/no_sleep_poll.py`) blocks any `sleep` of 5 seconds or more.
