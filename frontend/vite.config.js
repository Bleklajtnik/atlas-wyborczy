// Konfiguracja Vite – narzędzia, które uruchamia serwer deweloperski i buduje aplikację do folderu dist/.
// Plugin react() pozwala pisać komponenty w JSX.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // './' = ścieżki względne, dzięki temu aplikacja działa na GitHub Pages pod adresem /<nazwa-repozytorium>/
  base: './',
  // biblioteki map i wykresów są duże, więc podnosimy próg ostrzeżenia o rozmiarze pliku
  build: { chunkSizeWarningLimit: 1500 },
});
