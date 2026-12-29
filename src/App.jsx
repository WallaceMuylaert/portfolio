import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import Home from './pages/Home';
import { paginaMontou, useAberto } from './lib/carga';

const buscaCasos = () => import('./pages/Casos');
const Casos = lazy(buscaCasos);
const AdminPage = lazy(() => import('./pages/AdminPage'));

// Dentro do Suspense, só roda quando a página já chegou.
function Chegou() {
  const aberto = useAberto();
  useEffect(paginaMontou, []);
  // Com o site aberto, já deixa a página de casos baixada para o próximo toque.
  useEffect(() => { if (aberto) buscaCasos().catch(() => {}); }, [aberto]);
  return null;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<div className="espera" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/casos" element={<Casos />} />
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
          <Chegou />
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}
