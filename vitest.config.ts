
import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Worker tests only; they run inside workerd with the bindings from cloudflare.config.ts.
export default defineConfig({
  plugins: [cloudflareTest({ config: './cloudflare.config.ts' })],
  test: { include: ['test/**/*.test.ts'] },
})
