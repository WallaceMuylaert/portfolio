import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route, useParams } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import Home from './pages/Home';
import { PUBLICOS } from './dados';
import { paginaMontou, useAberto } from './lib/carga';

const buscaCasos = () => import('./pages/Casos');
const Casos = lazy(buscaCasos);
const Publico = lazy(() => import('./pages/Publico'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const Porco = lazy(() => import('./pages/Porco'));

// /en e /es são os outros idiomas; qualquer outro endereço volta ao início.
function Inicio() {
  const { idioma } = useParams();
  return !idioma || idioma === 'en' || idioma === 'es' ? <Home /> : <Navigate to="/" replace />;
}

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
            <Route path="/:idioma?" element={<Inicio />} />
            <Route path="/casos" element={<Casos />} />
            <Route path="/en/casos" element={<Casos />} />
            <Route path="/es/casos" element={<Casos />} />
            {['', '/en', '/es'].flatMap((l) => PUBLICOS.map((p) => <Route key={l + p} path={`${l}/para-${p}`} element={<Publico key={p} id={p} />} />))}
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/porco" element={<Porco />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Chegou />
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}
