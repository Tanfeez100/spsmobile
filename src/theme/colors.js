// Star Public School - Mobile Design System & Color Tokens
// Stitch Enterprise Design System (Royal Blue, Golden Star Amber & Crisp Slate)

export const colors = {
  // Brand Royal Blue & Navy
  primary: "#2563eb",        // Primary Interactive Brand Blue
  primaryDark: "#1e3a8a",    // Deep Primary Navy (Headers, Authoritative Panels)
  primaryDeep: "#0f172a",    // Deepest Slate Navy (High contrast text, dark accents)
  primaryDeeper: "#00164e",  // Midnight Indigo
  primaryLight: "#3b82f6",   // Vibrant Blue Accent
  primaryLighter: "#60a5fa", // Light Blue Highlight
  primarySoft: "#93c5fd",    // Soft Sky Tint

  // Background Tints & Surfaces
  tintSoft: "#eff6ff",       // Light Blue Tint (Active tabs, Pills, Chips)
  tintSubtle: "#f8fafc",     // Clean Soft Slate Tint
  tintBorder: "#dbeafe",     // Soft Blue Border
  tintBorderActive: "#93c5fd",// Active Blue Border
  tintSurface: "#f1f5f9",    // Secondary Surface Tint

  // Neutrals & Cards
  white: "#ffffff",
  background: "#f8fafc",     // Universal Mobile App Background Canvas (Anti-glare)
  surface: "#ffffff",        // Card Pure White Container
  cardBorder: "#e2e8f0",     // Hairline Perimeter Slate Border
  cardShadow: "#0f172a",     // Ambient Charcoal Shadow
  cardShadowLight: "rgba(15, 23, 42, 0.05)",

  // Typography
  textPrimary: "#0f172a",    // High Contrast Deep Slate (100% legibility)
  textSecondary: "#334155",  // Medium Slate
  textMuted: "#64748b",      // Muted Slate (Subtitles, metadata)
  textLight: "#94a3b8",      // Light Slate (Placeholders, disabled)
  textInverse: "#ffffff",

  // Warm Accents (Golden Star & Amber for Scholastic Merit)
  gold: "#f59e0b",
  goldDark: "#d97706",
  goldLight: "#fef3c7",
  goldBg: "#fffbeb",
  goldBorder: "#fde68a",

  // Status Tones
  success: "#10b981",        // Success Emerald (Present, Cleared, Paid)
  successBg: "#dcfce7",
  successBorder: "#86efac",
  successText: "#15803d",

  warning: "#f59e0b",        // Warning Amber (Late, Pending Review)
  warningBg: "#fef3c7",
  warningBorder: "#fde68a",
  warningText: "#b45309",

  danger: "#f43f5e",         // Danger Rose (Absent, Overdue, Critical)
  dangerBg: "#ffe4e6",
  dangerBorder: "#fecdd3",
  dangerText: "#be123c",

  info: "#0284c7",           // Info Sky Blue
  infoBg: "#e0f2fe",
  infoBorder: "#bae6fd",
  infoText: "#0369a1",
};

export const shadows = {
  sm: {
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  lg: {
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 6,
  },
  primaryGlow: {
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
};

export default colors;
