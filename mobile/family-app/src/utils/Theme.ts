import type { ToneColors, ToneName } from '@/utils/types';

/**
 * Campusly design tokens for the phone apps.
 * Base values mirror the web app (web/src/design/tokens.css). Never hardcode a colour or size in a screen.
 */
export const Color = {
  primary: '#275dce',
  primaryDark: '#214fad',
  primarySoft: '#e8f0ff',
  primaryFaint: '#f4f7fe',
  primaryBorder: '#d6e2fb',
  white: '#ffffff',
  transparent: 'transparent',
  canvas: '#f5f7fb',
  sunken: '#f0f3f8',
  border: '#dfe5ef',
  borderStrong: '#c9d2e0',
  textPrimary: '#152238',
  textSecondary: '#55657b',
  textMuted: '#66768c',
  textOnPrimary: '#ffffff',
  success: '#16805d',
  successSoft: '#e3f4ec',
  successFaint: '#f2faf6',
  successBorder: '#cdebdc',
  successText: '#0f6448',
  warning: '#c07a00',
  warningSoft: '#fff1d6',
  warningFaint: '#fff8eb',
  warningBorder: '#f6e2b8',
  warningText: '#7a4d00',
  danger: '#ba3342',
  dangerSoft: '#fce8ea',
  dangerFaint: '#fef5f6',
  dangerBorder: '#f6cfd4',
  dangerText: '#962634',
  purple: '#6b4fd8',
  purpleSoft: '#efeafd',
  purpleFaint: '#f8f5fe',
  purpleBorder: '#e4dcfa',
  purpleText: '#4f36b0',
  notification: '#e5484d',
  shadow: '#152238',
  scrim: 'rgba(16, 24, 39, 0.48)',
  skeleton: '#e6ebf3',
  mapLand: '#edf1f6',
  mapBlock: '#e2e8f0',
  mapPark: '#d9f0e2',
  mapWater: '#d4e6fb',
  mapRoad: '#ffffff',
  heroStart: '#275dce',
  heroEnd: '#1d4aa8',
} as const;

export const Tone: Record<ToneName, ToneColors> = {
  neutral: { solid: Color.textSecondary, text: Color.textPrimary, soft: Color.sunken, faint: Color.white, border: Color.border },
  info: { solid: Color.primary, text: Color.primaryDark, soft: Color.primarySoft, faint: Color.primaryFaint, border: Color.primaryBorder },
  success: { solid: Color.success, text: Color.successText, soft: Color.successSoft, faint: Color.successFaint, border: Color.successBorder },
  warning: { solid: Color.warning, text: Color.warningText, soft: Color.warningSoft, faint: Color.warningFaint, border: Color.warningBorder },
  danger: { solid: Color.danger, text: Color.dangerText, soft: Color.dangerSoft, faint: Color.dangerFaint, border: Color.dangerBorder },
  purple: { solid: Color.purple, text: Color.purpleText, soft: Color.purpleSoft, faint: Color.purpleFaint, border: Color.purpleBorder },
};

export const FontSize = {
  xxs: 11,
  xs: 12,
  sm: 13,
  base: 14,
  md: 16,
  section: 17,
  lg: 20,
  xl: 28,
  xxl: 32,
} as const;

export const FontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const Spacing = {
  xxxs: 2,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export const Size = {
  inputHeight: 48,
  buttonHeight: 48,
  buttonHeightSm: 32,
  buttonHeightMd: 40,
  searchHeight: 44,
  segmentHeight: 40,
  avatar: 40,
  logo: 72,
  icon: 22,
  iconSm: 16,
  iconXs: 14,
  iconLg: 28,
  iconBox: 40,
  iconBoxLg: 52,
  dateBlock: 48,
  mapHeight: 320,
  mapDot: 12,
  mapPin: 34,
  mapRoad: 10,
  mapRoute: 5,
  placeholderIcon: 40,
  accentBar: 4,
  dot: 8,
  badge: 18,
  border: 1,
} as const;

/** Soft elevation for floating surfaces (toasts, sheets, hero cards). */
export const Shadow = {
  card: {
    shadowColor: Color.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  floating: {
    shadowColor: Color.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
} as const;

/** Animation durations in ms. */
export const Motion = {
  fast: 150,
  base: 250,
  toast: 2800,
  pulse: 900,
} as const;
