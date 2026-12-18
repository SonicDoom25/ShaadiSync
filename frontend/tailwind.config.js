/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        blush: {
          DEFAULT: '#EBC5CC',
          soft: '#F7E5E8',
          deep: '#D49CA7',
        },
        sage: {
          DEFAULT: '#B8CBB7',
          light: '#E5EEE3',
          deep: '#72977C',
        },
        ivory: '#FBF8F1',
        champagne: '#C7AE7B',
        ink: '#51474A',
        muted: '#92868A',
        warn: '#D6A65C',
        err: '#C97878',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -6px rgba(81, 71, 74, 0.07), 0 2px 8px rgba(199, 174, 123, 0.08)',
        sheet: '0 -12px 40px -8px rgba(81, 71, 74, 0.14)',
      },
    },
  },
  plugins: [],
};
