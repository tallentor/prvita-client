import { FormEvent, useEffect, useState } from 'react';
import Dashboard from './components/Dashboard';
import InvitationAcceptance from './components/InvitationAcceptance';
import EmailVerification from './components/EmailVerification';
import ConsultantDashboard from './components/ConsultantDashboard';
import styles from './App.module.css';
import { getMe, login, logout, type SafeUser } from './lib/api';

type AuthState = 'loading' | 'signed-out' | 'signed-in';

const initialPath = window.location.pathname.replace(/\/+$/, '') || '/';
const initialInvitationRoute = initialPath === '/accept-invitation';
const initialVerificationRoute = initialPath === '/verify-email';
const verificationParams = new URLSearchParams(window.location.hash.slice(1));
const initialVerificationToken = initialVerificationRoute ? verificationParams.get('token') ?? '' : '';
const initialVerificationInvitation = initialVerificationRoute ? verificationParams.get('invitation') ?? '' : '';
if (initialVerificationRoute && window.location.hash) window.history.replaceState(null, '', initialPath);
const initialInvitationToken = initialInvitationRoute
  ? new URLSearchParams(window.location.hash.slice(1)).get('token') ?? new URLSearchParams(window.location.search).get('token') ?? ''
  : '';
if (initialInvitationRoute && (window.location.hash || window.location.search)) {
  // Keep the bearer token in memory only after reading the invite link.
  window.history.replaceState(null, '', initialPath);
}

export default function App() {
  const [invitationRoute, setInvitationRoute] = useState(initialInvitationRoute);
  const [verificationRoute] = useState(initialVerificationRoute);
  const [invitationToken] = useState(initialInvitationToken);
  const [authState, setAuthState] = useState<AuthState>('loading');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (invitationRoute) return;
    getMe().then((result) => {
      setUser(result.user); setCsrfToken(result.csrfToken); setAuthState('signed-in');
    }).catch(() => setAuthState('signed-out'));
  }, [invitationRoute]);

  function returnToLogin() {
    window.history.replaceState(null, '', '/');
    setInvitationRoute(false);
    setAuthState('signed-out');
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.'); return;
    }
    if (!password || new TextEncoder().encode(password).length > 1024) {
      setError('Enter your password.'); return;
    }
    setBusy(true);
    try {
      const result = await login(normalizedEmail, password);
      setUser(result.user); setCsrfToken(result.csrfToken); setPassword(''); setAuthState('signed-in');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in. Please try again.');
    } finally { setBusy(false); }
  }

  async function handleLogout() {
    setBusy(true); setError('');
    try {
      await logout(csrfToken);
      setUser(null); setCsrfToken(''); setPassword(''); setAuthState('signed-out');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign out. Please try again.');
    } finally { setBusy(false); }
  }

  if (invitationRoute) return <InvitationAcceptance token={invitationToken} onReturnToLogin={returnToLogin} />;
  if (verificationRoute) return <EmailVerification token={initialVerificationToken} invitation={initialVerificationInvitation} />;

  if (authState === 'loading') {
    return <main className={styles.authPage}><p className={styles.loading} role="status">Restoring your secure session…</p></main>;
  }

  if (authState === 'signed-in' && user) {
    if (user.role === 'PHYSIOTHERAPIST') return <Dashboard user={user} csrfToken={csrfToken} onLogout={handleLogout} logoutBusy={busy} logoutError={error} />;
    if (user.role === 'CONSULTANT') return <ConsultantDashboard user={user} csrfToken={csrfToken} onLogout={handleLogout} logoutBusy={busy} logoutError={error} />;
    return <AccountWorkspace user={user} onLogout={handleLogout} busy={busy} error={error} />;
  }

  return (
    <main className={styles.authPage}>
      <header className={styles.authHeader}>
        <a className={styles.brand} href="/" aria-label="Prvita home">
          <span className={styles.brandMark} aria-hidden="true">P</span>
          <span>prvita<span className={styles.brandPeriod}>.</span></span>
        </a>
        <span className={styles.location}>PANADURA · SRI LANKA</span>
      </header>
      <section className={styles.loginLayout} aria-labelledby="welcome-title">
        <div className={styles.copy}>
          <p className={styles.eyebrow}><span /> PHYSIO REHABS PANADURA</p>
          <h1 id="welcome-title">A little stronger,<br /><em>every day.</em></h1>
          <p className={styles.intro}>Your care journey, connected. Prvita brings your rehabilitation team and recovery plan together in one place.</p>
        </div>
        <section className={styles.loginCard} aria-label="Portal access">
          <form className={styles.form} onSubmit={handleLogin}>
            <span className={styles.cardEyebrow}>PORTAL ACCESS</span>
            <h2>Welcome back</h2>
            <p className={styles.formIntro}>Sign in to continue to your care portal.</p>
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={191} disabled={busy} />
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy} />
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">↗</span></button>
            <p className={styles.invitation}>Access is provided by your care team.</p>
          </form>
        </section>
      </section>
      <footer className={styles.authFooter}><span>PERSONAL CARE. MEANINGFUL PROGRESS.</span><span>SECURE CLINIC WORKSPACE</span></footer>
    </main>
  );
}

function AccountWorkspace({ user, onLogout, busy, error }: {
  user: SafeUser;
  onLogout: () => Promise<void>;
  busy: boolean;
  error: string;
}) {
  const workspace = 'Patient';
  return (
    <main className={styles.authPage}>
      <header className={styles.authHeader}>
        <a className={styles.brand} href="/" aria-label="Prvita home">
          <span className={styles.brandMark} aria-hidden="true">P</span>
          <span>prvita<span className={styles.brandPeriod}>.</span></span>
        </a>
        <span className={styles.location}>{workspace.toUpperCase()} WORKSPACE</span>
      </header>
      <section className={styles.loginLayout} aria-labelledby="workspace-title">
        <div className={styles.copy}>
          <p className={styles.eyebrow}><span /> PRVITA PORTAL</p>
          <h1 id="workspace-title">Your {workspace.toLowerCase()}<br /><em>workspace.</em></h1>
          <p className={styles.intro}>You’re signed in to Prvita as {user.displayName}.</p>
        </div>
        <section className={styles.loginCard} aria-label={`${workspace} account`}>
          <span className={styles.cardEyebrow}>{workspace.toUpperCase()} ACCOUNT</span>
          <h2 className={styles.accessTitle}>Welcome, {user.displayName}</h2>
          <p className={styles.formIntro}>{user.email}</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primaryButton} type="button" onClick={() => void onLogout()} disabled={busy}>
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
        </section>
      </section>
      <footer className={styles.authFooter}><span>PERSONAL CARE. MEANINGFUL PROGRESS.</span><span>SECURE PRVITA WORKSPACE</span></footer>
    </main>
  );
}
