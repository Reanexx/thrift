---
name: review
description: Reviews your latest change for bugs, risks, missing tests and code that is not needed. Changes nothing.
argument-hint: "[files, branch or PR]"
disable-model-invocation: true
---

Review this change: $ARGUMENTS
If nothing is named, review the uncommitted changes, or the last commit when there are none. Report only, and edit nothing.

1. Read the diff first. Then read only what it touches: the callers of each changed function, what those functions call, and their tests.
2. Look for, in this order:
   - **Wrong:** bad results, crashes, edge cases (empty, zero, last item, time zones), callers the change breaks, a fix made in one caller while the shared code stays broken.
   - **Unsafe:** unchecked outside input, injection, secrets in code, errors swallowed, data that can be lost or exposed.
   - **Breaks under load:** races, a query per item, lists that only grow. Judge by the load the project really has, and name it.
   - **Untested:** risky logic with no test that would fail if it broke.
   - **Not needed:** dead code, options nobody uses, a copy of a helper the project has, a dependency or layer that a few lines replace.
3. Check each finding in the code. Keep it only if you can name the input or situation and the wrong result, or for code that is not needed, what replaces it.

Give the findings worst first. For each: `file:line`, what goes wrong in plain words, and the smallest fix. Then say what you did not read. If nothing is wrong, say so in one line and do not invent findings.
