---
inclusion: always
---

# Shell commands

Run each shell command as one simple command so it never needs a manual approval:

- Do not chain commands with `&&`, `||`, `;` or `|`, and do not redirect output with `>`, `>nul` or `2>&1`. Make separate calls instead.
- Do not use `cd` or `cd /d` to change directory. Set the tool's working-directory (`cwd`) parameter instead.
- Do not use `ping -n N 127.0.0.1` or `timeout` to wait. Start long-running commands as background processes and read their output when needed.
- Do not pipe output into `findstr`. Use the built-in file search and grep tools, or run `findstr` directly on files, for example `findstr /n "pattern" file.ts`.
