import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  devToolbar: { enabled: false },
  vite: {
    server: {
      fs: {
        allow: [
          ".",
          fileURLToPath(new URL("../skills/mach/board/", import.meta.url)),
          fileURLToPath(new URL("../docs/", import.meta.url)),
        ],
      },
    },
  },
});
