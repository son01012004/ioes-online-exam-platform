import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
	plugins: [react()],
	resolve: {
		alias: [
			{ find: '@/types', replacement: resolve(__dirname, 'src/foundation/types') },
			{ find: '@/contexts', replacement: resolve(__dirname, 'src/foundation/contexts') },
			{ find: '@/store', replacement: resolve(__dirname, 'src/foundation/store') },
			{ find: '@', replacement: resolve(__dirname, 'src') },
			{ find: '@/foundation', replacement: resolve(__dirname, 'src/foundation') },
			{ find: '@/shared', replacement: resolve(__dirname, 'src/shared') },
			{ find: '@/features', replacement: resolve(__dirname, 'src/features') },
			{ find: '@/pages', replacement: resolve(__dirname, 'src/pages') },
			{ find: '@/widgets', replacement: resolve(__dirname, 'src/widgets') },
			{ find: '@/data', replacement: resolve(__dirname, 'src/data') },
		],
	},
	test: {
		environment: 'jsdom',
		globals: true,
		setupFiles: ['./src/setupTests.ts'],
		include: ['src/**/*.{test,spec}.{ts,tsx}'],
	},
})
