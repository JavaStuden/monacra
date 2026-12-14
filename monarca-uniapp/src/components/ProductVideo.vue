<template>
  <view class="video-preview">
    <button v-if="collapsed" class="video-reopen" :aria-label="text('إظهار معاينة الفيديو', 'Show video preview')" @click.stop="collapsed = false">
      <view class="play-triangle" /><text>{{ text('فيديو', 'Video') }}</text>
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
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  direction: ltr;
}
.video-preview .video-card {
  position: relative;
  display: block;
  width: clamp(66px, 19vw, 86px);
  height: clamp(118px, 33.8vw, 153px);
  border-radius: 13px;
  border: 1.5px solid rgba(255, 250, 244, 0.86);
  background: #362821;
  overflow: hidden;
  box-shadow: 0 8px 22px rgba(27, 16, 12, 0.28);
  transition: transform 180ms ease, box-shadow 180ms ease;
}
.video-preview .video-card:active {
  transform: scale(0.97);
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
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: #fffaf4;
  white-space: nowrap;
}
.video-label {
  height: 40px;
  padding-top: 12px;
  background: linear-gradient(transparent, rgba(24, 15, 11, 0.88));
}
.play-triangle {
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 4.5px 0 4.5px 7.5px;
  border-color: transparent transparent transparent currentColor;
  flex-shrink: 0;
}
.video-preview .video-dismiss {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 38px;
  height: 38px;
  display: flex;
  justify-content: center;
  align-items: center;
}
.video-dismiss text {
  width: 22px;
  height: 22px;
  line-height: 20px;
  text-align: center;
  border-radius: 50%;
  background: rgba(24, 18, 14, 0.84);
  border: 1px solid rgba(255, 250, 244, 0.34);
  color: #fffaf4;
  font-size: 17px;
}
.video-preview .video-reopen {
  min-height: 38px;
  padding: 6px 13px;
  background: rgba(34, 24, 18, 0.88);
  border: 1px solid rgba(255, 250, 244, 0.28);
  border-radius: 999px;
  box-shadow: 0 6px 16px rgba(24, 15, 11, 0.24);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}
</style>
