import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import CanvasStackLazy from '@/components/CanvasStackLazy';
import { parseRoute } from '@/routes';
import './globals.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CanvasStackLazy initialTarget={parseRoute(window.location.pathname)} />
  </StrictMode>,
);
