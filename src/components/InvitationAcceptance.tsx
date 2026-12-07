import { FormEvent, useEffect, useState } from 'react';
import { acceptInvitation, ApiError, validateInvitation } from '../lib/api';
import styles from './InvitationAcceptance.module.css';

type PageState = 'checking' | 'ready' | 'invalid' | 'error' | 'success';

export default function InvitationAcceptance({ token, onReturnToLogin }: { token: string; onReturnToLogin: () => void }) {
  const [state, setState] = useState<PageState>('checking');
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setState('invalid'); return; }
    validateInvitation(token).then((result) => {
      setExpiresAt(result.expiresAt);
      setState('ready');
    }).catch((caught: unknown) => {
      if (caught instanceof ApiError && caught.status === 400) setState('invalid');
      else { setError('We could not verify this invitation. Check your connection and try again.'); setState('error'); }
    });
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const bytes = new TextEncoder().encode(password).length;
    if (bytes < 12 || bytes > 1024) { setError('Use a password between 12 and 1024 UTF-8 bytes.'); return; }
    if (password !== confirmation) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try {
      await acceptInvitation(token, password, confirmation);
      setPassword(''); setConfirmation(''); setState('success');
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400 && caught.message.toLowerCase().includes('invitation')) setState('invalid');
      else setError(caught instanceof Error ? caught.message : 'Unable to set your password. Please try again.');
    } finally { setBusy(false); }
  }

  return <main className={styles.page}>
    <header className={styles.header}><a className={styles.brand} href="/" aria-label="Prvita sign in"><span className={styles.brandMark}>P</span><span>prvita<span className={styles.period}>.</span></span></a><span className={styles.secure}>SECURE PATIENT PORTAL</span></header>
    <section className={styles.card} aria-live="polite">
      {state === 'checking' && <div className={styles.statePanel}><span className={styles.spinner} aria-hidden="true" /><h1>Checking your invitation</h1><p>Please wait while we verify this secure link.</p></div>}
      {state === 'ready' && <>
        <p className={styles.eyebrow}>PATIENT ACCOUNT SETUP</p><h1>Create your password</h1><p className={styles.intro}>Choose a secure password to finish setting up your Prvita patient account.</p>
        <form className={styles.form} onSubmit={submit} noValidate>
          <label htmlFor="new-password">New password</label><div className={styles.passwordField}><input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} aria-describedby="password-requirements" required /><button type="button" className={styles.visibility} onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? 'Hide' : 'Show'}</button></div>
          <p id="password-requirements" className={styles.requirements}>Use at least 12 characters. Your password is case-sensitive and is not changed automatically.</p>
          <label htmlFor="confirm-password">Confirm password</label><div className={styles.passwordField}><input id="confirm-password" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={busy} required /><button type="button" className={styles.visibility} onClick={() => setShowConfirmation((visible) => !visible)} aria-label={showConfirmation ? 'Hide confirmation' : 'Show confirmation'} aria-pressed={showConfirmation}>{showConfirmation ? 'Hide' : 'Show'}</button></div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Setting up account…' : 'Set password'}<span aria-hidden="true">→</span></button>
        </form>
        {expiresAt && <p className={styles.expiry}>This invitation expires {new Date(expiresAt).toLocaleString()}.</p>}
      </>}
      {state === 'invalid' && <div className={styles.statePanel}><span className={styles.stateIcon} aria-hidden="true">!</span><p className={styles.eyebrow}>INVITATION UNAVAILABLE</p><h1>This link is no longer valid</h1><p>The invitation may have expired, already been used, or been replaced. Ask your care team to send a new invitation.</p></div>}
      {state === 'error' && <div className={styles.statePanel}><span className={styles.stateIcon} aria-hidden="true">!</span><p className={styles.eyebrow}>TEMPORARY ISSUE</p><h1>We could not verify the link</h1><p>{error}</p><button className={styles.primary} type="button" onClick={() => { setState('checking'); setError(''); validateInvitation(token).then((result) => { setExpiresAt(result.expiresAt); setState('ready'); }).catch((caught: unknown) => { if (caught instanceof ApiError && caught.status === 400) setState('invalid'); else { setError('We could not verify this invitation. Check your connection and try again.'); setState('error'); } }); }}>Try again <span aria-hidden="true">→</span></button></div>}
      {state === 'success' && <div className={styles.statePanel}><span className={styles.successIcon} aria-hidden="true">✓</span><p className={styles.eyebrow}>SETUP COMPLETE</p><h1>Your password is ready</h1><p>Your patient account is active. Sign in with your email address and new password to continue.</p><button className={styles.primary} type="button" onClick={onReturnToLogin}>Return to sign in <span aria-hidden="true">→</span></button></div>}
      {state !== 'checking' && state !== 'success' && <button className={styles.textButton} type="button" onClick={onReturnToLogin}>Return to sign in</button>}
    </section>
    <footer className={styles.footer}><span>PERSONAL CARE. MEANINGFUL PROGRESS.</span><span>Your invitation link can only be used once.</span></footer>
  </main>;
}
