// Punkt wejścia aplikacji: index.html ładuje ten plik, a on wstawia komponent App do elementu #root.
// Importuje też globalne style (styles.css). StrictMode w trybie deweloperskim wykrywa typowe błędy w komponentach.
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
