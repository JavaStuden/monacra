<template>
  <view class="video-preview">
    <button v-if="collapsed" class="video-reopen" @click.stop="$emit('open')">
      <view class="play-triangle" />{{ text('فيديو', 'Video') }}
    </button>
    <view v-show="!collapsed">
      <button class="video-card" :aria-label="text('مشاهدة فيديو المنتج', 'Watch product video')" @click.stop="$emit('open')">
        <image class="video-poster" :src="poster" mode="aspectFill" />
        <view class="muted-clip" :source="collapsed ? '' : src" :change:source="preview.setSource" />
        <view class="video-label"><view class="play-triangle" />{{ text('مشاهدة', 'Watch') }}</view>
      </button>
      <button class="video-dismiss" :aria-label="text('إخفاء المعاينة', 'Hide preview')" @click.stop="collapsed = true">
        <text>×</text>
      </button>
    </view>
  </view>
</template>

<script>
import { text } from '../i18n.js';

export default {
  props: { src: String, poster: String },
  emits: ['open'],
  data() { return { collapsed: false }; },
  methods: { text }
};
</script>

<script module="preview" lang="renderjs">
// Keep the muted clip inside the WebView so the whole button receives taps.
// Only the expanded player needs a native video surface.
export default {
  methods: {
    setSource(src) {
      this.$nextTick(() => {
        const host = this.$el?.querySelector('.muted-clip');
        if (!host) return;
        const old = host.querySelector('video');
        if (old) {
          old.pause();
          old.removeAttribute('src');
          old.load();
          old.remove();
        }
        if (!src || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
        const clip = document.createElement('video');
        clip.muted = true;
        clip.defaultMuted = true;
        clip.loop = true;
        clip.setAttribute('muted', '');
        clip.setAttribute('playsinline', '');
        clip.playsInline = true;
        clip.setAttribute('webkit-playsinline', '');
        clip.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;opacity:0';
        clip.onplaying = () => { clip.style.opacity = '1'; };
        clip.onerror = () => { clip.style.opacity = '0'; };
        host.appendChild(clip);
        clip.src = src;
        clip.play()?.catch(() => { /* The cover and play button remain usable. */ });
      });
    },
    teardown() {
      const old = this.$el?.querySelector('.muted-clip video');
      if (old) {
        old.pause();
        old.removeAttribute('src');
        old.load();
        old.remove();
      }
    }
  },
  beforeUnmount() {
    this.teardown();
  }
};
</script>

<style scoped>
.video-preview {
  position: absolute;
  z-index: 5;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  direction: ltr;
}
.video-preview .video-card {
  position: relative;
  display: block;
  width: clamp(72px, 21vw, 98px);
  height: clamp(128px, 37.33vw, 174px);
  border-radius: 12px;
  border: 1px solid #fff9;
  background: #44342c;
  overflow: hidden;
  box-shadow: 0 3px 12px #35261d38;
}
.video-poster, .muted-clip, .video-label {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.video-label, .video-preview .video-reopen {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: white;
}
.video-label {
  height: 42px;
  padding-top: 12px;
  background: linear-gradient(transparent, #1b100ce6);
}
.play-triangle {
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 5px 0 5px 8px;
  border-color: transparent transparent transparent currentColor;
}
.video-preview .video-dismiss {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 40px;
  height: 40px;
  display: flex;
  justify-content: center;
  align-items: center;
}
.video-dismiss text {
  width: 24px;
  height: 24px;
  line-height: 22px;
  text-align: center;
  border-radius: 50%;
  background: #231b16cc;
  color: white;
  font-size: 20px;
}
.video-preview .video-reopen {
  min-height: 42px;
  padding: 6px 14px;
  background: #2b1e18d9;
  border-radius: 24px;
}
</style>
