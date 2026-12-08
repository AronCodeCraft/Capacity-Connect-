import { createContext, useContext } from 'react';
import type { Role } from './navigation';

export type CurrentProfile = {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  initials: string;
};

export const ProfileContext = createContext<CurrentProfile | null>(null);

export function useProfile() {
  return useContext(ProfileContext);
}
