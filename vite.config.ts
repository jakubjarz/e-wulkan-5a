import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const basePath = env.VITE_BASE_PATH || '/e-wulkan-5a/';

  return {
    base: basePath,
    resolve: {
      tsconfigPaths: true,
    },
    optimizeDeps: {
      include: ['three'],
    },
    server: {
      port: 5173,
      strictPort: true,
      forwardConsole: {
        unhandledErrors: true,
        logLevels: ['error', 'warn'],
      },
    },
    build: {
      target: 'es2022',
      sourcemap: false,
      assetsInlineLimit: 4096,
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'three-engine',
                test: /node_modules[\\/]three/,
                priority: 20,
              },
              {
                name: 'fonts-vendor',
                test: /node_modules[\\/]@fontsource/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
  };
});
