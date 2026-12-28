'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { logOut } from '@/app/actions';

type Item = { href: string; label: string; count?: number };
export function Nav({ company, name, role, items }: { company: string; name: string; role: string; items: Item[] }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  const links = (
    <nav aria-label="Main">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={path === i.href || path === `${i.href}/new` ? 'page' : undefined}>
          {i.label}{!!i.count && <span className="badge">{i.count}<span className="sr"> waiting</span></span>}
        </Link>
      ))}
    </nav>
  );
  const who = <div className="who"><p className="strong">{name}</p><p>{role}</p><form action={logOut}><button>Log out</button></form></div>;
  const waiting = items.reduce((n, i) => n + (i.count ?? 0), 0);
  return (
    <header className="spine">
      <div className="brand"><b>{company}</b><span>Expenses</span></div>
      {links}
      {who}
      <details className="menu" ref={menu}>
        <summary><b>{company}</b><span className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>{waiting > 0 && <span className="badge">{waiting}<span className="sr"> waiting</span></span>}Menu</span></summary>
        <div>{links}{who}</div>
      </details>
    </header>
  );
}
