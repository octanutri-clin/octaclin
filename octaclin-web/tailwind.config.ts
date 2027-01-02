import type { Config } from 'tailwindcss';

/** Cor com nome: o valor fica em `app/globals.css`, para o modo escuro do portal trocar todas de uma vez. */
const cor = (nome: string) => `rgb(var(--cor-${nome}) / <alpha-value>)`;

const config: Config = {
  darkMode: ['class'],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        fundo: cor('fundo'),
        superficie: cor('superficie'),
        tinta: cor('tinta'),
        'texto-forte': cor('texto-forte'),
        'texto-suave': cor('texto-suave'),
        // 3.07:1 sobre branco e 2.74:1 sobre superficie-hover: passa o minimo de
        // 3:1 de componente grafico (WCAG 1.4.11), mas NAO o de 4.5:1 de texto
        // (1.4.3). Use apenas em icone/decoracao; para texto use `texto-suave`.
        'texto-sutil': cor('texto-sutil'),
        linha: cor('linha'),
        primaria: cor('primaria'),
        'primaria-forte': cor('primaria-forte'),
        'primaria-suave': cor('primaria-suave'),
        'superficie-hover': cor('superficie-hover'),
        sucesso: cor('sucesso'),
        'sucesso-forte': cor('sucesso-forte'),
        'sucesso-suave': cor('sucesso-suave'),
        'sucesso-borda': cor('sucesso-borda'),
        alerta: cor('alerta'),
        'alerta-forte': cor('alerta-forte'),
        'alerta-suave': cor('alerta-suave'),
        'alerta-borda': cor('alerta-borda'),
        perigo: cor('perigo'),
        'perigo-forte': cor('perigo-forte'),
        'perigo-suave': cor('perigo-suave'),
        'perigo-borda': cor('perigo-borda'),
        neutro: {
          50: '#F7F8FA',
          100: '#EEF1F4',
          200: '#E3E7ED',
          300: '#D9DEE8',
          400: '#B8C0CE',
          500: '#8A94A3',
          600: '#596273',
          700: '#3F4757',
          800: '#2A3140',
          900: '#1B2130',
          950: '#11151F'
        }
      },
      // Letra colorida clareia no modo escuro; o fundo colorido com letra branca continua igual.
      textColor: {
        primaria: cor('letra-primaria'),
        'primaria-forte': cor('letra-primaria-forte'),
        sucesso: cor('letra-sucesso'),
        'sucesso-forte': cor('letra-sucesso-forte'),
        alerta: cor('letra-alerta'),
        'alerta-forte': cor('letra-alerta-forte'),
        perigo: cor('letra-perigo'),
        'perigo-forte': cor('letra-perigo-forte')
      },
      // `bg-white` é a cor do cartão; `text-white` continua branco. `bg-tinta` leva letra branca por cima e não inverte.
      backgroundColor: { white: cor('cartao'), tinta: '#1F2937' },
      borderRadius: {
        xl: '16px',
        lg: '12px',
        md: '8px',
        sm: '6px'
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1.35' }],
        sm: ['0.875rem', { lineHeight: '1.5' }],
        md: ['0.9375rem', { lineHeight: '1.5' }],
        base: ['1rem', { lineHeight: '1.5' }],
        lg: ['1.125rem', { lineHeight: '1.4' }],
        xl: ['1.25rem', { lineHeight: '1.35' }],
        '2xl': ['1.5rem', { lineHeight: '1.3' }]
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgba(31, 41, 55, 0.06)',
        lg: '0 8px 24px -4px rgba(31, 41, 55, 0.16), 0 2px 8px -2px rgba(31, 41, 55, 0.08)',
        cartao:
          'inset 0 0 0 1px rgb(var(--cor-linha) / 0.6), 0 1px 2px 0 rgba(31, 41, 55, 0.06), 0 1px 3px 1px rgba(31, 41, 55, 0.08)'
      },
      spacing: {
        campo: '0.75rem',
        cartao: '1.25rem',
        secao: '2rem'
      },
      fontFamily: {
        heading: ['var(--font-plex-sans)', 'system-ui', 'sans-serif'],
        body: ['var(--font-plex-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-plex-mono)', 'ui-monospace', 'monospace']
      }
    }
  },
  plugins: []
};

export default config;
