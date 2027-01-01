import { readdir } from "node:fs/promises"
import { default as path } from "node:path"

import { type Optional } from "@postfmly/types"

import { default as removeAttributes } from "@castlenine/vite-plugin-remove-attribute"
import { default as react } from "@vitejs/plugin-react"
import { type Rule, type Selector, type SelectorComponent } from "lightningcss"
import { type ConfigEnv, defineConfig, type UserConfig } from "vite"
import { ViteMinifyPlugin as minifyHtml } from "vite-plugin-minify"
import { VitePWA as pwa } from "vite-plugin-pwa"

import { EMPTY } from "./src/constants/shared.ts"

const RE_REACT = /node_modules[\\\/](?:react|react-dom)[\\\/]/v
const RE_VENDOR = /node_modules/v
const RE_CSS = /<link rel="stylesheet"[^>]*href="[^"]*mantine-(?:charts|dates)[^"]*\.css"[^>]*>/gv
const RE_API = /^\/api\//v
const RE_VERSION = /^\/version$/v

const BG_PRIMARY = "#001431" // --var(bg-primary)

export default defineConfig(
  ({ mode }: ConfigEnv): UserConfig => ({
    build: {
      cssMinify: "lightningcss",
      modulePreload: {
        resolveDependencies: (_: string, deps: string[], { hostType }: { hostType: "html" | "js" }): string[] =>
          hostType === "html"
            ? deps.filter((dep: string): boolean => !(dep.includes("mantine-charts") || dep.includes("mantine-dates")))
            : deps
      },
      rolldownOptions: {
        output: {
          postFooter: "/* ♡ ᓚᘏᗢ ♡ */",
          codeSplitting: {
            groups: [
              {
                name: "react",
                priority: 40,
                test: RE_REACT
              },
              {
                name: "mantine-charts",
                priority: 30,
                test: "@mantine/charts"
              },
              {
                name: "mantine-dates",
                priority: 30,
                test: "@mantine/dates"
              },
              {
                name: "mantine-core",
                priority: 25,
                test: "@mantine"
              },
              {
                name: "tabler",
                priority: 20,
                test: "@tabler/icons-react"
              },
              {
                name: "dicebear",
                priority: 20,
                test: "@dicebear"
              },
              {
                name: "vendor",
                priority: 10,
                test: RE_VENDOR
              }
            ]
          }
        }
      }
    },
    css: {
      transformer: "lightningcss",
      lightningcss: {
        visitor: {
          Rule: {
            style(rule: Extract<Rule, { type: "style" }>): Optional<Rule | Rule[]> {
              const hasLightComponent = (component: SelectorComponent): boolean => {
                if (
                  component.type === "attribute" &&
                  component.name === "data-mantine-color-scheme" &&
                  component.operation?.value === "light"
                ) {
                  return true
                }

                if ("selectors" in component && Array.isArray(component.selectors)) {
                  for (const nested of component.selectors) {
                    const matched = Array.isArray(nested) ? nested.some(hasLightComponent) : hasLightComponent(nested)

                    if (matched) {
                      return true
                    }
                  }
                }

                if ("selector" in component && Array.isArray(component.selector)) {
                  return component.selector.some(hasLightComponent)
                }

                return false
              }

              const remainingSelectors = rule.value.selectors.filter(
                (selector: Selector): boolean => !selector.some(hasLightComponent)
              )

              if (remainingSelectors.length === 0) {
                return []
              }

              if (remainingSelectors.length !== rule.value.selectors.length) {
                return {
                  ...rule,
                  value: {
                    ...rule.value,
                    selectors: remainingSelectors
                  }
                }
              }

              return undefined
            }
          }
        }
      }
    },
    plugins: [
      minifyHtml({
        keepClosingSlash: true,
        removeComments: true
      }),
      react(),
      mode === "production"
        ? removeAttributes({
            attributes: ["data-testid"]
          })
        : null,
      pwa({
        registerType: "autoUpdate",
        manifest: {
          background_color: BG_PRIMARY,
          description: "Track your sobriety streaks and milestones.",
          name: "Sober Tracker",
          short_name: "Sober Tracker",
          theme_color: BG_PRIMARY,
          icons: [
            {
              sizes: "64x64",
              src: "pwa-64x64.png",
              type: "image/png"
            },
            {
              sizes: "192x192",
              src: "pwa-192x192.png",
              type: "image/png"
            },
            {
              sizes: "512x512",
              src: "pwa-512x512.png",
              type: "image/png"
            },
            {
              purpose: "maskable",
              sizes: "512x512",
              src: "maskable-icon-512x512.png",
              type: "image/png"
            }
          ]
        },
        workbox: {
          navigateFallbackDenylist: [RE_API, RE_VERSION],
          runtimeCaching: [
            {
              handler: "NetworkOnly",
              urlPattern: ({ url }: { url: URL }): boolean => RE_API.test(url.pathname) || RE_VERSION.test(url.pathname)
            }
          ]
        }
      }),
      {
        enforce: "post",
        name: "mantine-css",
        transformIndexHtml: (html: string): string => html.replace(RE_CSS, EMPTY)
      },
      {
        enforce: "post",
        name: "footer",
        async closeBundle(): Promise<void> {
          const dist = "dist"

          const files = await readdir(dist, { recursive: true })

          const tasks = files
            .filter((f: string): boolean => f.endsWith(".css") || f.endsWith(".html"))
            .map(async (f: string): Promise<void> => {
              const filePath = path.join(dist, f)

              const file = Bun.file(filePath)

              if (file.size > 0) {
                const cat = "♡ ᓚᘏᗢ ♡"

                const content = await file.text()

                const HTML_COMMENT = `<!-- ${cat} -->`
                const JS_COMMENT = `/* ${cat} */`

                await Bun.write(
                  filePath,
                  `${content}${content.endsWith("\n") ? EMPTY : "\n"}${f.endsWith(".html") ? HTML_COMMENT : JS_COMMENT}`
                )
              }
            })

          await Promise.all(tasks)
        }
      }
    ]
  })
)
