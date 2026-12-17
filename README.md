![Thrift](assets/banner.svg)

**Stop running out of your Claude Code limit.** Thrift is a Claude Code plugin that cuts waste out of your chats and shows, above the message box, how much of your limit is used, what each chat costs and when a chat has grown too big. You do not need to know what a token is to read it. English and Turkish.

**Install in one line**, inside Claude Code:

```
/plugin install thrift --marketplace Reanexx/thrift
```

In a small pilot benchmark it cost 6 to 25% less than the Ponytail plugin on five of six tasks, and more on one ([details](#benchmark)). No tracking, MIT licence. If it helps you, a ⭐ helps others find it.

Thrift is an unofficial community plugin. It is not made or endorsed by Anthropic.

![The Thrift panel](assets/panel-real.png)

*A real screenshot of the panel (Max level, with Ponytail on). The one-row version, after Minimize:*

![The minimized Thrift panel](assets/panel-compact.png)

[Install](#install) · [Levels](#levels) · [Update](#update) · [Your data](#your-data) · [Benchmark](#benchmark) · [Known limits](#known-limits)

## What it does

**It saves**

- **Shortens long command and tool output** before Claude reads it. The start, the end and lines that look like an error or warning stay (an identical line at most three times). The full output is saved, and Claude is told where.
- **Cleans command output**: colour codes, the earlier states of progress bars, spaces at line ends and long runs of empty lines go. Output that is exactly the same as one Claude already has in the chat is replaced by a one-line note.
- **Finds errors in huge output.** Claude Code shows Claude only the first lines of very long output, which can hide an error further down. Thrift shows the errors too.
- **Gives Claude short working rules** (Balanced and Max): search once, do independent steps together, reuse what the project has before writing new code, fix bugs at their cause, leave a small test for risky logic, reply briefly. They take under 500 tokens and are sent once per chat, then again only if you change the level or the chat is compacted.

The rules also tell Claude never to save by cutting input checks, error handling, security, accessibility, tests, or anything you asked for.

**It shows**

- **Your plan limit**: how much of your 5-hour and weekly limit is used, as Claude Code reports it. Claude Code updates it with each reply, so use outside Claude Code, such as on claude.ai, shows up after your next reply.
- **This chat**: tokens used, and an estimate of the cost at API prices. That is not your Pro or Max bill.
- **Saved**: an estimate of what shortening saved.
- **Chat size**: Claude reads the whole chat again at every step, so a big chat makes every message cost more. Thrift tells you when to start a new one.

Press **?** beside a number for an explanation. **Details** shows what takes the most room in the chat.

**It helps**

- Warns you when a long break made your next message more expensive.
- Writes handoff notes, when you ask, and offers them when you open a new chat in the same project.
- Names MCP servers that were loaded in five or more chats and never used. It never turns anything off itself.

## Install

Thrift needs a Claude Code version that supports plugin panels. It was built and tested on 2.1.347, on Windows. macOS and Linux have not been tried.

**In a terminal**, inside Claude Code:

```
/plugin install thrift --marketplace Reanexx/thrift
```

Press `y` to add the marketplace, then pick where to install it.

**In the desktop app:** press **+** next to the message box, then **Plugins**, **Add marketplace**, type `Reanexx/thrift`, then **Add plugin**.

**Desktop app on Windows, with PowerShell.** The app does not add a `claude` command, so the first line finds its program:

```powershell
$claude = (Get-ChildItem "$env:APPDATA\Claude\claude-code" -Recurse -Filter claude.exe | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
& $claude plugin marketplace add Reanexx/thrift
& $claude plugin install thrift@thrift
```

If it says `SSH not configured, cloning via HTTPS`, that is normal.

Then open a new chat. The panel is above the message box.

## Levels

| Level | What happens | Trade-off |
|---|---|---|
| Off | Nothing is changed, you only see the numbers | No saving |
| Light | Only very long output is shortened (over about 20,000 characters). No rules are added | Small saving, little risk |
| **Balanced** (default) | Output over about 10,000 characters is shortened. The working rules are added | Claude may sometimes open the saved full output |
| Max | Output over about 5,000 characters is shortened. The rules also ask for very short replies, and for a smaller version of big requests | Claude may miss a small detail |

Click a level, or type a command:

| Command | What it does |
|---|---|
| `/thrift off`, `light`, `balanced`, `max` | Sets the level |
| `/thrift en`, `/thrift tr` | English or Turkish |
| `/thrift details` | Opens the Details pane |
| `/thrift minimize` | Shrinks the panel to one row, or opens it again |
| `/thrift update` | Installs a newer Thrift, if there is one |
| `/thrift:review` | Reviews your latest change for bugs, risks, missing tests and code you do not need |
| `/thrift:audit` | The same for a whole project or folder |
| `/thrift:shortcuts` | Lists the shortcuts Claude left in your code, and when to fix each |

The last three only report and change nothing. Claude runs them only when you type them, so they add nothing to your other chats.

## Update

When a new version is out, the panel shows **"A new Thrift is ready"** with an **Update** button. Press it, or type `/thrift update`, then open a new chat. Nothing is installed until you do.

Thrift looks for a new version when a chat starts, at most once a day, so a release can take a day to show up. `/thrift update` always asks GitHub right away. GitHub itself can take a few minutes to show a new version.

**By hand**, if the button does not work or you do not want to wait:

In a terminal:

```
claude plugin marketplace update thrift
claude plugin update thrift@thrift
```

Windows desktop app, in PowerShell:

```powershell
$claude = (Get-ChildItem "$env:APPDATA\Claude\claude-code" -Recurse -Filter claude.exe | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
& $claude plugin marketplace update thrift
& $claude plugin update thrift@thrift
```

## Uninstall

```
claude plugin uninstall thrift@thrift
claude plugin marketplace remove thrift
```

In the Windows desktop app, run the `$claude = ...` line from above first and write `& $claude` instead of `claude`. To remove the saved outputs too, press **Delete saved outputs** in Details before you uninstall.

## Your data

- **No tracking.** Your chats, files and numbers are never sent anywhere by Thrift.
- **One request a day.** Thrift reads [plugin.json](https://raw.githubusercontent.com/Reanexx/thrift/main/.claude-plugin/plugin.json) from `raw.githubusercontent.com` to see the newest version number. It adds nothing about you or your chat. As with any web request, GitHub can see your IP address.
- **Turn the check off** with the button in **Details**. It is also off when `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` is set. Typing `/thrift update` still checks in both cases, because you asked.
- **Saved outputs stay on your computer**, in Claude Code's own folder for chats (normally `.claude/projects`). They can contain secrets if a command printed some. They are deleted after 7 days, the next time a chat starts, or at once with the button in Details.

If a part of Thrift fails, it steps aside and Claude Code goes on as normal with the original text.

## Benchmark

This is a small pilot, not proof. Claude Sonnet 5.5 at medium effort, Balanced level, middle cost per run at API prices with the lowest and highest in brackets.

### Version 0.5.2, with Ponytail and with both together

6 tasks, 2026-12-18, side by side. Every run passed its checks. Ponytail's small-server run is a single run.

| Task | Runs each | [Ponytail](https://github.com/DietrichGebert/ponytail) 5.3.3 (full) | Thrift 0.5.2 | Both together |
|---|---|---|---|---|
| Fix a bug, with 700 tests of output | 2 | $0.080 (0.079-0.081) | **$0.068** (0.066-0.069) | $0.083 (0.083-0.083) |
| Five-message chat in a large file | 2 | $0.124 (0.123-0.125) | **$0.115** (0.115-0.115) | $0.121 (0.121-0.122) |
| Add a feature to a small project | 2 | $0.090 (0.075-0.105) | **$0.077** (0.066-0.088) | $0.078 (0.076-0.080) |
| Fix a bug in shared code | 2 | $0.077 (0.075-0.079) | **$0.073** (0.068-0.078) | $0.077 (0.075-0.080) |
| Small app from nothing | 2 | $0.091 (0.078-0.105) | **$0.068** (0.067-0.069) | $0.088 (0.082-0.094) |
| Add endpoints to a small server | 1-2 | $0.076 | $0.094 (0.093-0.096) | **$0.074** (0.071-0.077) |

- **Thrift alone** cost 6 to 25% less than Ponytail on five tasks. **It lost the small server by 24%**: it wrote a test file there that nobody asked for (its rule says risky logic gets one small test), and took more steps. That task is the only one not used for tuning, so take this loss seriously.
- **Lines of new code** (without tests), Ponytail / Thrift / both: feature 6 / 4.5 / 4, small app 37.5 / 53 / 36, small server 15 / 17 / 16, the bug tasks and the chat the same for all three. Thrift now reuses the project's CSV helper. It still writes the longest small app.
- **Both together work:** all runs passed, and Thrift sent only its tool habits. Both together cost about the same as Ponytail alone (-13% to +4%) and wrote as little code as Ponytail, but cost more than Thrift alone on five of six tasks.
- No plugin was not run this time.

### Version 0.5.0, with no plugin and Ponytail

5 tasks, Claude Sonnet 5.5 at medium effort, 2026-12-18, all three side by side. Every run passed its checks. Middle cost per run at API prices, with the lowest and highest in brackets:

| Task | Runs each | No plugin | Ponytail 5.3.3 (full) | Thrift 0.5.0 |
|---|---|---|---|---|
| Fix a bug, with 700 tests of output | 3 | $0.070 (0.063-0.082) | $0.075 (0.075-0.171) | **$0.067** (0.059-0.169) |
| Five-message chat in a large file | 3 | $0.118 (0.117-0.129) | $0.124 (0.123-0.125) | **$0.116** (0.115-0.116) |
| Add a feature to a small project | 2 | $0.078 (0.063-0.093) | $0.084 (0.075-0.093) | **$0.065** (0.065-0.066) |
| Fix a bug in shared code | 2 | $0.069 (0.065-0.072) | $0.079 (0.078-0.081) | **$0.068** (0.066-0.070) |
| Small app from nothing | 2 | $0.100 (0.099-0.102) | $0.077 (0.072-0.082) | **$0.073** (0.070-0.076) |

Thrift had the lowest middle cost on all five: 5 to 22% less than Ponytail, and 1 to 27% less than no plugin.

**Ponytail wrote less code.** Lines of new code, without tests: 35 against Thrift's 56 for the small app (66 with no plugin), and 5 against 8 for the feature (14 with no plugin). It was also a little faster on the small app.

Please read these numbers with care:

- **Few runs.** Two or three runs each, and some ranges overlap. Differences of a few percent can be chance.
- **Most tasks were used for tuning.** The rules were tuned on the first two tasks before 0.5.0, and on the feature and the small app for 0.5.1, so the 0.5.2 results on those four are no independent proof. The shared-code bug and the small server were never used for tuning.
- **Version 0.5.1 was never benchmarked.** 0.5.2 has its rules, plus the step rules, the cleaning of command output and the rules sent with Ponytail.
- **Small tasks are not your work.** Big coding tasks have not been tested.
- **The shortening and cleaning are hardly tested here**, because Claude can filter long output itself and these tasks print no colours or progress bars. In separate single tries on Haiku, where the output could not be filtered, Thrift cost 17% less (800 lines) and 36% less (4,000 lines). One run each is a hint, not a result.
- **Light and Max have not been benchmarked.**

The raw results, the older version's included, are in [benchmark](benchmark). `node benchmark/run.mjs --dry` checks the tasks for free. Without `--dry` it runs Claude and uses up your plan or credits. It expects the Windows desktop app, and Ponytail if you compare with it.

## Known limits

- "Saved" is an estimate. It counts only the text Thrift left out, not shorter replies. It stays at 0 until a very long output is shortened, which many chats never have.
- Thrift cannot shrink a screenshot that was already taken. It only asks Claude to take fewer and smaller ones.
- Files and search results Claude asked for are never shortened.
- Output that [RTK](https://github.com/rtk-ai/rtk) already shortened is left alone.
- With Ponytail on, Thrift sends only its tool habits (searching, steps, output, screenshots, about 200 tokens) and leaves the rules for code and replies to Ponytail. Shortening and cleaning still work.
- Thrift cannot open a new chat for you. It saves the notes, and you open the chat.
- A level you change in the middle of a chat reaches Claude with your next message.

## For developers

```
claude plugin validate .
claude plugin test .
```

| File | What is in it |
|---|---|
| `hooks/register.tsx` | The hooks and the panel |
| `hooks/save.ts` | What gets shortened, and the rules Claude gets |
| `hooks/text.ts` | All words in both languages, and the small drawings |
| `hooks/update.ts` | The update check and the updater |
| `skills/` | The review, audit and shortcuts commands |
| `assets/make.mjs` | Draws the banner and the panel picture |

**Releasing a new version:** raise `version` in `.claude-plugin/plugin.json` and push to `main`. That is all the Update button needs. A push without a new version number does not reach anyone. A GitHub release is optional and only for people who read the notes.

## Credits

Thrift was inspired by [Ponytail](https://github.com/DietrichGebert/ponytail) by DietrichGebert (MIT), which makes Claude write less code, and is compared with it above. No code or artwork was copied from it.

## License

[MIT](LICENSE)
