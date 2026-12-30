import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { projectsExport } from './projectsExport'
import '@/styles/fonts.css'
import '@/index.css'
import ProjectsApp from './ProjectsApp'
import ViewerApp from './ViewerApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {projectsExport && !projectsExport.current ? <ProjectsApp /> : <ViewerApp />}
  </StrictMode>,
)
