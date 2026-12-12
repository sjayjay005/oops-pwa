import { defineConfig } from 'vitest/config';

// Stryker needs a test run it can drive itself, and Angular's unit-test builder
// does not expose one. These five specs are the pure logic -- no TestBed, no
// templates, no SCSS -- so plain Vitest runs them without the Angular compiler.
// Component specs stay with `npm test`, where the builder can compile them.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'projects/web/src/app/core/phone.spec.ts',
      'projects/web/src/app/core/buckets.spec.ts',
      'projects/web/src/app/core/seasons.spec.ts',
      'projects/web/src/app/core/function-error.spec.ts',
      'projects/web/src/app/core/gifs.spec.ts',
    ],
  },
});
