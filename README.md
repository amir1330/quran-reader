# Mushaf

Offline Quran reader for Linux and Android built with Tauri v2, Svelte 5, and TypeScript.

## Features

- 604-page Medina Mushaf (1441H) rendered from local vector SVGs
- Single-page and two-page RTL spread layouts
- Ayah panel with QPC V4 Tajweed fonts, Russian translation (Kuliev), and Tafsir As-Saadi
- Offline search (Arabic, Russian, surah/ayah/page jumps)
- Light, dark, and DankMaterialShell (DMS) color themes

## Setup

### System dependencies (Arch Linux)

```bash
yay -S webkit2gtk-4.1 gtk3 librsvg openssl libayatana-appindicator gst-plugins-good gst-plugin-pipewire base-devel
```

### Install and fetch assets

```bash
bun install
bun run fetch-assets
```

### Run / Build

```bash
bun run tauri dev
bun run tauri build
```
