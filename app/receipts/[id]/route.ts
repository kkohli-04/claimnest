import { getMe } from '@/lib/auth';
import { getClaim } from '@/lib/claims';
import { one } from '@/lib/db';
import { canView } from '@/lib/rules';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  const claim = me && (await getClaim((await params).id));
  const file = claim && canView(me, claim) && (await one<{ mime: string; bytes: Buffer }>('SELECT mime, bytes FROM receipts WHERE claim_id = $1', [claim.id]));
  if (!file) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: { 'Content-Type': file.mime, 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:", 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' },
  });
}
