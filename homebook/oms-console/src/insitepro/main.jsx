import React from 'react'
import { createRoot } from 'react-dom/client'
import InsiteApp from './InsiteApp.jsx'
import '../styles/tokens.css'
import '../styles/app.css'
import './insite.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <InsiteApp />
  </React.StrictMode>
)
