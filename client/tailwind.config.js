/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4fa',
          100: '#dbe4f3',
          200: '#bccce7',
          300: '#8fadd7',
          400: '#5b84c2',
          500: '#3963a8',
          600: '#294c8c',
          700: '#1f3a6d',
          800: '#182f59',
          900: '#0f2042',
          950: '#09142b',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
