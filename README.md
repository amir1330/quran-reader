# Мусхаф (Quran Reader)

A lightweight, offline Linux desktop Quran reader built with **Tauri v2 (Rust + WebKitGTK 4.1) + Svelte 5 + TypeScript**.

## Features

- **1:1 King Fahd 1441H Medina Mushaf** — all 604 pages rendered as crisp vector SVGs with official 1441H opening frames and surah header ornaments, automatic 1-page / 2-page RTL spread layout, and zero text reflow.
- **Interactive Ayah Reader** — fluid connected ayah highlights behind calligraphy, keyboard navigation (`↑`/`↓`, `←`/`→`, `Enter`), and an ayah panel with **QPC V4 COLRv1 Tajweed** color fonts, **Elmir Kuliev (2020+ revised)** Russian translation, and **Tafsir As-Saadi**.
- **Multilingual & Semantic Search (`Ctrl+K`)** — indexed search supporting Arabic (with/without harakat), Russian (with stemming and typo tolerance), Quranic synonyms/concepts, Tafsir As-Saadi, and direct jumps (`2:255`, `стр 42`, `джуз 30`).
- **Smooth GPU Gestures & Theming** — native Wayland/GTK touchpad pinch-to-zoom & 2-finger pan/swipe isolated to the Mushaf pages, plus automatic Light / Dark / DankMaterialShell (DMS) Material You color sync.

## Setup

### 1. System Dependencies (Arch Linux)

```bash
yay -S webkit2gtk-4.1 gtk3 librsvg openssl libayatana-appindicator base-devel
```

### 2. Install & Fetch Offline Assets

```bash
bun install
bun run fetch-assets
```

### 3. Run / Build

```bash
# Development
bun run tauri dev

# Production release build
bun run tauri build
```
