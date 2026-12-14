import { defineConfig } from 'vite';
import uni from '@dcloudio/vite-plugin-uni';
import { metaIosPlist } from './scripts/meta-ios-plist.mjs';

export default defineConfig({
  plugins: [(typeof uni === 'function' ? uni : uni.default)(), metaIosPlist()],
  server: { proxy: { '/api': { target: 'https://itsmonarca.com', changeOrigin: true } } }
});
