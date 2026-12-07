import {readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {
  fromSidecar,
  parseAssDocument,
  rebakeDocument,
  serializeAssDocument,
  stripBakedCues,
} from '@cvprun/subtitle/core';

import {DEMO_SAMPLES} from '~/intake/samples';

const SAMPLES_DIR = join(__dirname, '..', '..', 'public', 'samples');
const read = (path: string) => readFileSync(join(SAMPLES_DIR, path), 'utf8');

describe('demo samples', () => {
  it.each(DEMO_SAMPLES.map(set => [set.id, set] as const))(
    '%s lists files that exist with the stated size',
    (_id, set) => {
      const bytes = set.files.reduce(
        (sum, path) => sum + statSync(join(SAMPLES_DIR, path)).size,
        0
      );
      expect(bytes).toBe(set.bytes);
      expect(statSync(join(SAMPLES_DIR, set.thumb)).isFile()).toBe(true);
    }
  );

  it('has unique ids', () => {
    const ids = DEMO_SAMPLES.map(set => set.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the samples under 4 MB in all', () => {
    const files = new Set(DEMO_SAMPLES.flatMap(set => [...set.files, set.thumb]));
    const bytes = [...files].reduce(
      (sum, path) => sum + statSync(join(SAMPLES_DIR, path)).size,
      0
    );
    expect(bytes).toBeLessThan(4_000_000);
  });

  it('bakes the shape file into the sample ASS', () => {
    // 도형 파일 없이 ASS 만 받은 플레이어에도 도형이 보이게, 견본 ASS 에는 구운 줄이 들어 있다.
    const text = read('test-pattern/test-pattern.ass');
    const tracks = fromSidecar(
      JSON.parse(read('test-pattern/test-pattern.shapes.json'))
    );
    expect(tracks).toHaveLength(1);
    const doc = parseAssDocument(text);
    const rebaked = rebakeDocument({...doc, cues: stripBakedCues(doc.cues)}, tracks);
    expect(serializeAssDocument(rebaked)).toBe(text);
  });
});
