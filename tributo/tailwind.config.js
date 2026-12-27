/** Tailwind do Tributo. Gera public/css/tributo.css (já vem pronto no pacote).
 *  Para mudar o visual: npm i -D tailwindcss@3 e npm run css */
module.exports = {
  content: ['./public/**/*.html', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        // cores vêm dos temas (variáveis CSS em src/tailwind.css); "rosa" é a cor de destaque
        palco: { DEFAULT: 'rgb(var(--palco) / <alpha-value>)', 2: 'rgb(var(--palco-2) / <alpha-value>)', 3: 'rgb(var(--palco-3) / <alpha-value>)', 4: 'rgb(var(--palco-4) / <alpha-value>)' },
        tinta: 'rgb(var(--tinta) / <alpha-value>)',
        suave: 'rgb(var(--suave) / <alpha-value>)',
        rosa: 'rgb(var(--rosa) / <alpha-value>)',
        rosa2: 'rgb(var(--rosa2) / <alpha-value>)',
        acerto: 'rgb(var(--acerto) / <alpha-value>)',
        ouro: 'rgb(var(--ouro) / <alpha-value>)'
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
