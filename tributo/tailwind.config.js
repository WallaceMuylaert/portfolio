/** Tailwind do Tributo. Gera public/css/tributo.css (já vem pronto no pacote).
 *  Para mudar o visual: npm i -D tailwindcss@3 e npm run css */
module.exports = {
  content: ['./public/**/*.html', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        palco: { DEFAULT: '#1a0f14', 2: '#26161d', 3: '#2c1a22', 4: '#3a1e2a' },
        tinta: '#fbeff2',
        suave: '#c9aab4',
        rosa: '#ff4f8b',
        acerto: '#38e3b0',
        ouro: '#ffc83c'
      },
      fontFamily: {
        disp: ['Rubik', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      },
      screens: { tv: '1600px' }
    }
  },
  plugins: []
};
