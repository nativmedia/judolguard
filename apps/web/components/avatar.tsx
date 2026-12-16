import { cn } from "@/lib/utils";

/** Avatar bundar: foto bila ada, selain itu inisial di atas warna lembut. */
export function AvatarChannel({ nama, url, className }: { nama: string; url: string | null; className?: string }) {
  const inisial =
    nama
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((k) => k[0]!.toUpperCase())
      .join("") || "?";
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" referrerPolicy="no-referrer" className={cn("size-8 shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground",
        className,
      )}
    >
      {inisial}
    </span>
  );
}
