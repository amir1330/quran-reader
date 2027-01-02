<script lang="ts">
  interface Props {
    value: number;
  }

  let { value }: Props = $props();

  interface DigitSlot {
    place: number;
    digit: number;
    prev: number | null;
    dir: 1 | -1;
    gen: number;
  }

  let prevValue: number | null = null;
  let prevByPlace = new Map<number, { digit: number; gen: number; dir: 1 | -1 }>();

  const slots = $derived.by<DigitSlot[]>(() => {
    const rounded = Math.max(0, Math.round(value));
    const str = String(rounded);
    const len = str.length;
    const overallDir: 1 | -1 = prevValue === null || rounded >= prevValue ? 1 : -1;

    const nextMap = new Map<number, { digit: number; gen: number; dir: 1 | -1 }>();
    const out: DigitSlot[] = [];

    for (let idx = 0; idx < len; idx++) {
      const place = len - 1 - idx;
      const digit = Number(str[idx]);
      const old = prevByPlace.get(place);

      if (prevValue === null) {
        nextMap.set(place, { digit, gen: 0, dir: 1 });
        out.push({ place, digit, prev: null, dir: 1, gen: 0 });
      } else if (old && old.digit !== digit) {
        const gen = old.gen + 1;
        nextMap.set(place, { digit, gen, dir: overallDir });
        out.push({ place, digit, prev: old.digit, dir: overallDir, gen });
      } else if (!old) {
        // Newly appeared higher-order digit (e.g. 9 -> 10)
        nextMap.set(place, { digit, gen: 1, dir: overallDir });
        out.push({ place, digit, prev: null, dir: overallDir, gen: 1 });
      } else {
        nextMap.set(place, old);
        out.push({ place, digit, prev: null, dir: old.dir, gen: old.gen });
      }
    }

    prevValue = rounded;
    prevByPlace = nextMap;
    return out;
  });
</script>

<span class="anim-num" aria-label={String(Math.max(0, Math.round(value)))}>
  {#each slots as slot (slot.place)}
    <span class="digit-slot" aria-hidden="true">
      {#key slot.gen}
        {#if slot.prev !== null}
          <span
            class="digit-prev"
            class:up={slot.dir === 1}
            class:down={slot.dir === -1}
          >{slot.prev}</span>
        {/if}
        <span
          class="digit-curr"
          class:anim-up={slot.gen > 0 && slot.dir === 1}
          class:anim-down={slot.gen > 0 && slot.dir === -1}
        >{slot.digit}</span>
      {/key}
    </span>
  {/each}
</span>

<style>
  .anim-num {
    display: inline;
    font-variant-numeric: tabular-nums;
  }

  /* overflow: clip clips rolling digits without altering inline-block text baseline */
  .digit-slot {
    position: relative;
    display: inline-block;
    overflow: clip;
    vertical-align: baseline;
    line-height: inherit;
  }

  /* At rest (and the instant animation ends), digit-curr has transform: none on exact native baseline */
  .digit-curr {
    display: inline-block;
    line-height: inherit;
  }

  .digit-curr.anim-up {
    animation: digit-in-up 180ms cubic-bezier(0.19, 1, 0.22, 1) both;
  }

  .digit-curr.anim-down {
    animation: digit-in-down 180ms cubic-bezier(0.19, 1, 0.22, 1) both;
  }

  .digit-prev {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    line-height: inherit;
    pointer-events: none;
    user-select: none;
  }

  .digit-prev.up {
    animation: digit-out-up 180ms cubic-bezier(0.19, 1, 0.22, 1) forwards;
  }

  .digit-prev.down {
    animation: digit-out-down 180ms cubic-bezier(0.19, 1, 0.22, 1) forwards;
  }

  @keyframes digit-in-up {
    from {
      transform: translate3d(0, 85%, 0);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }

  @keyframes digit-in-down {
    from {
      transform: translate3d(0, -85%, 0);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }

  @keyframes digit-out-up {
    from {
      transform: translate3d(0, 0, 0);
      opacity: 1;
    }
    to {
      transform: translate3d(0, -85%, 0);
      opacity: 0;
    }
  }

  @keyframes digit-out-down {
    from {
      transform: translate3d(0, 0, 0);
      opacity: 1;
    }
    to {
      transform: translate3d(0, 85%, 0);
      opacity: 0;
    }
  }
</style>
