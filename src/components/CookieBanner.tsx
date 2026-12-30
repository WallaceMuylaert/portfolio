import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cookie, X } from 'lucide-react';
import { useIdioma } from '../idiomas';

const COOKIE_CONSENT_KEY = '_portfolio_cookie_consent';

/**
 * Verifica se o consentimento de cookies já foi dado
 */
function hasConsent() {
  return document.cookie.includes(COOKIE_CONSENT_KEY + '=');
}

/**
 * Salva o consentimento
 */
function saveConsent(accepted: boolean) {
  const expires = new Date(Date.now() + 365 * 864e5).toUTCString();
  document.cookie = `${COOKIE_CONSENT_KEY}=${accepted ? 'accepted' : 'declined'}; expires=${expires}; path=/; SameSite=Lax`;
}

const CookieBanner = () => {
  const { cookies } = useIdioma().t;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Mostra banner após 1.5s se não tem consentimento
    const timer = setTimeout(() => {
      if (!hasConsent()) {
        setVisible(true);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const handleAccept = () => {
    saveConsent(true);
    setVisible(false);
  };

  const handleDecline = () => {
    saveConsent(false);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.section
          className="cookie-banner"
          aria-label={cookies.titulo}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        >
          <div className="cookie-content">
            <div className="cookie-icon-wrap">
              <Cookie size={20} aria-hidden />
            </div>
            <div className="cookie-text">
              <h2>{cookies.titulo}</h2>
              <p>{cookies.texto}</p>
            </div>
          </div>
          <div className="cookie-actions">
            <button className="cookie-btn-accept" onClick={handleAccept}>
              {cookies.aceitar}
            </button>
            <button className="cookie-btn-decline" onClick={handleDecline}>
              {cookies.recusar}
            </button>
          </div>
          <button
            className="cookie-close"
            onClick={handleDecline}
            aria-label={cookies.fechar}
          >
            <X size={16} />
          </button>
        </motion.section>
      )}
    </AnimatePresence>
  );
};

export default CookieBanner;
