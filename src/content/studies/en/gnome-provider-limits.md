---
title: Usage limits in GNOME Shell
summary: How gnome-provider-limits puts several coding assistants in one indicator while respecting the different time windows each provider reports.
---

## One indicator, several clocks

A session limit and a weekly limit answer different questions. The extension puts a compact reading in the top bar and shows the other windows and reset times in a panel. Users choose which providers appear, which readings to show and how to order them.

## Where the readings come from

Each provider has its own reader. The [documented implementation](https://github.com/FranciscoKnebel/gnome-provider-limits/blob/599020784aac19f3741fad30a5e30fd209034867/README.md) uses provider APIs and, where available, local fallbacks. The Codex reader can use a SQLite database. The Claude reader can fall back to the CLI. The interface can present both sets of readings without knowing how to query either source.

## Updating the panel

During active use, the extension checks for changes every 10 seconds. When readings stabilize, it waits 120 seconds between checks. This keeps the panel responsive while a session is in progress and cuts down on repeated requests when usage stays flat.
