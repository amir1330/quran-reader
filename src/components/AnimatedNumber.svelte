<script lang="ts">
  interface Props {
    value: number;
  }

  let { value }: Props = $props();

  const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  const chars = $derived.by(() => {
    const str = String(Math.max(0, Math.round(value)));
    const len = str.length;
    return Array.from(str, (ch, idx) => ({
      place: len - 1 - idx,
      digit: Number(ch),
    }));
  });
</script>

<span class="anim-num" aria-label={String(Math.max(0, Math.round(value)))}>
  {#each chars as item (item.place)}
    <span class="digit-slot" aria-hidden="true">
      <span class="digit-strut">{item.digit}</span>
      <span class="digit-window">
        <span
          class="digit-strip"
          style={`transform: translate3d(0, ${-item.digit * 10}%, 0)`}
        >
          {#each DIGITS as d (d)}
            <span class="digit">{d}</span>
          {/each}
        </span>
      </span>
    </span>
  {/each}
</span>

<style>
  .anim-num {
    display: inline;
    font-variant-numeric: tabular-nums;
  }

  /* Inline-block WITHOUT overflow:hidden preserves the exact native text baseline */
  .digit-slot {
    position: relative;
    display: inline-block;
    vertical-align: baseline;
    line-height: inherit;
  }

  .digit-strut {
    display: inline-block;
    visibility: hidden;
    line-height: inherit;
  }

  .digit-window {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  .digit-strip {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 1000%;
    transition: transform 190ms cubic-bezier(0.19, 1, 0.22, 1);
    will-change: transform;
  }

  .digit {
    flex: 1 0 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    line-height: 1;
  }
</style>
