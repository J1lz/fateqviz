import { createRoot } from 'react-dom/client'
import { countLabel } from '../shared/countLabel'

createRoot(document.getElementById('root')!).render(
  <main>
    <h1>CardForge</h1>
    <p>Your offline flashcard workshop. {countLabel(0)} so far.</p>
  </main>
)
