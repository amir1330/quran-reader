<script lang="ts">
  export type IconName =
    | 'sidebar'
    | 'search'
    | 'settings'
    | 'sun'
    | 'moon'
    | 'immersive'
    | 'exit-immersive'
    | 'chevron-left'
    | 'chevron-right'
    | 'star'
    | 'star-filled'
    | 'copy'
    | 'check'
    | 'close'
    | 'book'
    | 'play'
    | 'pause'
    | 'skip-prev'
    | 'skip-next'
    | 'repeat';

  interface Props {
    name: IconName;
    size?: number;
  }

  let { name, size = 18 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.65"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if name === 'sidebar'}
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <line x1="9" y1="4" x2="9" y2="20" />
  {:else if name === 'search'}
    <circle cx="11" cy="11" r="6.5" />
    <line x1="16" y1="16" x2="20.5" y2="20.5" />
  {:else if name === 'settings'}
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  {:else if name === 'sun'}
    <circle cx="12" cy="12" r="4" />
    <line x1="12" y1="2.5" x2="12" y2="5" />
    <line x1="12" y1="19" x2="12" y2="21.5" />
    <line x1="4.9" y1="4.9" x2="6.7" y2="6.7" />
    <line x1="17.3" y1="17.3" x2="19.1" y2="19.1" />
    <line x1="2.5" y1="12" x2="5" y2="12" />
    <line x1="19" y1="12" x2="21.5" y2="12" />
    <line x1="4.9" y1="19.1" x2="6.7" y2="17.3" />
    <line x1="17.3" y1="6.7" x2="19.1" y2="4.9" />
  {:else if name === 'moon'}
    <path d="M20.2 14.4A8.2 8.2 0 0 1 9.6 3.8a8.2 8.2 0 1 0 10.6 10.6Z" />
  {:else if name === 'immersive'}
    <polyline points="15 4 20 4 20 9" />
    <polyline points="9 20 4 20 4 15" />
    <line x1="20" y1="4" x2="14" y2="10" />
    <line x1="4" y1="20" x2="10" y2="14" />
  {:else if name === 'exit-immersive'}
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="20" y2="4" />
    <line x1="4" y1="20" x2="10" y2="14" />
  {:else if name === 'chevron-left'}
    <polyline points="15 6 9 12 15 18" />
  {:else if name === 'chevron-right'}
    <polyline points="9 6 15 12 9 18" />
  {:else if name === 'star'}
    <polygon points="12 3.5 14.7 9 20.8 9.9 16.4 14.1 17.4 20.2 12 17.3 6.6 20.2 7.6 14.1 3.2 9.9 9.3 9 12 3.5" />
  {:else if name === 'star-filled'}
    <polygon
      points="12 3.5 14.7 9 20.8 9.9 16.4 14.1 17.4 20.2 12 17.3 6.6 20.2 7.6 14.1 3.2 9.9 9.3 9 12 3.5"
      fill="currentColor"
    />
  {:else if name === 'copy'}
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5h9.5A1.5 1.5 0 0 1 15 4v1" />
  {:else if name === 'check'}
    <polyline points="5 12.5 9.5 17 19 7.5" />
  {:else if name === 'close'}
    <line x1="6" y1="6" x2="18" y2="18" />
    <line x1="18" y1="6" x2="6" y2="18" />
  {:else if name === 'book'}
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22.5Z" />
    <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2.5Z" />
  {:else if name === 'play'}
    <polygon points="7.5 5 19.5 12 7.5 19 7.5 5" fill="currentColor" stroke="none" />
  {:else if name === 'pause'}
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
  {:else if name === 'skip-prev'}
    <polygon points="17.5 6 8.5 12 17.5 18 17.5 6" fill="currentColor" stroke="none" />
    <rect x="6" y="6" width="2" height="12" rx="0.8" fill="currentColor" stroke="none" />
  {:else if name === 'skip-next'}
    <polygon points="6.5 6 15.5 12 6.5 18 6.5 6" fill="currentColor" stroke="none" />
    <rect x="16" y="6" width="2" height="12" rx="0.8" fill="currentColor" stroke="none" />
  {:else if name === 'repeat'}
    <polyline points="17 2.5 20.5 6 17 9.5" />
    <path d="M4 11V9a3 3 0 0 1 3-3h13.5" />
    <polyline points="7 21.5 3.5 18 7 14.5" />
    <path d="M20 13v2a3 3 0 0 1-3 3H3.5" />
  {/if}
</svg>
