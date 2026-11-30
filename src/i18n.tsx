import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'pt' | 'en' | 'es'

export const copy = {
  pt: {
    title: 'GPS Compact',
    language: 'Idioma',
    headline: 'Deixe no tamanho certo',
    sub: 'Reduza PDFs e fotos até o limite do portal. Sem conta, e nada sai deste navegador.',
    choose: 'Escolher arquivos',
    folder: 'Escolher pasta',
    fresh: 'Novo',
    target: 'Tamanho máximo',
    custom: 'Outro',
    zip: 'Juntar num ZIP',
    run: 'Compactar',
    running: 'Compactando…',
    download: 'Baixar',
    downloadZip: 'Baixar ZIP',
    kept: 'Já cabia',
    shrunk: 'Reduzido',
    over: 'Ainda acima do limite',
    skipped: 'Este tipo não dá para reduzir',
    note: 'Cada arquivo é reduzido até o limite. Um PDF grande é refeito página a página, e o texto vira imagem.',
    drop: 'Solte arquivos ou uma pasta aqui.',
    empty: 'Adicione os arquivos do trâmite.',
    readError: 'Não deu para ler {name}.',
    zipName: 'arquivos.zip',
  },
  en: {
    title: 'GPS Compact',
    language: 'Language',
    headline: 'Make it fit',
    sub: 'Shrink PDFs and photos down to the portal limit. No account, and nothing leaves this browser.',
    choose: 'Choose files',
    folder: 'Choose folder',
    fresh: 'New',
    target: 'Maximum size',
    custom: 'Other',
    zip: 'Pack into a ZIP',
    run: 'Compact',
    running: 'Compacting…',
    download: 'Download',
    downloadZip: 'Download ZIP',
    kept: 'Already fit',
    shrunk: 'Reduced',
    over: 'Still over the limit',
    skipped: 'This type cannot be reduced',
    note: 'Each file is reduced to the limit. A large PDF is rebuilt page by page, and the text becomes an image.',
    drop: 'Drop files or a folder here.',
    empty: 'Add the files for the procedure.',
    readError: 'Could not read {name}.',
    zipName: 'files.zip',
  },
  es: {
    title: 'GPS Compact',
    language: 'Idioma',
    headline: 'Déjalo en el tamaño justo',
    sub: 'Reduce PDFs y fotos hasta el límite del portal. Sin cuenta, y nada sale de este navegador.',
    choose: 'Elegir archivos',
    folder: 'Elegir carpeta',
    fresh: 'Nuevo',
    target: 'Tamaño máximo',
    custom: 'Otro',
    zip: 'Juntar en un ZIP',
    run: 'Compactar',
    running: 'Compactando…',
    download: 'Descargar',
    downloadZip: 'Descargar ZIP',
    kept: 'Ya cabía',
    shrunk: 'Reducido',
    over: 'Sigue por encima del límite',
    skipped: 'Este tipo no se puede reducir',
    note: 'Cada archivo se reduce hasta el límite. Un PDF grande se rehace página a página, y el texto pasa a ser una imagen.',
    drop: 'Suelta archivos o una carpeta aquí.',
    empty: 'Añade los archivos del trámite.',
    readError: 'No se pudo leer {name}.',
    zipName: 'archivos.zip',
  },
} as const

export type Copy = { [K in keyof (typeof copy)['pt']]: string }

const I18n = createContext<{ lang: Lang; setLang: (lang: Lang) => void; t: Copy } | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readLang())
  const setLang = (next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem('gps-lang', next)
    } catch {
      /* private mode */
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = copy[lang].title
  }, [lang])
  const value = useMemo(() => ({ lang, setLang, t: copy[lang] }), [lang])
  return <I18n.Provider value={value}>{children}</I18n.Provider>
}

export function useI18n() {
  const ctx = useContext(I18n)
  if (!ctx) throw new Error('i18n')
  return ctx
}

export function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''))
}

function readLang(): Lang {
  try {
    const saved = localStorage.getItem('gps-lang')
    if (saved === 'pt' || saved === 'en' || saved === 'es') return saved
  } catch {
    /* private mode */
  }
  return 'pt'
}
