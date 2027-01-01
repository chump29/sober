// @ts-expect-error: installed as-needed
// biome-ignore lint/correctness/noUndeclaredDependencies: installed as-needed
import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config"

const SIZE_APPLE = 180
const SIZE_MASKABLE = 512

const BG_PRIMARY = "#001431" // --var(bg-primary)

export default defineConfig({
  images: ["public/sober.svg"],
  headLinkOptions: {
    preset: "2023"
  },
  preset: {
    ...minimal2023Preset,
    apple: {
      resizeOptions: { background: BG_PRIMARY },
      sizes: [SIZE_APPLE]
    },
    maskable: {
      resizeOptions: { background: BG_PRIMARY },
      sizes: [SIZE_MASKABLE]
    }
  }
})
