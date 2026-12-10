# News panel on the main menu

A second window sits to the left of the main menu window, titled **News**, showing a changelog. The
text comes from `docs/NEWS.md` in this repo — editing that file is how the changelog is updated.

## 1. The content file

`docs/NEWS.md` is the single source of truth. Format, exactly:

```markdown
# News

## 2026-12-10 — Minefields and lobbed mortars

- Mines hit for 60 damage and go off 60% of the time.
- The Cannon lobs its shell on a 2.5D arc.

## 2026-12-08 — Something else

- A bullet.
```

Rules:

- `# News` is the document title and is ignored by the parser.
- Each `## <date> — <title>` starts an entry. The separator is ` — ` (space, em dash U+2014, space).
  `date` is `YYYY-MM-DD`; `title` is free text.
- `- ` lines are the entry's bullets. A line indented by two or more spaces continues the bullet
  above it, so the source can wrap at a readable width. Blank lines are ignored. Nothing else is
  supported.
- **Newest entry first.** The panel shows them in file order.

The file is English-only. It is a changelog, not UI copy, and it is not translated.

## 2. Generated module (do not parse markdown at runtime)

The smoke harness runs `src/**/*.ts` directly under Node with type stripping, so a Vite `?raw`
import would break it. Follow the `maps-check.mjs` pattern instead:

- `scripts/news.mjs` reads `docs/NEWS.md`, parses it with the rules above, and writes
  `src/content/news.ts` exporting:

  ```ts
  export interface NewsEntry {
    readonly date: string;   // 'YYYY-MM-DD'
    readonly title: string;
    readonly items: readonly string[];
  }
  export const NEWS_ENTRIES: readonly NewsEntry[];
  ```

  The file is committed. Its header comment says it is generated from `docs/NEWS.md` and must not be
  hand-edited.
- `node scripts/news.mjs --check` regenerates in memory and exits 1 if the committed file differs,
  printing the first difference. Mirror `scripts/maps-check.mjs` for the message shape.
- `package.json`: `"news:build": "node scripts/news.mjs --write"`, `"news:check": "node scripts/news.mjs --check"`,
  and add `npm run news:build` to the `predev` and `prebuild` chains (before `art:manifest`, order
  does not matter).
- Parsing must be strict: a `##` heading whose date is not `YYYY-MM-DD` is an error (exit 1 with the
  line number), and an entry with no bullets is an error. A silent empty panel is the failure mode to
  avoid.

## 3. The panel

`src/view/menuScreen.ts` owns the main menu. Add the panel there — a pure layout function plus the
drawing, in the same style as `computeMenuWindow` / `computeMenuScreen`.

- **Position.** `computeMenuWindow(l)` returns the menu window centred in `l.client`. The gutter is
  `menuWindow.x - l.client.x`. Draw the News window at
  `x = menuWindow.x - 16 - NEWS_W`, `y = menuWindow.y`, height `menuWindow.h` — so its title bar lines
  up with the menu's. When the gutter is too narrow (`< NEWS_W + 16`), draw nothing at all: no
  clipped panel, no partial window. `NEWS_W = 260`.
- **Chrome.** Use `SKIN.frame(g, rect, active)` and `SKIN.caption(g, titleBarRect, t('shell.news.title'), active)`
  exactly as the load dialog does. Do **not** import from `src/view/skins/` directly and do not draw
  a bevel by hand — that directory belongs to the theme work and the panel must inherit the active
  skin (System 7 draws one-pixel rules, DOS draws box characters).
- **Body.** Inside the frame: 6 px padding. Render each entry as:
  - a bold date-and-title line, `FONT_SIZE.small`, colour `SKIN.textColor('accent')`;
  - its bullets, `FONT_SIZE.small`, colour `PAL.text`, wrapped at the panel width with the existing
    `textWidth` helper (`src/view/hud.ts`), hanging indent 8 px, `LINE_H` = 14 px;
  - 8 px of space before the next entry.

  Reuse `parseHelpMarkdown` from `src/view/helpMarkdown.ts` only if it fits without changing that
  module; otherwise write a small wrap loop in `menuScreen.ts`. Do not modify `helpMarkdown.ts`.
- **Scrolling.** The panel keeps a scroll offset in pixels, clamped to
  `max(0, contentHeight - bodyHeight)`. Mouse wheel over the panel scrolls by 3 lines; the offset
  animates nowhere and is not persisted. A 3 px scrollbar track with a proportional thumb is drawn
  on the right inside the frame **only when the content overflows**. Keyboard must not be captured:
  the menu's existing keys keep working, and the panel never takes focus.
- **Hit-testing.** The panel must not swallow clicks meant for the menu. Add a
  `menuNewsAt(l, px, py)` helper returning whether a point is over the panel, used only by the wheel
  handler in `src/main.ts`. Everything the panel needs (gutter, width, overflow) comes from the same
  pure function, so the wheel and the drawing cannot disagree.
- **Purity.** The layout computation takes `(l, scroll)` and returns rects plus the clamped scroll;
  the view keeps no state that the smoke harness cannot compute. Existing smoke tests call
  `computeMenuScreen` and `computeMenuWindow` and must keep passing unchanged.

## 4. Copy

- `shell.news.title` = `News` in `src/i18n/en/*.ts`, added to every other catalogue with a translation:
  es `Noticias`, fr `Actualités`, ru `Новости`, uk `Новини`, he `חדשות`, zh-Hans `新闻`.
  `npm run i18n:check` must pass.

## 5. Acceptance

Run each command bare and report its own exit code:

1. `npx tsc --noEmit`
2. `node scripts/news.mjs --check`
3. `npm run smoke` — the existing suite must be as green as it was on the base commit, plus the new
   checks below.
4. `npm run i18n:check`
5. `npm run build` — the prebuild chain runs `news:build`, so this also proves the wiring.

New smoke checks (append near the other menu-screen checks in `scripts/smoke.mjs`):

- `computeMenuScreen` unchanged: the menu window and every button rect are identical to the
  pre-change values on a fixed `Layout`.
- The News rect sits entirely inside `l.client`, is 16 px left of the menu window, and has the same
  `y` and `h`.
- On a `Layout` whose client is too narrow, the News rect is `null`.
- Scroll clamping: offset 0 at the top, `contentHeight - bodyHeight` at the bottom, never negative.
- `NEWS_ENTRIES` is non-empty and every entry's `date` matches `/^\d{4}-\d{2}-\d{2}$/`.

## 6. Commit

`commit on the branch`, `do not merge`, `do not push`. Work only in the worktree you were given;
`git rev-parse --show-toplevel` must be that path.
