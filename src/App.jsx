import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import Home from './pages/Home';

const Casos = lazy(() => import('./pages/Casos'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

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
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}
