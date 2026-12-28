import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative asset URLs work in both Capacitor and Electron file:// builds.
  base: './',
  plugins: [react()],
})