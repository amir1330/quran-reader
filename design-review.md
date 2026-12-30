# Design review — Mushaf (Quran reader), Penpot file `x4e4l7ej2j`

Last verified: 2026-12-26 · pages: `reader` (17 desktop boards, 1440×1024 + 5 Mushaf page components), `mobile` (4 boards, 390×844), `components` (`components / tokens`), `flow`.
Source of truth: `components / tokens` board (`Mushaf · один акцент, две гарнитуры, сетка 4/8`).

## 0. Pre-build gate (penpot-design skill)

- **Reference / pattern**: official **KFGQPC "Digital Mushaf" vector master** from `github.com/MushafAlMadinahVector/MushafAlMadinahVector` — `quran-pages/001___Hafs39__DM.ai` and `002___Hafs39__DM.ai` (3 OCG layers: Ornaments Light Green `#bfe8c2`, Aya No., Quran Text `#231f20`). Pages 1–2 in the official master are a green card with a white circular text panel and surah cartouche, no folio medallion and no basmala outside the circle; redrawn 1:1 from those paths with no additions and no omissions. UI chrome remains Linear-style quiet (44 px topbar, 56 px rail, 16/24 px rhythm, single green accent, warm paper neutrals) + Notion "sidebar at the edge / contextual actions" behaviour.
- **Accent count**: 1 UI accent — `#0e6b52` (light) / `#4fb88f` (dark), with one accent tint `#e7f0ea` / `#222c24`. Gold `#b99a5b` / `#c2a36b` is **illumination material only** (Mushaf ornaments `۞`, decorative rules) — never used for UI controls or state.
- **Fonts**: 2 families — Inter (all UI, 400/600) + Amiri (Arabic ayah text in the ayah panel). The Mushaf page itself is vector outlines (official KFGQPC paths), not a text font.
- **Spacing**: 4 px base grid; tokens 4, 8, 12, 16, 20, 24, 32; chrome constants 44 (topbar), 56 (rail / mobile topbar), 40 (mobile bottombar), 320 (sidebar). Mostly 8 px multiples with 4 px half-steps; not a pure 8 px-only scale.
- **Radii**: base 8 (controls / fields / rows), 10 (panel), 20 (bottom sheet). Mushaf page artwork is rectangular (official page bbox), no invented rounded frame.
- **Page artwork pipeline**: PDF vector paths extracted with pypdf (`/tmp/opencode/qpc/official/ai2paths.py` → `paths.json`), composed to SVG (`compose.py`) with `viewBox="85.11 123.92 212.46 299.24"` (official artwork bbox inside the 382.677×547.086 pt page), `preserveAspectRatio="none"` fitted to the page box (aspect 0.6995 vs official 0.710, ≈1.6 % stretch, not visible). Each page SVG = paper rect + green `evenodd` path + ink `evenodd` path; imported via `createShapeFromSvg`, holes preserved (green card cut-out for the circular paper panel, diacritic counters). One child group per component: `mushaf / page art` → `base-background`, `svg-rect`, `svg-path` ×2.
- **Page geometry**:
  - Desktop page box **573.6 × 820**; left (page 1) x = board + 174.4, right (page 2) x = board + 748, y = board + 124; spread spans 174.4 .. 1321.6. Spine 20 × 818 at board x + 738, y + 125; edge 1 × 818 at board x + 748.
  - Board 13 immersive (no rail/topbar): left x = board + 146.4, right x = board + 720, spine x = board + 710, edge x = board + 720 (centred on board centre 720).
  - Board 14 zoom: 902 × 1289.5 at board (119, 59).
  - Mobile page **360 × 514.7** at board (15, 172.65) — vertically centred between topbar bottom 56 and bottombar top 804 on all 4 mobile boards.
- **Mushaf colours** (fills on the vector art, light / dark):
  - Paper (page base and circular text panel): `#fffcf5` / `#1c1915`.
  - Ornament green card: `#bfe8c2` / `#2b5746` (official light spot `#bfe8c2`; dark tuned for dark reader).
  - Ink calligraphy and markers: `#1b1a17` / `#ede8dd`.
  - Pages 1–2 use the official green-card design; later pages would use the standard green-frame master (`p003.ai` confirms the layout) — not drawn in this file yet.
- **Contrast pairs** (WCAG 2.x, computed):
  - Light UI: `#1b1a17` on `#fffcf5` 16.98:1 · `#5c574c` on `#fffcf5` 7.01:1 · `#5c574c` on `#f4efe4` 6.27:1 · `#0e6b52` on `#fffcf5` 6.32:1 · `#0e6b52` on `#e9efe4` 5.53:1 · `#fffcf5` on `#0e6b52` 6.32:1.
  - Dark UI: `#ede8dd` on `#1c1915` 14.33:1 · `#a69e8f` on `#1c1915` 6.59:1 · `#a69e8f` on `#14120e` 7.05:1 · `#4fb88f` on `#1c1915` 7.16:1 · `#4fb88f` on `#222c24` 5.91:1.
  - Mushaf art: ink on paper `#1b1a17` on `#fffcf5` 16.98:1 light; `#ede8dd` on `#1c1915` 14.33:1 dark. Ink over green (markers / cartouche overlap): 12.88:1 light, 6.73:1 dark. Green vs paper is ornament separation only (1.32:1 light / 2.13:1 dark, non-informational).
  - Exception (decorative only): gold on light `#b99a5b` on `#fffcf5` 2.62:1 — non-informational ornaments only, never text carrying meaning.

## 1. Verification table (numbers from the file)

| Check | Value | Rule |
|---|---|---|
| Accents used | 1 UI accent (green) + 1 decorative gold reserved for Mushaf ornaments | 13 |
| Font families | 2 (`Inter`, `Amiri`); Mushaf page = official KFGQPC vector outlines | ≤ 2 |
| Spacing values | tokens 4, 8, 12, 16, 20, 24, 32; chrome 40, 44, 56, 320; mostly 4/8 multiples, not strict 8-only | 8px scale |
| Body text contrast | 16.98:1 light / 14.33:1 dark (UI and Mushaf ink on paper) | ≥ 4.5 |
| Secondary text contrast | 7.01:1 light / 6.59:1 dark | ≥ 4.5 |
| Accent-on-surface contrast | 6.32:1 light / 7.16:1 dark | ≥ 4.5 |
| Mushaf ink over green card | 12.88:1 light / 6.73:1 dark | ≥ 4.5 |
| Gold ornament contrast (decorative only) | 2.62:1 light / 7.29:1 dark — exception, non-informational | n/a (decor) |
| Mobile width checked | 390 × 844 (4 boards: reader, sidebar, palette, ayah sheet); page 360 × 514.7 at (15, 172.65) | — |
| Desktop width checked | 1440 × 1024 (17 boards); page 573.6 × 820 at x 174.4 / 748, y 124 | — |
| Tap targets | Mobile: menu 44×44, prev 72×44, next 104×44, sheet star/copy 44×44, palette rows 44 high, sidebar rows 56 high. Desktop: close 44×44, sidebar toggle 44×44 (invisible same-bg hit layers) | ≥ 44 px (mobile) |
| Divider lines | Default desktop board: 3 UI hairlines (topbar edge, rail edge, book spine edge); 5 with sidebar open (+ sidebar edge, footer rule). No dividers between cards/rows. Official Mushaf card/panel shapes are artwork, not UI dividers | 28 (justify each) |
| Spread page order (RTL) | Left = page 1 (Al-Fatiha, ٧ markers), right = page 2 (Al-Baqarah, ٥ markers) on all 16 spread boards (incl. immersive 13); zoom 14 = page 1; mobile = page 1 | RTL codex: recto/odd on left |
| Page component consistency | All 5 page components have exactly 1 child group `mushaf / page art` (4 kids: base-background, svg-rect, svg-path ×2); light fills `#bfe8c2` / `#1b1a17`, dark fills `#2b5746` / `#ede8dd` | — |
| Text data integrity | 17 desktop + 4 mobile boards: 0 texts missing `fontFamily`/`fontId` (Inter / Amiri verified after page switch) | — |

Export note: after `penpot.openPage` switching in the MCP host, both `export_shape` and plugin `b.export` in this session rendered Cyrillic and Amiri as tofu boxes (Latin Inter still rendered). The file data is intact (characters, `fontFamily`, `fontId` checked across all boards: 0 issues); old exports before the page switch rendered the same text correctly. This is an MCP render-environment font-loading artifact, not a design change — refresh the Penpot tab to confirm in the browser.

## 2. 39-rule spot audit (honest)

Passing:
- One accent, two fonts, warm tinted neutrals (not pure grey), no pure black/white backgrounds (rule 15/16/20); dark mode rebuilds surfaces (`#14120e` canvas / `#1c1915` surface / `#222c24` raised) and Mushaf ink/green (`#ede8dd` / `#2b5746`) rather than inverting (rule 17/21).
- Single H1 per screen (`top / title`, `m / title`), real Russian UI copy, real verse/tafsir content, no lorem/emoji-as-icon (rule 5/30/35).
- One icon construction family, 24 px grid, one stroke weight (rule 23 — `section 1` native build constraint).
- Empty states exist for favorites and search (rule 6/24); hover, active, copied and dark states exist on desktop.
- Mushaf page is one flat official artwork group per page — no invented frame, cartouche, medallion, folio or meta; no removed official elements.

Redraw pass (2026-12-26):
- All 6 main components (Desktop Light L/R, Mobile Light, Zoom Light, Desktop Dark L/R) rebuilt in place: old invented frame/cartouche/folio/script children deleted, component resized to official page aspect, SVG imported as the single child `mushaf / page art`.
- Page sizes/positions: desktop 630×762 → **573.6×820**; mobile 360×692 → **360×514.7** at y 172.65; zoom 902×1302 → **902×1289.5** at (119, 59). Spread page 1 x moved to b.x+174.4, page 2 x to b.x+748, y to b.y+124; spine to x 738 / y 125 (20×818), edge to x 748 / y 125 (1×818). Board 13 immersive uses centred geometry (146.4 / 720, spine 710, edge 720).
- Dark spine fill `#0b0a08` kept; dark pages use official geometry with dark paper `#1c1915`, green `#2b5746`, ink `#ede8dd`; dark spread instances confirmed to show the dark component art.
- Mobile all 4 boards: single page instance per board, no mobile spread/gutter, page centred between topbar and bottombar.
- Verified board-by-board (17 desktop + 4 mobile): every board's page instances have expected position, size, paper/green/ink fills, 4-kid art group; zero text font issues.

Fixed in earlier passes:
- Dark spine `#000000` → `#0b0a08`.
- ≥ 44 px hit areas: mobile `m / hit / menu`, `m / hit / prev`, `m / hit / next`, `sheet / hit / star`, `sheet / hit / copy`, `palette / hit / close`; sidebar `nav / hit / tab` ×4; desktop `app / hit / close`, `app / hit / sidebar`.
- RTL page order: left = page 1, right = page 2 on all spread boards; instances `mushaf / page / left (1)` / `mushaf / page / right (2)`.
- Mobile palette close icon drawn (no keyboard-only `Esc` hint); mobile sidebar tabs 44×44 hit areas.
- Board 13 spine previously misaligned (x 710 vs pages 119/747) — now consistent on centre 720.

Remaining gaps (not yet done):
- Only pages 1–2 are drawn (the two official masters available for the spread); pages 3–604 (standard green-frame layout, `p003.ai` master) and multi-page navigation are not yet in the file.
- Type scale is pragmatic (9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 25, 26, 40 px), not a strict 1.27 modular scale (rule 10); 9 px meta on mobile is below comfortable caption size.
- Spacing is 4 px-based with half-steps, not strictly the 8 px token list (12/20/44/56/60 exceptions).
- Mobile has light boards only; no dark mobile variants yet (rule 17 first-class dark not yet complete for mobile).
- No loading / network-error states yet (rule 25 / skill section 6 verification list).
- Secondary mobile target still text-sized: topbar page number (`m / page`) — note: the redrawn official pages 1–2 carry no folio number on the artwork, so «стр. 1» in `top / sub` is the only page indicator on desktop too.
- Sidebar close relies on tapping the 70 px scrim on mobile (no dedicated close button on mobile sidebar).
- Icons are hand-composed Penpot primitives, not a fetched icon set (one consistent family).
- Nested radius rule no longer has a cartouche to apply to; other nested corners are 2/4/8 ad hoc.
- This table and gate were written during the audit after the build, not before the first drawing pass — process gap.

## 3. Mushaf script authenticity check (official KFGQPC master)

- Source: official KFGQPC "Digital Mushaf" vector AI files `001___Hafs39__DM.ai` and `002___Hafs39__DM.ai` (Hafs 'an Asim, Medina Mushaf, Madinah Mushaf Vector project). Three OCG layers: Ornaments Light Green (spot `#bfe8c2`), Aya No., Quran Text (`#231f20`).
- Extraction: pypdf content-stream parsing of the green ornament path and black ink path for pages 1–2; coordinates used as-is in the original page space (382.677×547.086), cropped to the artwork bbox with SVG `viewBox` and scaled into the page box. No retyping, no glyph substitution, no redrawing of strokes.
- Page 1: 7 Fatiha lines inside the white circular panel, ayah markers ١–٧, surah cartouche «سُورَةُ الْفَاتِحَةِ»; page 2: basmala + 5 Baqarah lines, markers ١–٥, cartouche «سُورَةُ الْبَقَرَةِ». Markers and calligraphy are the official outlines; diacritics (harakat) are baked into the ink path.
- No additions (no frame, folio medallion, basmala outside the circle, meta line, or extra ornament) and no removals from the official master; quran-assets traced frame/header/marker SVGs, the printed scan, and the earlier QPC V2 text-font pages were not used.
- Optical check: rsvg renders of the composed SVGs (`new-prev-all.png`) and the Penpot export of board 01 confirm crisp official calligraphy, green card, white panel and markers in both light and dark fills.
- Caveat: the official master only ships pages 1–3 here; pages 4+ (standard green-frame layout) will need the rest of the KFGQPC DM masters once the code phase handles all 604 pages.
