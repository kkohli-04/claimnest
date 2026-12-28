/** Who may do what. Every page and action asks these functions, so the rules live in one place. */
export type Role = 'employee' | 'manager' | 'admin';
export type Status = 'pending' | 'needs_info' | 'approved' | 'rejected' | 'paid';

export type Actor = { id: string; role: Role };
export type ClaimFacts = { userId: string; managerId: string | null; status: Status };

const runsTeam = (a: Actor, c: ClaimFacts) => a.role === 'admin' || (a.role === 'manager' && c.managerId === a.id);

export const canView = (a: Actor, c: ClaimFacts) => c.userId === a.id || runsTeam(a, c);
/** Nobody decides on their own claim, not even an admin. */
export const canDecide = (a: Actor, c: ClaimFacts) => c.status === 'pending' && c.userId !== a.id && runsTeam(a, c);
export const canEdit = (a: Actor, c: ClaimFacts) => c.userId === a.id && (c.status === 'pending' || c.status === 'needs_info');
export const canPay = (a: Actor, c: ClaimFacts) => a.role === 'admin' && c.status === 'approved';

export const STATUS_LABEL: Record<Status, string> = {
  pending: 'Waiting for approval', needs_info: 'Needs changes', approved: 'Approved, to be paid', rejected: 'Rejected', paid: 'Paid',
};
export const ROLE_LABEL: Record<Role, string> = { employee: 'Employee', manager: 'Manager', admin: 'Admin' };
