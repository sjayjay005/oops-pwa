import { describe, expect, it } from 'vitest';
import { gifsFrom } from './fines.service';

function gif(over: Record<string, unknown> = {}): unknown {
  return { id: 'g1', title: 'Shrug', preview: 'p.gif', url: 'u.gif', ...over };
}

describe('gifsFrom', () => {
  it('reads the gifs out of the proxy payload', () => {
    const out = gifsFrom({ gifs: [gif(), gif({ id: 'g2' })] });
    expect(out).toHaveLength(2);
    expect(out[0]?.id).toBe('g1');
  });

  it('is empty for anything that is not a payload', () => {
    for (const bad of [null, undefined, 'gifs', 42, [], {}]) {
      expect(gifsFrom(bad)).toEqual([]);
    }
  });

  it('is empty when gifs is present but not a list', () => {
    expect(gifsFrom({ gifs: 'none' })).toEqual([]);
    expect(gifsFrom({ gifs: null })).toEqual([]);
  });

  it('drops entries missing any field the template renders', () => {
    for (const field of ['id', 'title', 'preview', 'url']) {
      const broken = gif();
      delete (broken as Record<string, unknown>)[field];
      expect(gifsFrom({ gifs: [broken] })).toEqual([]);
    }
  });

  it('drops entries whose fields are the wrong type', () => {
    expect(gifsFrom({ gifs: [gif({ url: 42 })] })).toEqual([]);
    expect(gifsFrom({ gifs: [gif({ id: null })] })).toEqual([]);
  });

  it('keeps the good ones when only some are broken', () => {
    const out = gifsFrom({ gifs: [gif({ id: 'ok' }), gif({ url: 7 })] });
    expect(out).toHaveLength(1);
    expect(out[0]?.id).toBe('ok');
  });
});
