"use client";
import { LogOut } from "lucide-react";
import { keluar } from "@/app/actions";
import { AvatarChannel } from "@/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function MenuPengguna({ nama, email, avatarUrl }: { nama: string | null; email: string | null; avatarUrl: string | null }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-label="Menu akun">
        <AvatarChannel nama={nama ?? email ?? "?"} url={avatarUrl} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>
          <div className="truncate font-medium">{nama ?? "Kreator"}</div>
          {email ? <div className="truncate text-xs font-normal text-muted-foreground">{email}</div> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <form action={keluar}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut /> Keluar
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
