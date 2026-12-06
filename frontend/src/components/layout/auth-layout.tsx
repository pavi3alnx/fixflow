import type { ReactNode } from 'react';
import { Logo } from '../shared/logo';
import loginArt from '../../assets/login-imgAsideLeftArchitecturalBrandPanel.svg';
import registrationArt from '../../assets/registration-imgAsideLeftArchitecturalBrandPanel.svg';
import verificationArt from '../../assets/verification-imgAsideLeftArchitecturalBrandPanel.svg';
import shield from '../../assets/registration-imgContainer.svg';
export function AuthLayout({
  children,
  mode = 'login',
}: {
  children: ReactNode;
  mode?: 'login' | 'registration' | 'verification' | 'landing';
}) {
  const registration = mode === 'registration';
  const verification = mode === 'verification';
  return (
    <div className={`auth-layout auth-${mode}`}>
      <aside className="brand-panel">
        <img
          className="brand-art"
          src={
            registration
              ? registrationArt
              : verification
                ? verificationArt
                : loginArt
          }
          alt=""
          aria-hidden="true"
        />
        <Logo />
        <div className="brand-story">
          <h2>
            Better spaces.
            <br />
            Better campus life.
          </h2>
          <p>
            {registration
              ? 'Create a verified reporter account to submit maintenance requests, upload evidence photos, and confirm completed repairs across campus.'
              : verification
                ? 'Account verification ensures every maintenance request is linked to an authenticated university member.'
                : 'Centralized campus maintenance reporting, dispatch, and resolution tracking for students, faculty, technicians, and facilities operations.'}
          </p>
        </div>
        <footer className="brand-footer">
          {registration ? (
            <p className="flex items-center gap-2">
              <img src={shield} width="18" height="18" alt="" />
              Public registration provisions Reporter access only.
            </p>
          ) : verification ? (
            <p className="mono">STEP 2 OF 2 · EMAIL VERIFICATION</p>
          ) : (
            <>
              <div>
                <span>CAMPUS SERVICES</span>
                <p>Report and track issues</p>
              </div>
              <div>
                <span>FIXFLOW</span>
                <p>Maintenance workspace</p>
              </div>
            </>
          )}
        </footer>
      </aside>
      <main id="main-content" tabIndex={-1} className="auth-main">
        <div className="auth-content">{children}</div>
      </main>
    </div>
  );
}
