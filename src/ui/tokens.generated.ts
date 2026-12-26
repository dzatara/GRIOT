// AUTO-GENERATED from design/tokens.json by scripts/gen-tokens.mjs.
// Do not edit by hand: change design/tokens.json and run `npm run tokens`.

export const tokens = {
  "version": "0.3.0",
  "color": {
    "light": {
      "bg": "#FAFAF9",
      "surface": "#FFFFFF",
      "text": "#1C1C1E",
      "textSecondary": "#6B6B70",
      "textTertiary": "#727278",
      "hairline": "#E5E5E3",
      "accent": "#3E63DD",
      "accentSoft": "#EEF1FC",
      "onAccent": "#FFFFFF",
      "recording": "#E5484D",
      "recordingSoft": "#FDEDEE",
      "scrim": "#0F0F10",
      "sheet": "#FFFFFF",
      "attention": "#B4720A",
      "attentionSoft": "#FDF2E0",
      "listening": "#66B8F5"
    },
    "dark": {
      "bg": "#0F0F10",
      "surface": "#1A1A1C",
      "text": "#F2F2F3",
      "textSecondary": "#A0A0A6",
      "textTertiary": "#8A8A92",
      "hairline": "#2A2A2D",
      "accent": "#7C97F5",
      "accentSoft": "#1B2140",
      "onAccent": "#0F0F10",
      "recording": "#F2686D",
      "recordingSoft": "#2A1618",
      "scrim": "#000000",
      "sheet": "#1A1A1C",
      "attention": "#F0B45E",
      "attentionSoft": "#2A2114",
      "listening": "#A8D8FF"
    }
  },
  "space": {
    "0": 0,
    "1": 4,
    "2": 8,
    "3": 12,
    "4": 16,
    "5": 24,
    "6": 32,
    "7": 48,
    "8": 64
  },
  "radius": {
    "sm": 8,
    "md": 14,
    "lg": 24,
    "sheet": 28,
    "pill": 999
  },
  "type": {
    "title": {
      "size": 28,
      "weight": "600",
      "lineHeight": 34,
      "letterSpacing": -0.4
    },
    "heading": {
      "size": 20,
      "weight": "600",
      "lineHeight": 26,
      "letterSpacing": -0.2
    },
    "body": {
      "size": 16,
      "weight": "400",
      "lineHeight": 22,
      "letterSpacing": 0
    },
    "bodyStrong": {
      "size": 16,
      "weight": "600",
      "lineHeight": 22,
      "letterSpacing": 0
    },
    "caption": {
      "size": 13,
      "weight": "400",
      "lineHeight": 18,
      "letterSpacing": 0.1
    },
    "chip": {
      "size": 12,
      "weight": "600",
      "lineHeight": 16,
      "letterSpacing": 0.2
    },
    "display": {
      "size": 36,
      "weight": "600",
      "lineHeight": 40,
      "letterSpacing": -1
    }
  },
  "motion": {
    "fast": 120,
    "base": 200,
    "slow": 320,
    "spring": {
      "damping": 22,
      "stiffness": 260
    }
  },
  "sheet": {
    "heightRatio": [
      0.5,
      0.7
    ],
    "blur": 24,
    "scrimOpacity": 0.25,
    "foldMs": 200,
    "confirmHoldMs": 1500
  },
  "size": {
    "touchTarget": 44,
    "hairline": 1,
    "recordButton": 72,
    "icon": 20,
    "iconStroke": 2,
    "textArea": 120
  },
  "opacity": {
    "disabled": 0.4,
    "secondary": 0.7,
    "scrim": 0.25,
    "skeleton": 0.5
  }
} as const;

export type Tokens = typeof tokens;
export type ColorScheme = keyof typeof tokens.color;
export type ThemeColor = { [K in keyof typeof tokens.color.light]: string };
