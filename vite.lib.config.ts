import {cpSync} from 'node:fs';
import {resolve} from 'node:path';

import react from '@vitejs/plugin-react';
import {defineConfig, type Plugin} from 'vite';

import {isExternal, packageAliases, packageInfo} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;
const {entries, externals} = packageInfo(ROOT);

/**
 * 폴백 글꼴 폴더(`src/assets/fonts/`: 글꼴 · OFL.txt · NOTICE.md)를 `dist-lib/fonts/` 로 그대로 복사한다. 라이브러리
 * 모드의 Vite 는 가져온 자산을 JS 에 base64 로 넣으므로 라이브러리 코드는 글꼴을 가져오지 않고 주소를 prop 으로
 * 받는다(docs/guides/publishing.md "폴백 글꼴"). `npm run build:lib` 과 `npm run pack:check` 가 모두 이 설정으로
 * 빌드하므로 여기서 복사한다.
 */
function copyFonts(): Plugin {
  return {
    name: 'cvp-copy-fonts',
    apply: 'build',
    closeBundle() {
      cpSync(resolve(ROOT, 'src/assets/fonts'), resolve(ROOT, 'dist-lib/fonts'), {
        recursive: true,
      });
    },
  };
}

/**
 * npm 라이브러리(src/)의 JS 빌드. 결과는 dist-lib/ 이고 scripts/build-lib.mjs 가 CSS · 타입 선언을 더한다.
 * dependencies · peerDependencies 는 묶지 않는다(소비자의 번들러가 하나로 모은다).
 */
export default defineConfig({
  plugins: [react(), copyFonts()],
  resolve: {alias: packageAliases(ROOT)},
  worker: {format: 'es'},
  build: {
    outDir: 'dist-lib',
    emptyOutDir: false,
    copyPublicDir: false,
    sourcemap: true,
    minify: false,
    target: 'es2022',
    lib: {entry: entries, formats: ['es']},
    rolldownOptions: {
      external: id => isExternal(id, externals),
      output: {chunkFileNames: 'chunks/[name]-[hash].js'},
    },
  },
});
