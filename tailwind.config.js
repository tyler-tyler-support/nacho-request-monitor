/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/popup/**/*.{ts,tsx}',
    './src/popup/popup.html',
    './node_modules/@tremor/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        sidebar: {
          DEFAULT: 'var(--sidebar, var(--card))',
          foreground: 'var(--sidebar-foreground, var(--card-foreground))',
          primary: 'var(--sidebar-primary, var(--primary))',
          'primary-foreground': 'var(--sidebar-primary-foreground, var(--primary-foreground))',
          accent: 'var(--sidebar-accent, var(--accent))',
          'accent-foreground': 'var(--sidebar-accent-foreground, var(--accent-foreground))',
          border: 'var(--sidebar-border, var(--border))',
          ring: 'var(--sidebar-ring, var(--ring))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [],
};
