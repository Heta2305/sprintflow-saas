export type MembershipRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'pro';
}

export interface WorkspaceSession {
  user: AuthUser;
  organization: Organization;
  role: MembershipRole;
}

export interface UserOrganization extends Organization {
  role: MembershipRole;
}

export interface RegisterResponse {
  requiresVerification: true;
  email: string;
}
