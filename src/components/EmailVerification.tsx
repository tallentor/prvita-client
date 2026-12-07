import { FormEvent, useRef, useState } from 'react';
import { ApiError, resendVerification, verifyEmail } from '../lib/api';
import InvitationAcceptance from './InvitationAcceptance';
import styles from './InvitationAcceptance.module.css';

export default function EmailVerification({ token, invitation }: { token: string; invitation: string }) {
  const [state, setState] = useState<'ready' | 'verifying' | 'success' | 'invalid' | 'error' | 'resend'>(token ? 'ready' : 'invalid');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const verificationStarted = useRef(false);
  async function confirmVerification() {
    if (!token || verificationStarted.current) return;
    verificationStarted.current = true;
    setBusy(true); setMessage('');
    setState('verifying');
    try { await verifyEmail(token); setState('success'); }
    catch (error) {
      setMessage(error instanceof ApiError && error.status === 400
        ? 'This verification link is invalid or has expired.'
        : 'We could not verify this link. Check your connection and try again.');
      setState(error instanceof ApiError && error.status === 400 ? 'invalid' : 'error');
    } finally { setBusy(false); }
  }
  async function resend(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try { const result = await resendVerification(email); setMessage(result.message); }
    catch (error) { setMessage(error instanceof ApiError && error.status === 429 ? error.message : 'Unable to send the email right now. Please try again later.'); }
    finally { setBusy(false); }
  }
  if (state === 'success' && invitation) return <InvitationAcceptance token={invitation} onReturnToLogin={() => { window.location.href = '/'; }} />;
  return <main className={styles.page}><header className={styles.header}><a className={styles.brand} href="/" aria-label="Prvita sign in"><span className={styles.brandMark}>P</span><span>prvita<span className={styles.period}>.</span></span></a><span className={styles.secure}>SECURE PATIENT PORTAL</span></header><section className={styles.card} aria-live="polite">
    {state === 'ready' && <div className={styles.statePanel}><p className={styles.eyebrow}>EMAIL VERIFICATION</p><h1>Confirm your email address</h1><p>Continue to verify this email and finish setting up your account.</p><button className={styles.primary} type="button" onClick={confirmVerification} disabled={busy}>{busy ? 'Verifying…' : 'Verify email'}</button></div>}
    {state === 'success' && <div className={styles.statePanel}><span className={styles.successIcon}>✓</span><p className={styles.eyebrow}>EMAIL VERIFIED</p><h1>Your email is verified</h1><p>Continue to create your password.</p></div>}
    {state === 'invalid' && <div className={styles.statePanel}><span className={styles.stateIcon}>!</span><p className={styles.eyebrow}>VERIFICATION UNAVAILABLE</p><h1>This link is invalid or expired</h1><p>{message || 'Request a new verification email to continue.'}</p><button className={styles.primary} type="button" onClick={() => setState('resend')}>Resend verification email</button></div>}
    {state === 'resend' && <div className={styles.statePanel}><p className={styles.eyebrow}>RESEND EMAIL</p><h1>Request a new link</h1><p>Enter your email address. We’ll send a link if an unverified invited account matches it.</p><form onSubmit={resend}><label htmlFor="verify-email">Email address</label><input id="verify-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={191}/><button className={styles.primary} disabled={busy}>{busy ? 'Sending…' : 'Send verification email'}</button></form>{message && <p role="status">{message}</p>}</div>}
    {state === 'verifying' && <div className={styles.statePanel}><span className={styles.spinner} aria-hidden="true" /><p className={styles.eyebrow}>EMAIL VERIFICATION</p><h1>Verifying your email</h1><p role="status">Please wait while we confirm this secure link.</p></div>}
    {state === 'error' && <div className={styles.statePanel}><span className={styles.stateIcon}>!</span><p className={styles.eyebrow}>TEMPORARY ISSUE</p><h1>We could not verify the link</h1><p>{message}</p><button className={styles.primary} type="button" onClick={() => { verificationStarted.current = false; void confirmVerification(); }}>Try again</button></div>}
  </section><footer className={styles.footer}><span>PERSONAL CARE. MEANINGFUL PROGRESS.</span><span>Secure account setup</span></footer></main>;
}
