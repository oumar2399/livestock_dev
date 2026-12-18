// ─── Configuration Application ───────────────────────────────────────────────

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8000/api/v1';

export const Config = {
  // URL backend FastAPI
  API_BASE_URL: apiBaseUrl.replace(/\/$/, ''),

  // Timeouts (ms)
  REQUEST_TIMEOUT: 15_000,
  CONNECT_TIMEOUT: 10_000,

  // Polling intervalles (ms) - pour carte et dashboard temps réel
  MAP_REFRESH_INTERVAL: 10_000,     // 10s (cohérent avec M5Stack refresh)
  DASHBOARD_REFRESH_INTERVAL: 30_000,
  ALERTS_REFRESH_INTERVAL: 15_000,

  // Pagination
  ANIMALS_PAGE_SIZE: 50,
  ALERTS_LIMIT: 50,
  TELEMETRY_DEFAULT_HOURS: 24,

  // React Query - durée cache
  STALE_TIME_SHORT: 5_000,          // 5s pour données temps réel
  STALE_TIME_MEDIUM: 30_000,        // 30s pour listes
  STALE_TIME_LONG: 5 * 60_000,      // 5min pour données statiques

  // AsyncStorage keys
  STORAGE: {
    ACCESS_TOKEN: '@livestock/access_token',
    REFRESH_TOKEN: '@livestock/refresh_token',
    USER_ROLE: '@livestock/user_role',
    USER_NAME: '@livestock/user_name',
    USER_EMAIL: '@livestock/user_email',
    USER_PROFILE: '@livestock/user_profile',
    FARM_ID: '@livestock/farm_id',
    PUSH_TOKEN: '@livestock/push_token',
  },
} as const;

// ─── Couleurs (Design System) ─────────────────────────────────────────────────

// Light theme. Colors used with a hex alpha suffix (Colors.x + '20') must stay
// 6-digit hex. Text colors keep at least 4.5:1 contrast on white and on bg.primary.
export const Colors = {
  // Backgrounds
  bg: {
    primary: '#F5F7F6',    // Main background - very light green-grey
    card: '#FFFFFF',       // Cards
    elevated: '#EEF2EF',   // Raised or pressed elements
    input: '#FFFFFF',      // Input fields
    overlay: 'rgba(255,255,255,0.95)', // Floating panels over the map
  },

  // Primary color - grass green
  primary: '#1F7A4C',
  primaryLight: '#2E9E63',
  primaryDark: '#17603B',
  primaryMuted: 'rgba(31,122,76,0.12)',

  // Text and icons on a filled primary, critical or warning surface
  onPrimary: '#FFFFFF',

  // Animal / alert states
  status: {
    healthy: '#1F7A4C',
    warning: '#B45309',
    critical: '#C62828',
    offline: '#5E6D64',
    unknown: '#6B7A72',
  },

  // Alert severity
  severity: {
    info: '#1D4ED8',
    warning: '#B45309',
    critical: '#C62828',
  },

  // Extra accents (roles, maintenance, distant animals)
  accent: {
    purple: '#7C3AED',
  },

  // Behavioral states
  behavior: {
    // Binary ML states (current)
    Active: '#1F7A4C',     // green - moving (walking/running)
    Resting: '#2563EB',    // blue - at rest (standing/lying)
    // Legacy 4-class states (backward compat — old DB records)
    lying: '#2563EB',      // mapped to Resting color
    standing: '#2563EB',   // mapped to Resting color
    walking: '#1F7A4C',    // mapped to Active color
    running: '#1F7A4C',    // mapped to Active color
  },

  // Animal status
  animalStatus: {
    active: '#1F7A4C',
    sick: '#C62828',
    sold: '#6B7A72',
    deceased: '#5E6D64',
  },

  // Battery
  battery: {
    full: '#1F7A4C',       // >50%
    medium: '#B45309',     // 20-50%
    low: '#C62828',        // <20%
  },

  // Text
  text: {
    primary: '#14201A',
    secondary: '#4B5A52',
    muted: '#5E6D64',
    disabled: '#A3AFA8',
  },

  // Borders
  border: {
    default: '#E3E8E5',
    focused: 'rgba(31,122,76,0.5)',
  },

  // Overlays (drawer and modal backdrops)
  overlay: 'rgba(20,32,26,0.45)',
} as const;

// ─── Typographie ──────────────────────────────────────────────────────────────

export const Typography = {
  // Tailles
  xs: 11,
  sm: 13,
  base: 15,
  md: 17,
  lg: 20,
  xl: 24,
  '2xl': 30,
  '3xl': 36,

  // Line heights
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },
} as const;

// ─── Espacement ───────────────────────────────────────────────────────────────

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
} as const;

// ─── Border Radius ────────────────────────────────────────────────────────────

export const Radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;
