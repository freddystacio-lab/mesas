import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidReact } from "@void/react/plugin";

// Vitest no puede cargar el runtime de Workers que agrega voidPlugin().
// Los tests unitarios corren sin los plugins de Void.
const isVitest = process.env.VITEST === "true";

export default defineConfig({
  plugins: isVitest ? [] : [voidPlugin(), voidReact({ react: { compiler: true } })],
  lint: {
    options: { typeAware: true, typeCheck: true },
  },
  staged: {
    "*.{ts,tsx,js,json,md}": "vp check --fix",
  },
  test: {
    include: ["tests/**/*.test.ts", "shared/**/*.test.ts"],
  },
});
