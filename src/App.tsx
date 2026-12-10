import AppShell from '@/app/AppShell';
import { I18nProvider } from '@/i18n/I18nProvider';
import { AuthContextProvider } from '@/auth/AuthContext';

function App() {
  return <I18nProvider><AuthContextProvider><AppShell /></AuthContextProvider></I18nProvider>;
}

export default App;
