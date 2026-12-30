import React from 'react'
import { renderToString } from 'react-dom/server'
import App from './App'
export function render(initial) {
  return renderToString(<App initial={initial} />)
}
