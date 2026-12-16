"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Muat ulang data halaman secara berkala selama komponen ini tampil (mis. saat pemeriksaan berjalan). */
export function SegarkanOtomatis({ detik = 5 }: { detik?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, detik * 1000);
    return () => clearInterval(t);
  }, [router, detik]);
  return null;
}
