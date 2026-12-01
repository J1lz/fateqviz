import { createRoot } from 'react-dom/client'
import '@fontsource/yeseva-one/latin-400.css'
import '@fontsource/yeseva-one/cyrillic-400.css'
import '@fontsource/underdog/latin-400.css'
import '@fontsource/underdog/cyrillic-400.css'
import '@fontsource/literata/latin-400.css'
import '@fontsource/literata/cyrillic-400.css'
import '@fontsource/literata/latin-700.css'
import '@fontsource/literata/cyrillic-700.css'
import './styles/tokens.css'
import './styles/global.css'
import './styles/motion.css'
import { App } from './App'
import { initPlatform } from './platform'

initPlatform()
createRoot(document.getElementById('root')!).render(<App />)
