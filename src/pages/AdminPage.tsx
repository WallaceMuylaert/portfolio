import { useCallback, useEffect, useState } from 'react';
import LoginPage from '../components/LoginPage';
import AdminDashboard from '../components/AdminDashboard';
import { quemEntrou } from '../services/auth';

// Mostra o painel só para quem o servidor reconhece. undefined: ainda perguntando.
export default function AdminPage() {
  const [usuario, setUsuario] = useState<string | null | undefined>();
  const confere = useCallback(() => { quemEntrou().then(setUsuario); }, []);
  useEffect(confere, [confere]);

  if (usuario === undefined) return <div className="espera" />;
  if (usuario === null) return <main><LoginPage onLoginSuccess={confere} /></main>;
  return <AdminDashboard usuario={usuario} onSair={() => setUsuario(null)} />;
}
