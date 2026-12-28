import type { Metadata } from 'next';
import { ClaimForm } from '@/components/ClaimForm';
import { requireMe } from '@/lib/auth';

export const metadata: Metadata = { title: 'New claim' };

export default async function Page() {
  await requireMe();
  return <div className="narrow"><h1>New claim</h1><ClaimForm /></div>;
}
