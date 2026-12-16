import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="border-b border-warning/40 bg-warning/12 px-4 py-2 text-center text-xs sm:text-sm">
      <FlaskConical className="mr-1.5 inline size-4 -translate-y-px" />
      <strong>Mode demo</strong>: data contoh, tidak terhubung ke YouTube. Tombol aksi tidak mengubah apa pun.
    </div>
  );
}
