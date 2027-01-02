<script lang="ts">
  import { listen } from '@tauri-apps/api/event';
  import { onMount } from 'svelte';
  import AnimatedNumber from './components/AnimatedNumber.svelte';
  import AnimatedText from './components/AnimatedText.svelte';
  import AudioPlayer from './components/AudioPlayer.svelte';
  import AyahPanel from './components/AyahPanel.svelte';
  import CommandPalette from './components/CommandPalette.svelte';
  import Icon from './components/Icon.svelte';
  import MushafPage from './components/MushafPage.svelte';
  import SettingsPopover from './components/SettingsPopover.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import { audioPlayer } from './lib/audio.svelte';
  import { getPageVerses, loadCoreData } from './lib/data';
  import { isPhoneDevice, reader } from './lib/state.svelte';
  import { hideTooltip, tooltip } from './lib/tooltip';
  import type { MetaData, PageVerse } from './lib/types';

  let meta = $state<MetaData | null>(null);
  let pages = $state<PageVerse[][] | null>(null);
  let loadError = $state<string | null>(null);
  let windowWidth = $state(typeof window !== 'undefined' ? window.innerWidth : 1280);
  let windowHeight = $state(typeof window !== 'undefined' ? window.innerHeight : 800);
  let viewportEl = $state<HTMLDivElement | null>(null);
  let zoomLayerEl = $state<HTMLDivElement | null>(null);
  let carouselEl = $state<HTMLDivElement | null>(null);
  let centerSlotEl = $state<HTMLDivElement | null>(null);

  let panX = $state(0);
  let panY = $state(0);
  let isGesturing = $state(false);
  let smoothTransform = $state(false);

  const isPhone = isPhoneDevice();
  const isPhoneLandscape = $derived(isPhone && windowWidth > windowHeight);
  const isMobile = $derived(isPhone || windowWidth <= 720);
  const isSpread = $derived(!isPhone && windowWidth >= 1120);
  let settledZoom = $state(1);

  function clampPan(x: number, y: number, z: number): [number, number] {
    if (z <= 1.01 || !viewportEl) return [0, 0];
    const maxX = (viewportEl.clientWidth * (z - 1)) / 2 + 40;
    const maxY = (viewportEl.clientHeight * (z - 1)) / 2 + 40;
    return [
      Math.max(-maxX, Math.min(maxX, x)),
      Math.max(-maxY, Math.min(maxY, y)),
    ];
  }

  function applyTransformDom(z: number, x: number, y: number) {
    if (!zoomLayerEl) return;
    const relScale = z / settledZoom;
    if (Math.abs(relScale - 1) < 0.002 && Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
      zoomLayerEl.style.transform = 'none';
    } else if (Math.abs(relScale - 1) < 0.002) {
      zoomLayerEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    } else {
      zoomLayerEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${relScale.toFixed(5)})`;
    }
  }

  $effect(() => {
    const z = reader.zoom;
    if (z <= 1.01 && (panX !== 0 || panY !== 0)) {
      panX = 0;
      panY = 0;
    }
    if (!isGesturing) {
      // Re-rasterize SVG at true native vector resolution once zoom settles
      settledZoom = z;
      applyTransformDom(z, panX, panY);
    }
  });

  // Reset pan (and landscape scroll) when the page changes
  let lastTrackedPage = 0;
  $effect(() => {
    const p = reader.page;
    if (lastTrackedPage !== 0 && p !== lastTrackedPage) {
      panX = 0;
      panY = 0;
      applyTransformDom(reader.zoom, 0, 0);
      if (centerSlotEl) centerSlotEl.scrollTop = 0;
    }
    lastTrackedPage = p;
  });

  function resetView() {
    smoothTransform = true;
    panX = 0;
    panY = 0;
    reader.resetZoom();
    applyTransformDom(1, 0, 0);
    setTimeout(() => {
      smoothTransform = false;
    }, 185);
    reader.showToast('Масштаб 100%');
  }

  function onStageDblClick(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a')) return;
    if (Math.abs(reader.zoom - 1) > 0.02 || Math.abs(panX) > 2 || Math.abs(panY) > 2) {
      reader.closeAyah();
      resetView();
    }
  }

  // ---- Native Touch Gestures (mobile + desktop touchscreen: 1-finger RTL swipe, 2-finger pinch-zoom in, 1-finger pan when zoomed, double-tap) ----
  let touchMode: 'none' | 'swipe' | 'pan' | 'pinch' = 'none';
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let touchLastX = 0;
  let touchLastY = 0;
  let touchPinchStartDist = 0;
  let touchPinchStartZoom = 1;
  let touchLiveZoom = 1;
  let touchLivePanX = 0;
  let touchLivePanY = 0;
  let lastTapAt = 0;
  let sawTouchEvent = false;
  const activeTouchPointers = new Map<number, { x: number; y: number }>();

  function onViewportTouchStart(e: TouchEvent) {
    sawTouchEvent = true;
    neighborsReady = true;
    if (reader.activeAyah || reader.paletteOpen || reader.settingsOpen || reader.sidebarOpen) {
      touchMode = 'none';
      return;
    }
    if (e.touches.length === 2) {
      if (isPhone) {
        touchMode = 'none';
        return;
      }
      e.preventDefault();
      touchMode = 'pinch';
      isGesturing = true;
      smoothTransform = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchPinchStartDist = Math.max(20, Math.hypot(dx, dy));
      touchPinchStartZoom = reader.zoom;
      touchLiveZoom = reader.zoom;
      touchLivePanX = panX;
      touchLivePanY = panY;
      touchLastX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      touchLastY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchLastX = t.clientX;
      touchLastY = t.clientY;
      touchStartTime = Date.now();
      touchLiveZoom = reader.zoom;
      touchLivePanX = panX;
      touchLivePanY = panY;
      touchMode = !isPhone && reader.zoom > 1.02 ? 'pan' : 'swipe';
    }
  }

  function onViewportTouchMove(e: TouchEvent) {
    if (touchMode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const nextZoom = Math.max(1.0, Math.min(3.0, touchPinchStartZoom * (dist / touchPinchStartDist)));
      const [nx, ny] = clampPan(
        touchLivePanX + (midX - touchLastX),
        touchLivePanY + (midY - touchLastY),
        nextZoom
      );
      touchLiveZoom = nextZoom;
      touchLivePanX = nx;
      touchLivePanY = ny;
      touchLastX = midX;
      touchLastY = midY;
      applyTransformDom(touchLiveZoom, touchLivePanX, touchLivePanY);
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];

    if (touchMode === 'pan') {
      e.preventDefault();
      isGesturing = true;
      smoothTransform = false;
      const [nx, ny] = clampPan(
        touchLivePanX + (t.clientX - touchLastX),
        touchLivePanY + (t.clientY - touchLastY),
        touchLiveZoom
      );
      touchLivePanX = nx;
      touchLivePanY = ny;
      touchLastX = t.clientX;
      touchLastY = t.clientY;
      applyTransformDom(touchLiveZoom, touchLivePanX, touchLivePanY);
    } else if (touchMode === 'swipe') {
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      const swipeRatio = isPhoneLandscape ? 1.55 : 1.15;
      const swipeMinDx = isPhoneLandscape ? 16 : 8;
      if (Math.abs(dx) > swipeMinDx && Math.abs(dx) > Math.abs(dy) * swipeRatio) {
        e.preventDefault();
        isGesturing = true;
        smoothTransform = false;
        const blocked = (dx > 0 && !canNext) || (dx < 0 && !canPrev);
        const effDx = blocked ? dx * 0.22 : dx;
        if (carouselEl && isMobile) {
          carouselEl.style.transition = 'none';
          carouselEl.style.transform = `translate3d(calc(-33.3333% + ${effDx.toFixed(1)}px), 0, 0)`;
        } else {
          applyTransformDom(1, effDx * 0.6, 0);
        }
      }
    }
  }

  let pageSwipeSettling = false;

  function settlePageCarousel(targetPercent: string, durationMs: number, onDone?: () => void) {
    if (!carouselEl) {
      onDone?.();
      return;
    }
    const el = carouselEl;
    pageSwipeSettling = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      el.removeEventListener('transitionend', onEnd);
      if (onDone) onDone();
      requestAnimationFrame(() => {
        el.style.transition = 'none';
        el.style.transform = 'translate3d(-33.3333%, 0, 0)';
        pageSwipeSettling = false;
      });
    };
    const onEnd = (ev: TransitionEvent) => {
      if (ev.target === el && ev.propertyName === 'transform') finish();
    };
    el.addEventListener('transitionend', onEnd);
    el.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    el.style.transform = `translate3d(${targetPercent}, 0, 0)`;
    setTimeout(finish, durationMs + 40);
  }

  function finishTouchEnd(dx: number, dy: number, remainingCount: number) {
    if (touchMode === 'pinch') {
      if (remainingCount < 2) {
        const clamped = Math.max(1.0, touchLiveZoom);
        const finalZ = Math.abs(clamped - 1) < 0.04 ? 1 : Number(clamped.toFixed(3));
        const [fx, fy] = clampPan(touchLivePanX, touchLivePanY, finalZ);
        panX = fx;
        panY = fy;
        reader.setZoom(finalZ);
        isGesturing = false;
        applyTransformDom(finalZ, fx, fy);
        touchMode = 'none';
      }
      return;
    }

    if (touchMode === 'pan') {
      panX = touchLivePanX;
      panY = touchLivePanY;
      isGesturing = false;
      applyTransformDom(touchLiveZoom, panX, panY);
      touchMode = 'none';
      return;
    }

    if (touchMode === 'swipe') {
      const dt = Math.max(1, Date.now() - touchStartTime);
      const velocity = Math.abs(dx) / dt;
      const shouldTurn =
        isGesturing &&
        !pageSwipeSettling &&
        Math.abs(dx) > Math.abs(dy) * 1.15 &&
        (Math.abs(dx) > 48 || (Math.abs(dx) > 22 && velocity > 0.35));

      isGesturing = false;
      touchMode = 'none';

      if (shouldTurn) {
        const dir = dx > 0 ? 'right' : 'left';
        const canTurn = dir === 'right' ? canNext : canPrev;
        if (canTurn) {
          if (carouselEl && isMobile) {
            const dur = velocity > 0.75 ? 165 : velocity > 0.35 ? 195 : 230;
            settlePageCarousel(dir === 'right' ? '0%' : '-66.6667%', dur, () => {
              if (dir === 'right') reader.nextPage(false);
              else reader.prevPage(false);
            });
          } else {
            if (dir === 'right') reader.nextPage(isSpread);
            else reader.prevPage(isSpread);
            applyTransformDom(1, 0, 0);
          }
          return;
        }
      } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 260) {
        const now = Date.now();
        if (now - lastTapAt < 300 && reader.zoom > 1.02) {
          resetView();
          lastTapAt = 0;
        } else {
          lastTapAt = now;
        }
      }

      if (carouselEl && isMobile) {
        settlePageCarousel('-33.3333%', 195);
      } else {
        smoothTransform = true;
        applyTransformDom(reader.zoom, panX, panY);
        setTimeout(() => {
          smoothTransform = false;
        }, 185);
      }
    }
  }

  function onViewportTouchEnd(e: TouchEvent) {
    const t = e.changedTouches[0];
    const dx = t ? t.clientX - touchStartX : 0;
    const dy = t ? t.clientY - touchStartY : 0;
    finishTouchEnd(dx, dy, e.touches.length);
  }

  // Fallback for Linux WebKitGTK touchscreens that emit PointerEvent(pointerType='touch') without TouchEvent
  function onViewportPointerDown(e: PointerEvent) {
    if (e.pointerType !== 'touch' || sawTouchEvent) return;
    neighborsReady = true;
    if (reader.activeAyah || reader.paletteOpen || reader.settingsOpen || reader.sidebarOpen) {
      activeTouchPointers.clear();
      touchMode = 'none';
      return;
    }
    activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouchPointers.size === 2) {
      const pts = Array.from(activeTouchPointers.values());
      touchMode = 'pinch';
      isGesturing = true;
      smoothTransform = false;
      touchPinchStartDist = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      touchPinchStartZoom = reader.zoom;
      touchLiveZoom = reader.zoom;
      touchLivePanX = panX;
      touchLivePanY = panY;
      touchLastX = (pts[0].x + pts[1].x) / 2;
      touchLastY = (pts[0].y + pts[1].y) / 2;
    } else if (activeTouchPointers.size === 1) {
      touchStartX = e.clientX;
      touchStartY = e.clientY;
      touchLastX = e.clientX;
      touchLastY = e.clientY;
      touchStartTime = Date.now();
      touchLiveZoom = reader.zoom;
      touchLivePanX = panX;
      touchLivePanY = panY;
      touchMode = !isPhone && reader.zoom > 1.02 ? 'pan' : 'swipe';
    }
  }

  function onViewportPointerMove(e: PointerEvent) {
    if (e.pointerType !== 'touch' || sawTouchEvent || !activeTouchPointers.has(e.pointerId)) return;
    activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (touchMode === 'pinch' && activeTouchPointers.size === 2) {
      const pts = Array.from(activeTouchPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(1.0, Math.min(3.0, touchPinchStartZoom * (dist / touchPinchStartDist)));
      const [nx, ny] = clampPan(
        touchLivePanX + (midX - touchLastX),
        touchLivePanY + (midY - touchLastY),
        nextZoom
      );
      touchLiveZoom = nextZoom;
      touchLivePanX = nx;
      touchLivePanY = ny;
      touchLastX = midX;
      touchLastY = midY;
      applyTransformDom(touchLiveZoom, touchLivePanX, touchLivePanY);
      return;
    }

    if (activeTouchPointers.size !== 1) return;
    if (touchMode === 'pan') {
      isGesturing = true;
      smoothTransform = false;
      const [nx, ny] = clampPan(
        touchLivePanX + (e.clientX - touchLastX),
        touchLivePanY + (e.clientY - touchLastY),
        touchLiveZoom
      );
      touchLivePanX = nx;
      touchLivePanY = ny;
      touchLastX = e.clientX;
      touchLastY = e.clientY;
      applyTransformDom(touchLiveZoom, touchLivePanX, touchLivePanY);
    } else if (touchMode === 'swipe') {
      const dx = e.clientX - touchStartX;
      const dy = e.clientY - touchStartY;
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        isGesturing = true;
        smoothTransform = false;
        const blocked = (dx > 0 && !canNext) || (dx < 0 && !canPrev);
        const effDx = blocked ? dx * 0.22 : dx;
        if (carouselEl && isMobile) {
          carouselEl.style.transition = 'none';
          carouselEl.style.transform = `translate3d(calc(-33.3333% + ${effDx.toFixed(1)}px), 0, 0)`;
        } else {
          applyTransformDom(1, effDx * 0.6, 0);
        }
      }
    }
  }

  function onViewportPointerUp(e: PointerEvent) {
    if (e.pointerType !== 'touch' || sawTouchEvent || !activeTouchPointers.has(e.pointerId)) return;
    activeTouchPointers.delete(e.pointerId);
    finishTouchEnd(e.clientX - touchStartX, e.clientY - touchStartY, activeTouchPointers.size);
  }

  const allAyahs = $derived(() => {
    if (!pages)
      return [] as { key: string; s: number; a: number; j: number; h: number; text: string; page: number }[];
    const flat: { key: string; s: number; a: number; j: number; h: number; text: string; page: number }[] = [];
    for (let p = 0; p < pages.length; p++) {
      for (const v of pages[p]) {
        flat.push({ key: `${v.s}:${v.a}`, s: v.s, a: v.a, j: v.j, h: v.h, text: v.t, page: p + 1 });
      }
    }
    return flat;
  });

  function getNeighborAyah(delta: -1 | 1): { s: number; a: number; text: string; page: number } | null {
    if (!reader.activeAyah) return null;
    const flat = allAyahs();
    if (flat.length === 0) return null;
    const key = `${reader.activeAyah.s}:${reader.activeAyah.a}`;
    const idx = flat.findIndex((x) => x.key === key);
    if (idx < 0) return null;
    const target = flat[idx + delta];
    return target ? { s: target.s, a: target.a, text: target.text, page: target.page } : null;
  }

  function stepSelectedAyah(delta: -1 | 1, openModal: boolean) {
    const flat = allAyahs();
    if (flat.length === 0) return;

    const { right: visRight, left: visLeft } = reader.getSpreadFor(isSpread);
    const pausedOnVisiblePage =
      audioPlayer.active &&
      audioPlayer.current !== null &&
      (audioPlayer.current.page === visRight || audioPlayer.current.page === visLeft);

    const currentKey = openModal
      ? reader.activeAyah
        ? `${reader.activeAyah.s}:${reader.activeAyah.a}`
        : null
      : audioPlayer.playing && audioPlayer.currentKey
        ? audioPlayer.currentKey
        : reader.selectedAyahKey ?? (pausedOnVisiblePage ? audioPlayer.currentKey : null);

    let nextIdx: number;
    if (!currentKey) {
      const firstOnPage = flat.findIndex((x) => x.page === visRight);
      nextIdx = firstOnPage >= 0 ? firstOnPage : 0;
    } else {
      const idx = flat.findIndex((x) => x.key === currentKey);
      nextIdx = Math.max(0, Math.min(flat.length - 1, idx + delta));
    }

    const target = flat[nextIdx];
    if (!target) return;

    reader.selectedAyahKey = target.key;

    // Always turn to the exact page of the target ayah when crossing a page boundary
    if (target.page !== reader.page) {
      reader.goToPage(target.page);
    }

    if (openModal) {
      reader.openAyah({
        s: target.s,
        a: target.a,
        text: target.text,
        page: target.page,
      });
    }

    // Follow along with audio ONLY while actively playing (never auto-resume when paused!)
    if (audioPlayer.playing && meta) {
      audioPlayer.jumpToAyah(flat, meta, target.s, target.a);
    }
  }

  onMount(() => {
    const updateWidth = () => {
      windowWidth = window.innerWidth;
      windowHeight = window.innerHeight;
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);

    reader.init();
    loadCoreData()
      .then((d) => {
        meta = d.meta;
        pages = d.pages;
      })
      .catch((err) => {
        loadError = err instanceof Error ? err.message : 'Ошибка загрузки данных';
      });

    // Zero-glitch GPU pinch-to-zoom & pan engine
    let pinchBaseZoom = 1;
    let liveZoom = 1;
    let livePanX = 0;
    let livePanY = 0;
    let rafId = 0;
    let wheelIdleTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleFrame = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          applyTransformDom(liveZoom, livePanX, livePanY);
        });
      }
    };

    const finishGesture = () => {
      if (wheelIdleTimer) {
        clearTimeout(wheelIdleTimer);
        wheelIdleTimer = null;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const snappedZoom = Math.abs(liveZoom - 1) < 0.04 ? 1 : liveZoom;
      const [cx, cy] = clampPan(livePanX, livePanY, snappedZoom);

      panX = cx;
      panY = cy;
      isGesturing = false;
      reader.setZoom(snappedZoom);
      applyTransformDom(snappedZoom, cx, cy);
    };

    // Two-finger horizontal touchpad swipe (strictly 1 gesture = 1 page turn, ignores momentum tail)
    let swipeAcc = 0;
    let swipeLocked = false;
    let swipeLockedAt = 0;
    let lastSwipeAbsX = 0;
    let swipeIdleTimer: ReturnType<typeof setTimeout> | null = null;

    const onWheel = (e: WheelEvent) => {
      // 1. Ctrl+Wheel zoom
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (!isGesturing) {
          isGesturing = true;
          smoothTransform = false;
          liveZoom = reader.zoom;
          livePanX = panX;
          livePanY = panY;
        }
        const factor = Math.exp(-e.deltaY * 0.0065);
        liveZoom = Math.max(1.0, Math.min(2.4, liveZoom * factor));
        const [cx, cy] = clampPan(livePanX, livePanY, liveZoom);
        livePanX = cx;
        livePanY = cy;
        scheduleFrame();

        if (wheelIdleTimer) clearTimeout(wheelIdleTimer);
        wheelIdleTimer = setTimeout(finishGesture, 140);
        return;
      }

      if (reader.activeAyah || reader.paletteOpen || reader.settingsOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.left-dock')) return;

      // Pan while zoomed in
      if (reader.zoom > 1.02) {
        e.preventDefault();
        if (!isGesturing) {
          isGesturing = true;
          smoothTransform = false;
          liveZoom = reader.zoom;
          livePanX = panX;
          livePanY = panY;
        }
        const mult = e.deltaMode === 1 ? 24 : 1.15;
        const [nx, ny] = clampPan(
          livePanX - e.deltaX * mult,
          livePanY - e.deltaY * mult,
          liveZoom
        );
        livePanX = nx;
        livePanY = ny;
        scheduleFrame();

        if (wheelIdleTimer) clearTimeout(wheelIdleTimer);
        wheelIdleTimer = setTimeout(finishGesture, 120);
        return;
      }

      // 3. At 100% zoom: two-finger horizontal swipe turns pages cleanly (ignores inertia tail)
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      if (absX > absY * 1.25 && absX > 2) {
        e.preventDefault();
        const now = Date.now();

        if (swipeIdleTimer) clearTimeout(swipeIdleTimer);
        swipeIdleTimer = setTimeout(() => {
          swipeAcc = 0;
          swipeLocked = false;
          lastSwipeAbsX = 0;
        }, 160);

        // Unlock early only if the user starts a fresh deliberate flick (clear acceleration)
        if (swipeLocked) {
          if (now - swipeLockedAt > 240 && absX > lastSwipeAbsX + 10 && absX > 14) {
            swipeLocked = false;
            swipeAcc = 0;
          } else {
            lastSwipeAbsX = absX;
            return;
          }
        }

        lastSwipeAbsX = absX;
        swipeAcc += e.deltaX;

        if (Math.abs(swipeAcc) >= 65) {
          if (swipeAcc > 0) {
            reader.prevPage(isSpread);
          } else {
            reader.nextPage(isSpread);
          }
          swipeAcc = 0;
          swipeLocked = true;
          swipeLockedAt = now;
        }
      }
    };

    const blockGesture = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('gesturestart', blockGesture, { passive: false });
    window.addEventListener('gesturechange', blockGesture, { passive: false });
    window.addEventListener('gestureend', blockGesture, { passive: false });

    // Native Linux Wayland/GTK touchpad pinch + live DMS theme updates
    let unlistenPinch: (() => void) | null = null;
    let unlistenDms: (() => void) | null = null;
    if ('__TAURI_INTERNALS__' in window) {
      listen<string>('dms-theme-changed', (e) => {
        if (typeof e.payload === 'string') {
          reader.updateDmsFromRaw(e.payload);
        }
      })
        .then((fn) => {
          unlistenDms = fn;
        })
        .catch(() => {});

      listen<{ phase: 'begin' | 'update' | 'end'; scale: number }>('mushaf-pinch', (e) => {
        const { phase, scale } = e.payload;
        if (phase === 'begin') {
          isGesturing = true;
          smoothTransform = false;
          pinchBaseZoom = reader.zoom;
          liveZoom = reader.zoom;
          livePanX = panX;
          livePanY = panY;
        } else if (phase === 'update') {
          if (!isGesturing) {
            isGesturing = true;
            smoothTransform = false;
            pinchBaseZoom = reader.zoom;
            livePanX = panX;
            livePanY = panY;
          }
          if (Number.isFinite(scale) && scale > 0) {
            liveZoom = Math.max(1.0, Math.min(2.4, pinchBaseZoom * scale));
            const [cx, cy] = clampPan(livePanX, livePanY, liveZoom);
            livePanX = cx;
            livePanY = cy;
            scheduleFrame();
          }
        } else {
          finishGesture();
        }
      })
        .then((fn) => {
          unlistenPinch = fn;
        })
        .catch(() => {});
    }

    let lastKeyNavAt = 0;

    const onKeydown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      // Layout-independent shortcuts via physical key code
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        hideTooltip(false);
        const next = !reader.paletteOpen;
        if (next) {
          reader.settingsOpen = false;
          reader.sidebarOpen = false;
        }
        reader.paletteOpen = next;
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=') {
          e.preventDefault();
          smoothTransform = true;
          reader.zoomIn();
          setTimeout(() => (smoothTransform = false), 185);
          reader.showToast(`Масштаб ${Math.round(reader.zoom * 100)}%`);
          return;
        }
        if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_') {
          e.preventDefault();
          smoothTransform = true;
          reader.zoomOut();
          setTimeout(() => (smoothTransform = false), 185);
          reader.showToast(`Масштаб ${Math.round(reader.zoom * 100)}%`);
          return;
        }
        if (e.code === 'Digit0' || e.code === 'Numpad0') {
          e.preventDefault();
          resetView();
          return;
        }
      }

      if (e.key === 'Escape') {
        hideTooltip(false);
        if (reader.paletteOpen) {
          reader.paletteOpen = false;
        } else if (reader.settingsOpen) {
          reader.settingsOpen = false;
        } else if (reader.activeAyah) {
          reader.closeAyah();
        } else if (reader.selectedAyahKey) {
          reader.selectedAyahKey = null;
        } else if (reader.sidebarOpen) {
          reader.sidebarOpen = false;
        }
        return;
      }

      if (inInput || reader.paletteOpen) return;

      // Inside Ayah modal: RTL — Left/Right switch ayahs, Up/Down smoothly scroll modal content
      if (reader.activeAyah) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepSelectedAyah(1, true);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepSelectedAyah(-1, true);
        } else if (
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp' ||
          e.key === 'PageDown' ||
          e.key === 'PageUp'
        ) {
          e.preventDefault();
          const slot = document.querySelector<HTMLElement>('.ayah-slot.is-current');
          if (slot) {
            const step =
              e.key === 'PageDown' || e.key === 'PageUp'
                ? Math.round(slot.clientHeight * 0.78)
                : 130;
            const delta = e.key === 'ArrowDown' || e.key === 'PageDown' ? step : -step;
            slot.scrollBy({ top: delta, behavior: 'smooth' });
          }
        } else if (e.code === 'Space') {
          e.preventDefault();
          if (meta) {
            audioPlayer.playAyah(
              allAyahs(),
              meta,
              reader.activeAyah.s,
              reader.activeAyah.a
            );
          }
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        stepSelectedAyah(1, false);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stepSelectedAyah(-1, false);
      } else if (e.key === 'Enter' && reader.selectedAyahKey) {
        e.preventDefault();
        const item = allAyahs().find((x) => x.key === reader.selectedAyahKey);
        if (item) {
          reader.openAyah({ s: item.s, a: item.a, text: item.text, page: item.page });
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (reader.selectedAyahKey && meta) {
          const item = allAyahs().find((x) => x.key === reader.selectedAyahKey);
          if (item) {
            if (audioPlayer.active && audioPlayer.currentKey === item.key) {
              audioPlayer.togglePlay();
            } else {
              audioPlayer.playAyah(allAyahs(), meta, item.s, item.a);
            }
          }
        } else if (audioPlayer.active) {
          audioPlayer.togglePlay();
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageDown') {
        e.preventDefault();
        if (e.repeat && performance.now() - e.timeStamp > 45) return;
        reader.nextPage(isSpread);
      } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
        e.preventDefault();
        if (e.repeat && performance.now() - e.timeStamp > 45) return;
        reader.prevPage(isSpread);
      } else if (e.code === 'Digit0' || e.code === 'Numpad0') {
        e.preventDefault();
        resetView();
      } else if (e.code === 'Slash') {
        e.preventDefault();
        reader.settingsOpen = false;
        reader.sidebarOpen = false;
        reader.paletteOpen = true;
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        reader.toggleSidebar();
      }
    };

    window.addEventListener('keydown', onKeydown);
    return () => {
      window.removeEventListener('resize', updateWidth);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('gesturestart', blockGesture);
      window.removeEventListener('gesturechange', blockGesture);
      window.removeEventListener('gestureend', blockGesture);
      window.removeEventListener('keydown', onKeydown);
      if (unlistenPinch) unlistenPinch();
      if (unlistenDms) unlistenDms();
      if (rafId) cancelAnimationFrame(rafId);
      if (wheelIdleTimer) clearTimeout(wheelIdleTimer);
    };
  });

  const visiblePages = $derived(() => reader.getSpreadFor(isSpread));
  const renderedPages = visiblePages;
  let neighborsReady = $state(true);

  const headerInfo = $derived(() => {
    if (!meta || !pages) {
      return {
        title: 'Мусхаф',
        meaning: '',
        juz: null as number | null,
        right: null as number | null,
        left: null as number | null,
      };
    }
    const { right, left } = visiblePages();
    const versesList = [
      ...getPageVerses(pages, right),
      ...(left ? getPageVerses(pages, left) : []),
    ];
    const seen = new Set<number>();
    const visibleSurahs = [];
    for (const v of versesList) {
      if (!seen.has(v.s)) {
        seen.add(v.s);
        const s = meta.surahs[v.s - 1];
        if (s) visibleSurahs.push(s);
      }
    }
    const firstVerse = versesList[0];
    const title =
      visibleSurahs.length > 0
        ? visibleSurahs.map((s) => s.nameRu).join(', ')
        : 'Мусхаф';
    const meaning = visibleSurahs.length === 1 ? visibleSurahs[0].meaningRu : '';
    return {
      title,
      meaning,
      juz: firstVerse ? firstVerse.j : null,
      right,
      left,
    };
  });

  const canPrev = $derived(visiblePages().right > 1);
  const canNext = $derived((visiblePages().left ?? visiblePages().right) < 604);
</script>

<div class="shell" class:phone={isPhone} class:phone-landscape={isPhoneLandscape}>
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <header
    class="topbar"
    onclick={(e) => {
      if (reader.settingsOpen && !(e.target as HTMLElement | null)?.closest('button')) {
        reader.settingsOpen = false;
      }
    }}
  >
    <div class="topbar-left">
      <button
        type="button"
        class="chrome-btn"
        class:active={reader.sidebarOpen}
        onclick={() => reader.toggleSidebar()}
        use:tooltip={{
          text: reader.sidebarOpen ? 'Скрыть панель' : 'Содержание',
          shortcut: 'B',
          side: 'bottom',
        }}
        aria-label={reader.sidebarOpen ? 'Скрыть панель' : 'Открыть содержание'}
      >
        <Icon name="sidebar" size={17} />
      </button>

      {#if meta && pages}
        {@const h = headerInfo()}
        <div class="topbar-meta">
          <h1 class="topbar-title"><AnimatedText text={h.title} /></h1>
          {#if h.right !== null}
            <span class="topbar-sub">
              {#if h.meaning}<AnimatedText text={h.meaning} /><span class="sub-sep">·</span>{/if}{#if h.juz !== null}<span class="sub-lbl">джуз</span><AnimatedNumber value={h.juz} /><span class="sub-sep">·</span>{/if}<span class="sub-lbl">стр.</span><AnimatedNumber value={h.right} />{#if h.left !== null}<span class="sub-dash">–</span><AnimatedNumber value={h.left} />{/if}
            </span>
          {/if}
        </div>
      {/if}
    </div>

    <div class="topbar-right">
      <AudioPlayer />

      <button
        type="button"
        class="chrome-btn"
        class:active={reader.settingsOpen}
        data-settings-root
        onclick={() => {
          const next = !reader.settingsOpen;
          if (next) {
            reader.paletteOpen = false;
            reader.sidebarOpen = false;
          }
          reader.settingsOpen = next;
        }}
        use:tooltip={{ text: 'Настройки', side: 'bottom' }}
        aria-label="Настройки"
        aria-expanded={reader.settingsOpen}
      >
        <Icon name="settings" size={16} />
      </button>
    </div>
  </header>

  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    class="sidebar-scrim"
    class:open={reader.sidebarOpen}
    onclick={(e) => {
      e.stopPropagation();
      reader.sidebarOpen = false;
    }}
  ></div>

  <aside class="left-dock" class:expanded={reader.sidebarOpen} aria-label="Навигация">
    {#if meta && pages}
      <Sidebar
        {meta}
        {pages}
        onPlaySurah={(surahId) => {
          if (meta) audioPlayer.playSurah(allAyahs(), meta, surahId);
        }}
        onPlayJuz={(juzId) => {
          if (meta) audioPlayer.playJuz(allAyahs(), meta, juzId);
        }}
        onPlayHizb={(hizbId) => {
          if (meta) audioPlayer.playHizb(allAyahs(), meta, hizbId);
        }}
      />
    {/if}
    <div class="dock-edge" aria-hidden="true">
      <svg class="fillet fillet-top" width="11" height="11" viewBox="0 0 11 11">
        <path d="M 0 0 L 11 0 A 10 10 0 0 0 1 10 L 0 11 Z" fill="var(--surface)" />
      </svg>
      <svg class="fillet fillet-bottom" width="11" height="11" viewBox="0 0 11 11">
        <path d="M 0 11 L 11 11 A 10 10 0 0 1 1 1 L 0 0 Z" fill="var(--surface)" />
      </svg>
    </div>
  </aside>

  <SettingsPopover {meta} onResetView={resetView} />

  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <main
    class="stage"
    onclick={(e) => {
      if (reader.sidebarOpen) reader.sidebarOpen = false;
      const target = e.target as Element | null;
      if (reader.selectedAyahKey && !target?.closest('path.ayahPolygon, button')) {
        reader.selectedAyahKey = null;
      }
    }}
  >
    {#if loadError}
      <div class="status-box">{loadError}</div>
    {:else if !meta || !pages}
      <div class="status-box">Загрузка Мусхафа…</div>
    {:else}
      <div class="reader-row">
        <button
          type="button"
          class="nav-arrow nav-left"
          disabled={!canNext}
          onclick={() => reader.nextPage(isSpread)}
          use:tooltip={{ text: 'Следующая страница', shortcut: '←', side: 'right' }}
          aria-label="Следующая страница"
        >
          <Icon name="chevron-left" size={18} />
        </button>

        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          bind:this={viewportEl}
          class="book-viewport"
          ondblclick={onStageDblClick}
          ontouchstart={onViewportTouchStart}
          ontouchmove={onViewportTouchMove}
          ontouchend={onViewportTouchEnd}
          ontouchcancel={onViewportTouchEnd}
          onpointerdown={onViewportPointerDown}
          onpointermove={onViewportPointerMove}
          onpointerup={onViewportPointerUp}
          onpointercancel={onViewportPointerUp}
        >
          <div
            bind:this={zoomLayerEl}
            class="zoom-layer"
            class:gesturing={isGesturing}
            class:smooth={smoothTransform}
            style={`--page-zoom: ${settledZoom}`}
          >
            {#if isSpread && renderedPages().left}
              {@const rPage = renderedPages().right}
              {@const lPage = renderedPages().left!}
              <div class="spread">
                <div class="page-slot">
                  <MushafPage
                    pageNumber={lPage}
                    verses={getPageVerses(pages, lPage)}
                    nextPageFirstVerse={lPage < 604 ? getPageVerses(pages, lPage + 1)[0] ?? null : null}
                    allPages={pages}
                    surahs={meta.surahs}
                    side="left"
                  />
                </div>
                <div class="page-slot">
                  <MushafPage
                    pageNumber={rPage}
                    verses={getPageVerses(pages, rPage)}
                    nextPageFirstVerse={rPage < 604 ? getPageVerses(pages, rPage + 1)[0] ?? null : null}
                    allPages={pages}
                    surahs={meta.surahs}
                    side="right"
                  />
                </div>
              </div>
            {:else if isMobile}
              {@const curPage = renderedPages().right}
              <div class="single-wrap">
                <div bind:this={carouselEl} class="single-carousel" class:gesturing={isGesturing || pageSwipeSettling}>
                  <!-- Left slot (RTL next page: curPage + 1) -->
                  <div class="carousel-slot">
                    {#if neighborsReady && curPage < 604}
                      <MushafPage
                        pageNumber={curPage + 1}
                        verses={getPageVerses(pages, curPage + 1)}
                        nextPageFirstVerse={curPage + 1 < 604 ? getPageVerses(pages, curPage + 2)[0] ?? null : null}
                        surahs={meta.surahs}
                        side="single"
                      />
                    {/if}
                  </div>
                  <!-- Center slot (current page) -->
                  <div bind:this={centerSlotEl} class="carousel-slot">
                    <MushafPage
                      pageNumber={curPage}
                      verses={getPageVerses(pages, curPage)}
                      nextPageFirstVerse={curPage < 604 ? getPageVerses(pages, curPage + 1)[0] ?? null : null}
                      allPages={pages}
                      surahs={meta.surahs}
                      side="single"
                    />
                  </div>
                  <!-- Right slot (RTL previous page: curPage - 1) -->
                  <div class="carousel-slot">
                    {#if neighborsReady && curPage > 1}
                      <MushafPage
                        pageNumber={curPage - 1}
                        verses={getPageVerses(pages, curPage - 1)}
                        nextPageFirstVerse={getPageVerses(pages, curPage)[0] ?? null}
                        surahs={meta.surahs}
                        side="single"
                      />
                    {/if}
                  </div>
                </div>
              </div>
            {:else}
              {@const curPage = renderedPages().right}
              <div class="single-wrap">
                <MushafPage
                  pageNumber={curPage}
                  verses={getPageVerses(pages, curPage)}
                  nextPageFirstVerse={curPage < 604 ? getPageVerses(pages, curPage + 1)[0] ?? null : null}
                  allPages={pages}
                  surahs={meta.surahs}
                  side="single"
                />
              </div>
            {/if}
          </div>
        </div>

        <button
          type="button"
          class="nav-arrow nav-right"
          disabled={!canPrev}
          onclick={() => reader.prevPage(isSpread)}
          use:tooltip={{ text: 'Предыдущая страница', shortcut: '→', side: 'left' }}
          aria-label="Предыдущая страница"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
    {/if}
  </main>

  {#if meta && pages}
    <AyahPanel
      {meta}
      {getNeighborAyah}
      onStepAyah={(d) => stepSelectedAyah(d, true)}
      onPlayAyah={(s, a) => {
        if (meta) audioPlayer.playAyah(allAyahs(), meta, s, a);
      }}
    />
    <CommandPalette {meta} {pages} />
  {/if}

  {#if reader.toast}
    <div class="toast" role="status" aria-live="polite">{reader.toast}</div>
  {/if}
</div>

<style>
  .shell {
    position: relative;
    width: 100%;
    height: 100%;
    background: var(--surface);
    overflow: hidden;
  }

  .topbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: var(--topbar-h);
    z-index: 60;
    background: var(--surface);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px 0 11px;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .topbar-meta {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
    overflow: hidden;
  }

  .topbar-title {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
    letter-spacing: -0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .topbar-sub {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 12px;
    line-height: 1.2;
    color: var(--text-2);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sub-sep {
    opacity: 0.65;
    padding: 0 2px;
  }

  .sub-lbl {
    margin-right: 1px;
  }

  .sub-dash {
    margin: 0 1px;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .chrome-btn {
    width: 34px;
    height: 34px;
    border-radius: var(--r-control);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .chrome-btn:hover {
    background: var(--hover);
    color: var(--text);
  }

  .chrome-btn.active {
    background: var(--accent-bg);
    color: var(--accent);
  }

  /* Unified GPU-accelerated liquid sidebar: pure translate3d (100% smooth in WebKitGTK, 185ms) */
  .left-dock {
    position: fixed;
    top: var(--topbar-h);
    left: 0;
    bottom: 0;
    width: var(--sidebar-w);
    z-index: 50;
    background: var(--surface);
    transform: translate3d(-296px, 0, 0);
    pointer-events: none;
    transition: transform var(--dur-panel) var(--ease-out);
    will-change: transform;
  }

  .left-dock.expanded {
    transform: translate3d(0, 0, 0);
    pointer-events: auto;
  }

  /* Leading border + top/bottom 10px concave rounded fillets locked to the right edge of .left-dock */
  .dock-edge {
    position: absolute;
    top: 0;
    right: -1px;
    bottom: 8px;
    width: 1px;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--dur-scrim) var(--ease-out);
  }

  .left-dock.expanded .dock-edge {
    opacity: 1;
  }

  .dock-hairline {
    position: absolute;
    top: 10px;
    bottom: 10px;
    left: 0;
    width: 1px;
    background: var(--edge-subtle);
  }

  .fillet {
    position: absolute;
    left: 0;
    display: block;
    overflow: visible;
  }

  .fillet-top {
    top: 0;
  }

  .fillet-bottom {
    bottom: 0;
  }

  .stage {
    position: absolute;
    top: var(--topbar-h);
    left: var(--rail-w);
    right: 8px;
    bottom: 8px;
    background: var(--canvas);
    border: none;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    padding: 0;
    overflow: hidden;
  }

  .reader-row {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .nav-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 10;
    width: 38px;
    height: 44%;
    min-height: 120px;
    background: transparent;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
    opacity: 0.28;
    transition: color 140ms var(--ease-out), opacity 140ms var(--ease-out), transform 140ms var(--ease-out);
  }

  .nav-arrow.nav-left {
    left: 0;
    justify-content: flex-start;
    padding-left: 5px;
  }

  .nav-arrow.nav-right {
    right: 0;
    justify-content: flex-end;
    padding-right: 5px;
  }

  .nav-arrow:hover:not(:disabled) {
    background: transparent;
    color: var(--text);
    opacity: 0.9;
  }

  .nav-arrow:active:not(:disabled) {
    transform: translateY(-50%) scale(0.92);
  }

  .nav-arrow:disabled {
    opacity: 0.08;
    cursor: default;
  }

  .book-viewport {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    container-type: size;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    touch-action: none;
  }

  .zoom-layer {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    transform-origin: center center;
  }

  .zoom-layer.gesturing,
  .zoom-layer.smooth {
    will-change: transform;
  }

  .zoom-layer.smooth {
    transition: transform 180ms var(--ease-out);
  }

  /* Medina Mushaf page proportions (0.645 / 1.29) for balanced symmetric margins around 345:550 text */
  .spread {
    display: flex;
    align-items: stretch;
    flex-shrink: 0;
    width: calc(min(calc(100cqi - 24px), calc((100cqb - 20px) * 1.29)) * var(--page-zoom, 1));
    height: calc(min(calc(100cqb - 20px), calc((100cqi - 24px) / 1.29)) * var(--page-zoom, 1));
    border-radius: 8px;
    box-shadow: var(--mushaf-shadow);
  }

  .page-slot {
    flex: 1 1 50%;
    min-width: 0;
    height: 100%;
  }

  .single-wrap {
    flex-shrink: 0;
    width: calc(min(calc(100cqi - 24px), calc((100cqb - 20px) * 0.645)) * var(--page-zoom, 1));
    height: calc(min(calc(100cqb - 20px), calc((100cqi - 24px) / 0.645)) * var(--page-zoom, 1));
    overflow: hidden;
  }

  .single-carousel {
    display: flex;
    width: 300%;
    height: 100%;
    transform: translate3d(-33.3333%, 0, 0);
  }

  .single-carousel.gesturing {
    will-change: transform;
    backface-visibility: hidden;
  }

  .carousel-slot {
    flex: 0 0 33.3333%;
    width: 33.3333%;
    height: 100%;
    min-width: 0;
  }

  .status-box {
    margin: auto;
    font-size: 14px;
    color: var(--text-2);
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    z-index: 100;
    padding: 7px 13px;
    border-radius: 8px;
    background: var(--tooltip-bg);
    color: var(--tooltip-fg);
    font-size: 12.5px;
    font-weight: 500;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2);
    pointer-events: none;
    animation: toast-in 120ms var(--ease-out);
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translate3d(-50%, 6px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(-50%, 0, 0);
    }
  }
  .sidebar-scrim {
    display: none;
  }

  /* Mobile layout (<= 720px OR Android phone in portrait/landscape) */
  @media (max-width: 720px) {
    .topbar {
      height: 52px;
      padding: 0 8px;
    }

    .topbar-left {
      gap: 6px;
    }

    .topbar-meta {
      flex-direction: column;
      gap: 1px;
    }

    .topbar-title {
      font-size: 14px;
      line-height: 1.2;
    }

    .topbar-sub {
      font-size: 11px;
      line-height: 1.15;
    }

    .chrome-btn {
      width: 42px;
      height: 42px;
      border-radius: 10px;
    }

    .stage {
      top: 52px;
      left: 0;
      right: 0;
      bottom: 0;
      border: none;
      border-radius: 0;
      background: var(--mushaf-paper);
    }

    /* Swipe replaces side arrow buttons on touchscreens, giving full edge-to-edge page width */
    .nav-arrow {
      display: none;
    }

    .single-wrap {
      width: 100cqi;
      height: 100cqb;
      background: var(--mushaf-paper);
    }

    .carousel-slot {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }

    .carousel-slot > :global(*) {
      width: min(100%, calc(100cqb * 0.58));
      height: min(100%, calc(100cqi / 0.58));
      box-shadow: none;
    }

    .left-dock {
      top: 52px;
      width: min(84vw, 320px);
      transform: translate3d(-100%, 0, 0);
      backface-visibility: hidden;
    }

    .dock-edge {
      bottom: 0;
    }

    .fillet-bottom {
      display: none;
    }

    .sidebar-scrim {
      display: block;
      position: fixed;
      top: 52px;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 45;
      background: var(--scrim);
      opacity: 0;
      pointer-events: none;
      transition: opacity var(--dur-scrim) var(--ease-out);
      will-change: opacity;
      backface-visibility: hidden;
    }

    .sidebar-scrim.open {
      opacity: 1;
      pointer-events: auto;
    }

    .toast {
      bottom: 24px;
      font-size: 13px;
      padding: 8px 14px;
    }
  }

  /* Phone landscape: full edge-to-edge page width with smooth native vertical scrolling */
  .shell.phone-landscape {
    --sidebar-w: min(56vw, 320px);
  }

  .shell.phone-landscape .topbar {
    height: 46px;
    padding: 0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));
  }

  .shell.phone-landscape .chrome-btn {
    width: 38px;
    height: 38px;
    border-radius: 9px;
  }

  .shell.phone-landscape .stage {
    top: 46px;
    left: 0;
    right: 0;
    bottom: 0;
    border: none;
    border-radius: 0;
    background: var(--mushaf-paper);
  }

  .shell.phone-landscape .nav-arrow {
    display: none;
  }

  .shell.phone-landscape .book-viewport {
    touch-action: pan-y;
  }

  .shell.phone-landscape .single-wrap {
    width: 100cqi;
    height: 100cqb;
    background: var(--mushaf-paper);
  }

  .shell.phone-landscape .carousel-slot {
    display: flex;
    align-items: flex-start;
    justify-content: center;
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    padding: 0 max(8px, env(safe-area-inset-right)) 24px max(8px, env(safe-area-inset-left));
  }

  .shell.phone-landscape .carousel-slot > :global(*) {
    width: 100%;
    height: auto;
    aspect-ratio: 0.68;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    flex-shrink: 0;
  }

  .shell.phone-landscape .left-dock {
    top: 46px;
    width: var(--sidebar-w);
    transform: translate3d(-100%, 0, 0);
    backface-visibility: hidden;
  }

  .shell.phone-landscape .left-dock.expanded {
    transform: translate3d(0, 0, 0);
    pointer-events: auto;
  }

  .shell.phone-landscape .dock-edge {
    bottom: 0;
  }

  .shell.phone-landscape .fillet-bottom {
    display: none;
  }

  .shell.phone-landscape .sidebar-scrim {
    display: block;
    position: fixed;
    top: 46px;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 45;
    background: var(--scrim);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--dur-scrim) var(--ease-out);
  }

  .shell.phone-landscape .sidebar-scrim.open {
    opacity: 1;
    pointer-events: auto;
  }
</style>
