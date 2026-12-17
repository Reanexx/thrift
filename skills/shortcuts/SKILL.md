---
name: shortcuts
description: Lists the shortcuts Claude left in your code, and when each one needs a proper fix. Changes nothing.
argument-hint: "[folder]"
disable-model-invocation: true
---

List the shortcuts left in this code: $ARGUMENTS
If nothing is named, use the whole project. Report only, and edit nothing.

Search once for comments that start with `shortcut:` (`ponytail:` in older code), and skip installed packages and build output. Such a comment reads `shortcut: <limit>, <when to fix it>`. Leave out hits that mean something else, like a keyboard shortcut.

Give one row for each: `file:line`, the limit, and when to fix it. Read the code around a shortcut only if its comment is unclear. Put first those whose time has come as far as the code shows, then those that do not say when. End with the total. If there are none, say so in one line.
