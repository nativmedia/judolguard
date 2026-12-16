import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoIkon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <path d="M16 2.5 4.5 7v8.6c0 7 4.9 12.4 11.5 14 6.6-1.6 11.5-7 11.5-14V7L16 2.5Z" className="fill-primary" />
      <path
        d="m11 16.4 3.4 3.4 6.8-7.4"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary-foreground"
      />
    </svg>
  );
}

export function Logo({ href = "/", className, ringkas = false }: { href?: string; className?: string; ringkas?: boolean }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoIkon />
      <span className={cn("text-lg", ringkas && "hidden sm:inline")}>
        Judol<span className="text-primary">Guard</span>
      </span>
    </Link>
  );
}
