/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/views/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          deep: "#2D1B69",
          midnight: "#1C0461",
          neon: "#7C3AED",
          lavender: "#E1D6FF",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          gold: "#FFD700",
          amber: "#FFAA00",
          rose: "#D80050",
          emerald: "#00D95F",
          cyan: "#009BD6",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        quizard: {
          deepPurple: "#2D1B69",
          midnightViolet: "#1C0461",
          neonPurple: "#7C3AED",
          lightLavender: "#E1D6FF",
          goldCrown: "#FFD700",
          amberGlow: "#FFAA00",
          rosePink: "#D80050",
          emeraldGreen: "#00D95F",
          cyanSpark: "#009BD6",
          rowHighlight: "#C3AEFF",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "2xl": "16px",
        "3xl": "24px",
      },
      fontFamily: {
        bengali: ["var(--font-noto-bengali)", "sans-serif"],
        ador: ["var(--font-li-ador)", "sans-serif"],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "pulse-glow": {
          "0%, 100%": {
            opacity: "1",
            boxShadow: "0 0 20px rgba(255, 215, 0, 0.6)",
          },
          "50%": {
            opacity: "0.85",
            boxShadow: "0 0 35px rgba(255, 215, 0, 0.9)",
          },
        },
        "float": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        "shimmer": {
          "100%": {
            transform: "translateX(100%)",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "pulse-glow": "pulse-glow 2s infinite ease-in-out",
        "float": "float 3s ease-in-out infinite",
      },
      boxShadow: {
        gold: "0 0 25px rgba(255, 215, 0, 0.45)",
        emerald: "0 0 20px rgba(0, 217, 95, 0.35)",
        cyan: "0 0 20px rgba(0, 155, 214, 0.35)",
        purple: "0 0 25px rgba(124, 58, 237, 0.4)",
        glass: "0 8px 32px 0 rgba(0, 0, 0, 0.37)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
