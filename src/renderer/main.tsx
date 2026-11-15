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
import { countLabel } from '../shared/countLabel'
import { APP_NAME } from '../shared/appName'
import { TitleBar } from './components/TitleBar'
import { DevDbPanel } from './components/DevDbPanel'

createRoot(document.getElementById('root')!).render(
  <div className="app">
    <TitleBar />
    <main className="content">
      <h1>{APP_NAME}</h1>
      <p>Your offline flashcard workshop. {countLabel(0)} so far.</p>
      <DevDbPanel />
    </main>
  </div>
)
