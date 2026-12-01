/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        main: "var(--bg-main)",
        card: "var(--bg-card)",
        elevated: "var(--bg-elevated)",
        "text-main": "var(--text-main)",
        muted: "var(--text-muted)",
        "theme-border": "var(--border-color)",
        accent: "var(--accent)",
        "accent-soft": "var(--accent-soft)",
      },
      borderRadius: {
        bento: "1.125rem",
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgba(15, 23, 42, 0.04), 0 8px 24px -6px rgba(15, 23, 42, 0.06)",
        cardDark: "0 1px 2px 0 rgba(0, 0, 0, 0.35), 0 12px 28px -8px rgba(0, 0, 0, 0.45)",
      },
    },
  },
  plugins: [],
};