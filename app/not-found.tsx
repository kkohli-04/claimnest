import Link from 'next/link';
import { Gate } from '@/components/Gate';

export default function NotFound() {
  return <Gate><h1>This page is not here</h1><p>It may have been removed, or you may not have access to it.</p><p><Link className="button" href="/home">Go to home</Link></p></Gate>;
}
