"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Архів"], ["/lists", "Мої списки"], ["/for-you", "Для тебе"]] as const;

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Головне меню">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
