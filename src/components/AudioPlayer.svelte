<script lang="ts">
  import { audioPlayer } from '../lib/audio.svelte';
  import { tooltip } from '../lib/tooltip';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import Icon from './Icon.svelte';

  function onSeekSurah(e: MouseEvent) {
    const bar = e.currentTarget as HTMLElement;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    audioPlayer.seekSurah((e.clientX - rect.left) / rect.width);
  }
</script>

<!-- Minimal in-topbar audio pill: zero page shift, zero ayah overlap, shows full surah progress -->
{#if audioPlayer.active && audioPlayer.current}
  <div class="audio-pill" role="region" aria-label="Аудиоплеер">
    <button
      type="button"
      class="pill-btn"
      onclick={() => audioPlayer.prev()}
      use:tooltip={{ text: 'Предыдущий аят', side: 'bottom' }}
      aria-label="Предыдущий аят"
    >
      <Icon name="skip-prev" size={13} />
    </button>

    <button
      type="button"
      class="pill-play"
      onclick={() => audioPlayer.togglePlay()}
      aria-label={audioPlayer.playing ? 'Пауза' : 'Воспроизвести'}
    >
      {#key audioPlayer.playing}
        <span class="play-glyph">
          <Icon name={audioPlayer.playing ? 'pause' : 'play'} size={12} />
        </span>
      {/key}
    </button>

    <button
      type="button"
      class="pill-btn"
      onclick={() => audioPlayer.next()}
      use:tooltip={{ text: 'Следующий аят', side: 'bottom' }}
      aria-label="Следующий аят"
    >
      <Icon name="skip-next" size={13} />
    </button>

    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div
      class="surah-seek"
      onclick={onSeekSurah}
      title={audioPlayer.scope.kind === 'juz'
        ? `Перемотать по джузу ${audioPlayer.scope.id}`
        : audioPlayer.scope.kind === 'hizb'
          ? `Перемотать по хизбу ${audioPlayer.scope.id}`
          : 'Перемотать по суре'}
    >
      <div class="seek-track">
        <div
          class="seek-fill"
          class:loading={audioPlayer.loading}
          style={`width: ${(audioPlayer.surahProgress * 100).toFixed(2)}%`}
        ></div>
      </div>
    </div>

    <span class="ayah-counter" class:err={Boolean(audioPlayer.error)}>
      {#if audioPlayer.error}
        Ошибка
      {:else if audioPlayer.scope.kind === 'juz'}
        Дж.<AnimatedNumber value={audioPlayer.scope.id} /> · <AnimatedNumber value={audioPlayer.scopePos} />/<AnimatedNumber value={audioPlayer.scopeTotal} />
      {:else if audioPlayer.scope.kind === 'hizb'}
        Хз.<AnimatedNumber value={audioPlayer.scope.id} /> · <AnimatedNumber value={audioPlayer.scopePos} />/<AnimatedNumber value={audioPlayer.scopeTotal} />
      {:else}
        <AnimatedNumber value={audioPlayer.current.a} />/<AnimatedNumber value={audioPlayer.current.surahVerses} />
      {/if}
    </span>

    <button
      type="button"
      class="pill-btn repeat-btn"
      class:active={audioPlayer.repeatMode !== 'off'}
      onclick={() => audioPlayer.cycleRepeat()}
      use:tooltip={{
        text:
          audioPlayer.repeatMode === 'ayah'
            ? 'Повтор аята'
            : audioPlayer.repeatMode === 'surah'
              ? audioPlayer.scope.kind === 'juz'
                ? 'Повтор джуза'
                : audioPlayer.scope.kind === 'hizb'
                  ? 'Повтор хизба'
                  : 'Повтор суры'
              : 'Повтор: выкл',
        side: 'bottom',
      }}
      aria-label="Режим повтора"
      aria-pressed={audioPlayer.repeatMode !== 'off'}
    >
      <Icon name="repeat" size={13} />
      {#if audioPlayer.repeatMode === 'ayah'}
        <span class="repeat-tag">1</span>
      {:else if audioPlayer.repeatMode === 'surah'}
        <span class="repeat-tag">
          {audioPlayer.scope.kind === 'juz' ? 'Д' : audioPlayer.scope.kind === 'hizb' ? 'Х' : 'С'}
        </span>
      {/if}
    </button>

    <button
      type="button"
      class="pill-btn close-btn"
      onclick={() => audioPlayer.stop()}
      use:tooltip={{ text: 'Остановить', side: 'bottom' }}
      aria-label="Закрыть плеер"
    >
      <Icon name="close" size={13} />
    </button>

    <span class="sep" aria-hidden="true"></span>
  </div>
{/if}

<style>
  .audio-pill {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: 34px;
    padding: 0 2px;
    background: transparent;
    animation: pill-in 180ms var(--ease-out);
    flex-shrink: 0;
  }

  .sep {
    width: 1px;
    height: 16px;
    background: var(--edge);
    margin: 0 4px 0 6px;
    opacity: 0.85;
  }

  @keyframes pill-in {
    from {
      opacity: 0;
      transform: scale(0.94);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  .pill-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .pill-btn:hover {
    background: var(--hover);
    color: var(--text);
  }

  .pill-btn.active {
    background: var(--accent-bg);
    color: var(--accent);
  }

  .repeat-btn {
    position: relative;
  }

  .repeat-tag {
    position: absolute;
    right: 1px;
    bottom: 0;
    font-size: 8px;
    font-weight: 700;
    line-height: 1;
    color: var(--accent);
  }

  .pill-btn:active {
    transform: scale(0.88);
  }

  .close-btn {
    transition: background-color 120ms var(--ease-out), color 120ms var(--ease-out), transform 200ms var(--ease-out);
  }

  .close-btn:hover {
    transform: rotate(90deg);
  }

  .close-btn:active {
    transform: rotate(90deg) scale(0.86);
  }

  .pill-play {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--accent-bg);
    color: var(--accent);
    margin: 0 1px;
    transition: transform 130ms var(--ease-out), background-color 130ms var(--ease-out);
  }

  .pill-play:active {
    transform: scale(0.86);
  }

  .play-glyph {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    animation: play-morph 200ms cubic-bezier(0.2, 1.15, 0.32, 1);
  }

  @keyframes play-morph {
    0% {
      opacity: 0;
      transform: scale(0.62) rotate(-18deg);
    }
    100% {
      opacity: 1;
      transform: scale(1) rotate(0deg);
    }
  }

  .surah-seek {
    width: 84px;
    padding: 10px 4px;
    cursor: pointer;
    display: flex;
    align-items: center;
  }

  .seek-track {
    width: 100%;
    height: 3px;
    border-radius: 999px;
    background: var(--hover);
    overflow: hidden;
  }

  .seek-fill {
    width: 0%;
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
  }

  .seek-fill.loading {
    opacity: 0.45;
  }

  .ayah-counter {
    font-size: 11px;
    font-weight: 500;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
    padding: 0 4px 0 2px;
    white-space: nowrap;
  }

  .ayah-counter.err {
    color: #c43b3b;
  }

  @media (max-width: 720px) {
    .audio-pill {
      height: 34px;
      padding: 0 4px;
      gap: 1px;
    }

    .pill-btn,
    .pill-play {
      width: 28px;
      height: 28px;
    }

    .surah-seek {
      width: 52px;
      padding: 10px 3px;
    }

    .ayah-counter {
      font-size: 10.5px;
      padding: 0 2px;
    }
  }
</style>
