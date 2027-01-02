<script lang="ts">
  interface Props {
    text: string;
  }

  let { text }: Props = $props();
</script>

<span class="anim-text-wrap">
  {#key text}
    <span class="anim-text-inner">{text}</span>
  {/key}
</span>

<style>
  .anim-text-wrap {
    display: inline-block;
    overflow: hidden;
    vertical-align: bottom;
    max-width: 100%;
  }

  .anim-text-inner {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    animation: anim-text-in 190ms cubic-bezier(0.19, 1, 0.22, 1) both;
  }

  @keyframes anim-text-in {
    from {
      opacity: 0;
      transform: translate3d(0, 48%, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }
</style>
