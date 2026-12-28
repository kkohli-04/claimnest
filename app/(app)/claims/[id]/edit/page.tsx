import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ClaimForm } from '@/components/ClaimForm';
import { requireMe } from '@/lib/auth';
import { getClaim } from '@/lib/claims';
import { canEdit, canView } from '@/lib/rules';

export const metadata: Metadata = { title: 'Change claim' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe();
  const claim = await getClaim((await params).id);
  if (!claim || !canView(me, claim)) notFound();
  if (!canEdit(me, claim)) redirect(`/claims/${claim.id}`);
  return <div className="narrow"><h1>Change claim {claim.number}</h1><ClaimForm claim={claim} /></div>;
}
