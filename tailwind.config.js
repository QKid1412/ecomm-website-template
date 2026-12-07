/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./app/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        /* Semantic tokens — the only colours components should reach for. */
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        surface: {
          DEFAULT: 'hsl(var(--surface))',
          muted: 'hsl(var(--surface-muted))',
          inverse: 'hsl(var(--surface-inverse))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        /* `primary` / `secondary` keep a numeric ramp so that screens not yet
           migrated to the semantic tokens (admin, legacy utilities) still land
           inside the default palette instead of rendering unstyled. */
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          50: 'hsl(38 44% 96%)',
          100: 'hsl(38 38% 92%)',
          200: 'hsl(36 29% 86%)',
          300: 'hsl(34 20% 72%)',
          400: 'hsl(32 12% 56%)',
          500: 'hsl(30 11% 34%)',
          600: 'hsl(30 12% 22%)',
          700: 'hsl(30 13% 16%)',
          800: 'hsl(30 13% 12%)',
          900: 'hsl(30 13% 9%)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
          50: 'hsl(35 40% 95%)',
          100: 'hsl(35 38% 88%)',
          200: 'hsl(35 36% 78%)',
          300: 'hsl(35 35% 66%)',
          400: 'hsl(35 35% 55%)',
          500: 'hsl(35 35% 45%)',
          600: 'hsl(35 36% 38%)',
          700: 'hsl(35 37% 31%)',
          800: 'hsl(35 38% 24%)',
          900: 'hsl(35 40% 18%)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        gold: {
          DEFAULT: 'hsl(var(--gold))',
          foreground: 'hsl(var(--gold-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
        },
      },
      fontFamily: {
        sans: ['var(--font-body)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['var(--font-display)', 'Georgia', 'Times New Roman', 'serif'],
      },
      fontSize: {
        /* Editorial display scale — fluid, so it never needs breakpoint overrides. */
        display: ['clamp(2.5rem, 6.5vw, 5rem)', { lineHeight: '0.98', letterSpacing: '-0.02em' }],
        h1: ['clamp(2.125rem, 5vw, 3.75rem)', { lineHeight: '1.04', letterSpacing: '-0.015em' }],
        h2: ['clamp(1.75rem, 3.4vw, 2.75rem)', { lineHeight: '1.1', letterSpacing: '-0.01em' }],
        h3: ['clamp(1.3125rem, 2.1vw, 1.75rem)', { lineHeight: '1.18', letterSpacing: '-0.005em' }],
        h4: ['1.125rem', { lineHeight: '1.3' }],
        /* Reading scale */
        'body-lg': ['1.0625rem', { lineHeight: '1.65' }],
        body: ['0.9375rem', { lineHeight: '1.7' }],
        'body-sm': ['0.8125rem', { lineHeight: '1.6' }],
        caption: ['0.75rem', { lineHeight: '1.5', letterSpacing: '0.01em' }],
        /* Interface scale */
        label: ['0.75rem', { lineHeight: '1', letterSpacing: '0.16em' }],
        nav: ['0.8125rem', { lineHeight: '1', letterSpacing: '0.12em' }],
        price: ['1rem', { lineHeight: '1.4', letterSpacing: '0.01em' }],
        'price-lg': ['1.375rem', { lineHeight: '1.3', letterSpacing: '0.01em' }],
      },
      spacing: {
        gutter: 'var(--gutter)',
        section: 'var(--section-y)',
        18: '4.5rem',
        22: '5.5rem',
      },
      maxWidth: {
        editorial: '96rem',
        measure: '68ch',
        prose: '38rem',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'var(--radius)',
        sm: 'var(--radius)',
      },
      boxShadow: {
        drawer: 'var(--shadow-drawer)',
        overlay: 'var(--shadow-overlay)',
        none: 'none',
      },
      aspectRatio: {
        portrait: '4 / 5',
        product: '3 / 4',
        editorial: '3 / 2',
        wide: '16 / 9',
      },
      transitionTimingFunction: {
        editorial: 'cubic-bezier(0.16, 1, 0.3, 1)',
        soft: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
      },
      transitionDuration: {
        fast: '180ms',
        base: '320ms',
        slow: '620ms',
      },
      zIndex: {
        header: '60',
        overlay: '70',
        drawer: '80',
        toast: '90',
      },
      animation: {
        'pulse-soft': 'store-pulse-soft 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
