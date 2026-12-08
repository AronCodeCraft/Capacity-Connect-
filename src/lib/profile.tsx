import type { ReactNode } from 'react';
import { ProfileContext } from './profileContext';
import type { CurrentProfile } from './profileContext';

export function ProfileProvider({
  profile,
  children,
}: {
  profile: CurrentProfile | null;
  children: ReactNode;
}) {
  return (
    <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>
  );
}
