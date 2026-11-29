/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F4F0E6',
        ink: '#171717',
        primary: '#315BFF',
        focus: '#B8E5C5',
        walk: '#FFD35B',
        break: '#B9D8FF',
        interrupted: '#F28B72',
        muted: '#E5E0D3',
      },
      boxShadow: {
        brutal: '4px 4px 0px #171717',
        'brutal-sm': '2px 2px 0px #171717',
        'brutal-lg': '6px 6px 0px #171717',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
