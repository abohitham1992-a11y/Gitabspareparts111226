import { useState } from 'react';
import { AlertCircle, Lock, Mail, Zap } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { useAuth } from './AuthContext';

export default function AuthScreen() {
  const { t, language, setLanguage } = useI18n();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError(t('authMissingFields'));
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      if (message.includes('Invalid login')) setError(t('authInvalidCredentials'));
      else setError(t('operationFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="auth-screen">
    <div className="auth-card">
      <div className="auth-brand"><span className="auth-logo"><Zap size={22} /></span><strong>{t('brand')}</strong></div>
      <h1>{t('authSignInTitle')}</h1>
      <p>{t('authSignInDescription')}</p>
      <div className="auth-fields">
        <label className="auth-field"><span>{t('authEmail')}</span><div className="auth-input"><Mail size={16} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></div></label>
        <label className="auth-field"><span>{t('authPassword')}</span><div className="auth-input"><Lock size={16} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></div></label>
      </div>
      {error && <div className="auth-error"><AlertCircle size={15} /> {error}</div>}
      <button className="primary-action auth-submit" onClick={() => void submit()} disabled={submitting}>{submitting ? t('authWorking') : t('authSignInButton')}</button>
      <button className="auth-language" onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}>{t('language')}: {language === 'en' ? 'English' : 'العربية'}</button>
    </div>
  </div>;
}
