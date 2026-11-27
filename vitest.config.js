import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['client/src/**/*.test.{js,jsx}', 'shared/**/*.test.js', 'server/**/*.test.js'],
    coverage: {
      include: ['client/src/engines/**/*.js', 'shared/**/*.js'],
      reporter: ['text', 'html'],
    },
  },
});
