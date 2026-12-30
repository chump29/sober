import {
  Avatar,
  Card,
  colorsTuple,
  createTheme,
  type MantineThemeOverride,
  Modal,
  Notification,
  Paper,
  Progress,
  ProgressLabel,
  ProgressRoot,
  ProgressSection,
  RollingNumber,
  Slider,
  Switch,
  ThemeIcon,
  Title,
  Tooltip
} from "@mantine/core"
import { Notifications } from "@mantine/notifications"

const SECONDS_SEVEN_AND_HALF_IN_MS = 7500

const theme: MantineThemeOverride = createTheme({
  cursorType: "pointer",

  defaultRadius: "xl",

  fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",

  colors: {
    "accent-blue": colorsTuple("var(--accent-blue)"),
    "accent-cyan": colorsTuple("var(--accent-cyan)"),
    "accent-green": colorsTuple("var(--accent-green)"),
    "accent-orange": colorsTuple("var(--accent-orange)"),
    "accent-purple": colorsTuple("var(--accent-purple)"),
    "accent-red": colorsTuple("var(--accent-red)")
  },

  components: {
    Avatar: Avatar.extend({
      styles: {
        root: {
          cursor: "pointer"
        }
      }
    }),
    Card: Card.extend({
      defaultProps: {
        padding: "lg"
      }
    }),
    Modal: Modal.extend({
      defaultProps: {
        centered: true,
        size: "auto",
        withCloseButton: false,
        overlayProps: {
          backgroundOpacity: 0.75,
          blur: 8
        },
        styles: {
          content: {
            background: "var(--gradient-modal)",
            border: "1px solid var(--border-modal)",
            boxShadow: "var(--shadow-modal)"
          }
        },
        transitionProps: {
          duration: 250,
          timingFunction: "linear",
          transition: "scale"
        }
      }
    }),
    Notification: Notification.extend({
      defaultProps: {
        withBorder: true
      },
      styles: {
        icon: {
          "& svg": {
            strokeWidth: 2.2
          }
        },
        root: {
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--text-primary)",
          color: "var(--text-primary)"
        }
      }
    }),
    Notifications: Notifications.extend({
      defaultProps: {
        autoClose: SECONDS_SEVEN_AND_HALF_IN_MS
      }
    }),
    Paper: Paper.extend({
      defaultProps: {
        bd: "1px solid var(--border-default)",
        p: "md"
      },
      styles: {
        root: {
          backgroundColor: "var(--bg-panel)",
          boxShadow: "var(--shadow-paper)"
        }
      }
    }),
    Progress: Progress.extend({
      styles: {
        section: {
          borderRadius: 999,
          cursor: "pointer"
        }
      }
    }),
    ProgressLabel: ProgressLabel.extend({
      defaultProps: {
        c: "var(--text-dark)",
        fz: "xs"
      }
    }),
    ProgressRoot: ProgressRoot.extend({
      defaultProps: {
        bg: "var(--bg-fortnights)",
        size: "lg"
      }
    }),
    ProgressSection: ProgressSection.extend({
      defaultProps: {
        bg: "var(--gradient-stripes), var(--gradient-primary)"
      }
    }),
    RollingNumber: RollingNumber.extend({
      defaultProps: {
        animationDuration: 500
      }
    }),
    Slider: Slider.extend({
      defaultProps: {
        color: "var(--accent-cyan)",
        size: "xs"
      },
      styles: {
        label: {
          backgroundColor: "var(--bg-active)",
          border: "1px solid var(--text-primary)",
          color: "var(--text-secondary)",
          padding: "2px 8px"
        },
        root: {
          "--slider-track-bg": "var(--bg-active)"
        },
        thumb: {
          borderColor: "var(--accent-cyan)"
        },
        track: {
          backgroundColor: "var(--bg-active)"
        }
      }
    }),
    Switch: Switch.extend({
      defaultProps: {
        offLabel: "Off",
        onLabel: "On",
        size: "md"
      }
    }),
    ThemeIcon: ThemeIcon.extend({
      defaultProps: {
        c: "var(--text-secondary)",
        radius: 999,
        visibleFrom: "sm"
      }
    }),
    Title: Title.extend({
      defaultProps: {
        size: "clamp(1rem, 2vw, 1.25rem)"
      }
    }),
    Tooltip: Tooltip.extend({
      defaultProps: {
        arrowSize: 6,
        c: "var(--text-secondary)",
        color: "var(--bg-active)",
        events: { focus: true, hover: true, touch: true },
        multiline: true,
        w: { base: 260, sm: "auto" },
        withArrow: true
      },
      styles: {
        arrow: {
          border: "1px solid var(--text-primary)"
        },
        tooltip: {
          border: "1px solid var(--text-primary)"
        }
      }
    })
  },

  fontSizes: {
    lg: "1.125rem",
    md: "1rem",
    sm: "0.875rem",
    xl: "1.375rem",
    xs: "0.75rem",
    xxl: "1.625rem",
    xxs: "0.625rem"
  },

  headings: {
    fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    fontWeight: "700"
  },

  radius: {
    lg: "16px",
    md: "12px",
    sm: "8px",
    xl: "20px",
    xs: "4px"
  },

  shadows: {
    lg: "0 8px 32px oklch(0 0 0 / 24%)",
    md: "0 4px 18px oklch(0 0 0 / 16%)",
    sm: "0 2px 8px oklch(0 0 0 / 12%)"
  },

  spacing: {
    lg: "1.5rem",
    md: "1rem",
    sm: "0.75rem",
    xl: "2rem",
    xs: "0.5rem"
  }
})

export { theme }
