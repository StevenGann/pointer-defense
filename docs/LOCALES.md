# Locales

Target locales, in shipping order:

| Code | Language | Script | Direction |
|---|---|---|---|
| `en` | English | Latin | LTR |
| `es` | Spanish | Latin | LTR |
| `fr` | French | Latin | LTR |
| `zh-Hans` | Chinese (Simplified) | Han | LTR |
| `ru` | Russian | Cyrillic | LTR |
| `uk` | Ukrainian | Cyrillic | LTR |
| `he` | Hebrew | Hebrew | **RTL** |

English is the source locale and the fallback. A locale is a directory `src/i18n/<code>/` whose
`index.ts` assembles a catalogue split across `menu.ts`, `hud.ts`, `help.ts` and the other surfaces;
the result must satisfy the same `Catalogue` type, so a missing key is a build error rather than a
blank label.

## What each locale costs beyond translation

**Plural forms.** `Intl.PluralRules` returns `one/few/many/other` for Russian and Ukrainian,
`one/two/many/other` for Hebrew, `one/many/other` for French, and `other` alone for Chinese. `plural()`
therefore takes a category map, not two strings:

```ts
plural(n, { one: '...', few: '...', many: '...', other: '...' })
```

Missing categories fall back to `other`, and a smoke test asserts every locale supplies the categories
its language actually uses.

**Right-to-left.** Hebrew is the only RTL locale and it is the single largest piece of work in this
project. The board never mirrors — a tower defence map is a map. The chrome does:

- Panels swap sides (build panel right, status panel left).
- Menu words and menu items lay out from the right; separators and check marks mirror.
- Text runs right-aligned, but numbers, prices and wave counters stay in their left-to-right run so
  `$1,250` does not become `052,1$`.
- The title-bar controls keep their visual order (close still sits at the far right), because that is
  what a Hebrew Windows user expects.
- Scrollbars stay on the left of a pane that is on the right.

Every one of those is a `dir` flag read by the layout, `src/view/chrome.ts` computes it once from the
active locale, and each layout function takes it as an argument so the smoke suite can assert both
directions from the same test.

**Width.** German-length strings are the usual suspect, but Chinese is the harder case: fewer
characters, each much wider, and the existing `label.length * 7` heuristics are wrong in both
directions. Every width that is currently estimated from a character count becomes a measured width.
The smoke suite runs the panel-fit assertions once per locale, so a translation that overflows fails
the build instead of the screenshot.

**Fonts.** The stack gains Noto Sans fallbacks for Han, Cyrillic and Hebrew after the Windows faces, so
a machine without Tahoma still resolves every script. No webfont is bundled: a CJK font is several
megabytes and the platform already ships one.

## Rules that outlive translation

- The daily challenge seed derives from the UTC date. It must not vary by locale, or two players on the
  same day get different maps.
- Save keys, level codes, enemy and tower ids never localise. They are persisted data.
- Numbers, prices and wave counters go through `Intl.NumberFormat` with the active locale.
- A translated string may reorder its placeholders freely; nothing may assume `{cost}` comes first.

## Workflow

1. Extract a surface to the catalogue (English), migrate its call sites.
2. Translate the new keys into the six locales in the same commit, or leave them out of those files and
   let `npm run i18n:missing` list them — never ship an English string in a non-English catalogue by
   accident.
3. Review: the first draft of every translation is machine-drafted and marked `draft: true` — the
   flag lives in `src/i18n/locales.ts` (`LocaleMeta.draft`), one per locale rather than per key; a
   locale whose flag is set is listed in the settings dialog as a preview.

## Roadmap: four more languages

Desired, not scheduled. Each can be dropped or deferred without touching the others, and none of them
should delay 1.0. The order below is by risk, not by preference.

**Arabic (`ar`) and Persian (`fa`).** Right-to-left layout is already solved for Hebrew — panels,
menus, mirrored chrome, the LTR island for numbers. What Hebrew does not exercise is *shaping*: Arabic
letters take isolated, initial, medial and final forms, and a font without the joining tables renders
disconnected letters that are unreadable but still measure correctly, so every layout test passes
while the screen is wrong. Persian adds the zero-width non-joiner, which selects a letter's form
without adding width — a naive word-wrap that trims or splits on it will change the word.
- Font: the stack needs a face with Arabic and Persian coverage and correct shaping. The existing
  platform-fallback rule holds; the smoke suite gains a check that a shaped string measures wider
  than its isolated letters, which is the cheap way to catch a font that shapes nothing.
- Digits: Latin digits by default (`Intl.NumberFormat` with the locale's own convention overriding),
  because the game reads prices and wave counts constantly and mixed numerals read as a bug.
- Persian calendar stays out of the save. The daily seed is a UTC date; the *display* may be
  locale-formatted.

**Korean (`ko`).** The easy one. Hangul, spaces, ordinary wrapping, `Intl.PluralRules` returns `other`
alone. The work is a font stack entry and re-measured widths.

**Japanese (`ja`).** No spaces, so `label.length * 7` is meaningless and word wrapping needs
`Intl.Segmenter` with `granularity: 'word'`, plus the line-breaking rule that certain punctuation may
not begin a line. Chinese already proves the measured-width path; Japanese adds the segmenter.

**Everything above shares one cost that is not per-language:** every panel-fit assertion already runs
once per locale, so each new locale multiplies the test matrix by the number of eras that ship. That
combinatorics, not any single script, is the reason this is post-1.0 work.

Two things to do *before* any of it, because they get harder later:

1. **Finish the string migration.** Six modules are still outside the catalogue. Every language added
   before that is finished multiplies the untranslated strings by the number of locales.
2. **Make the font stack per-locale** rather than one global pixel face, so a locale can bring a face
   with the coverage it needs without changing every screen that assumes a single typeface.

## Test plan

1. Every locale file satisfies `Catalogue` (build-time), and `i18n:missing` reports zero untranslated
   keys for a released locale.
2. Plural categories per locale are complete for the counts the game actually uses (2, 5, 21, 1.5).
3. Every panel-fit assertion runs once per locale: pointer panel, status bar, menu columns, help page
   tables, tooltips at 1024×640 and 1280×720.
4. RTL: the same layout assertions pass with `dir = rtl`, panel sides swap, and a formatted price keeps
   its digits in order.
5. The daily seed is identical across all seven locales.
6. A `?lang=` switch renders each locale, and switching reloads the profile without losing it.
