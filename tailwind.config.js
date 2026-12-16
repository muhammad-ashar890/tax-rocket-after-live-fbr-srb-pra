/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        // ── TaxRocket cultural / semantic tokens ──
        amanah: {
          DEFAULT: "hsl(var(--amanah))",
          foreground: "hsl(var(--amanah-foreground))",
        },
        mizan: {
          DEFAULT: "hsl(var(--mizan))",
          foreground: "hsl(var(--mizan-foreground))",
        },
        indus: "hsl(var(--indus))",
        khewra: "hsl(var(--khewra))",
        risk: "hsl(var(--risk))",
        daftar: "hsl(var(--daftar))",
        // Brand-green scale derived from the TaxRocket logo base #094b30
        // (same hue family; light tints → deep shades so text-on-tint pairs
        // keep their contrast).
        emerald: {
          50: "#f0f9f5",
          100: "#e2f3ec",
          200: "#c8eadc",
          300: "#a3e0c7",
          400: "#75d7af",
          500: "#42d79a",
          600: "#20c582",
          700: "#1ca06a",
          800: "#1b7e56",
          900: "#186244",
          950: "#0f3324",
        },
        green: {
          50: "#f0f9f5",
          100: "#e2f3ec",
          200: "#c8eadc",
          300: "#a3e0c7",
          400: "#75d7af",
          500: "#42d79a",
          600: "#20c582",
          700: "#1ca06a",
          800: "#1b7e56",
          900: "#186244",
          950: "#0f3324",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 10px)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
