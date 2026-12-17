---
name: audit
description: Checks a whole project for bugs, risks, missing tests and code you can delete. Changes nothing.
argument-hint: "[folder]"
disable-model-invocation: true
---

Audit this part of the project: $ARGUMENTS
If nothing is named, audit the whole project. Report only, and edit nothing.

1. Map it cheaply: the file list, the README, the dependencies, the entry points and the test names. Skip generated code, installed packages and build output.
2. Choose the paths where a mistake costs most: outside input, sign-in, money, saving or deleting data, background jobs. Read those from start to end. For the rest, search for patterns and do not read file by file.
3. Look for, in this order:
   - **Wrong:** bad results, crashes, edge cases, the same rule applied differently in two places.
   - **Unsafe:** unchecked input, injection, secrets in code, errors swallowed, data that can be lost or exposed.
   - **Breaks under load:** races, a query per item, memory that only grows. Judge by the load the project really has, and name it.
   - **Untested:** risky logic with no test that would fail if it broke.
   - **Slow:** work repeated for no reason where people wait for it.
   - **Not needed:** dead code, unused options and dependencies, near-copies to merge, layers with one use.
4. Check each finding in the code. Before you call code unused, search for every use, including config, strings and tests. Keep a finding only if you can name the case that goes wrong, or what makes the code unneeded.

Give the findings worst first, at most 15. For each: `file:line`, what goes wrong in plain words, and the smallest fix. End with the one to fix first, about how many lines could go, and which parts you did not read.
