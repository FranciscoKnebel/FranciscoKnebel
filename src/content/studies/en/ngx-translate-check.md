---
title: Finding missing Angular translations
summary: How ngx-translate-check separates collecting translation keys from comparing them across source files and languages.
---

## Two kinds of gaps

Imagine adding a checkout button. The English and Portuguese files might both contain the same keys while the template requests a new key that neither file defines. Comparing languages alone would miss it.

## One scan, two comparisons

The `files` command produces a JSON inventory. It records each key found in the application, where it appears and how often. It also lists the keys defined in each translation file.

- `diff` compares translation files with one another. It can spot a button label that appears in English and is missing in Portuguese.
- `diff-input` compares the inventory of application references with the translations. It can find that new checkout key even if all languages are missing it.

The scanner recognizes template pipes and several TranslateService calls. A key assembled at runtime can escape static detection, so the report includes file locations to help review the results.

## Credits

[Arthur Jacobs](https://github.com/asjacobs92) proposed the idea. I wrote the initial implementation. The [project README](https://github.com/FranciscoKnebel/ngx-translate-check/blob/0db94b1618311c1dc9c7868c5dafd14785619834/README.md) documents the commands, supported syntax and contributors.
