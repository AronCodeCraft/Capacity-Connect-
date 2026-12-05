import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui';
import { signOut } from '../../lib/auth';

export function SignOutButton({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    navigate('/auth/sign-in', { replace: true });
    setSigningOut(false);
  }

  return (
    <Button
      type="button"
      variant={variant}
      onClick={handleSignOut}
      disabled={signingOut}
      className="w-full"
    >
      {signingOut ? 'Signing out…' : 'Sign out'}
    </Button>
  );
}
