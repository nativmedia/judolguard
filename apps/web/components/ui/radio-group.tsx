"use client";
import * as React from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root className={cn("grid gap-3", className)} {...props} />;
}

/** Pilihan berbentuk kartu: judul + deskripsi. */
export function RadioCard({
  className,
  judul,
  deskripsi,
  lencana,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item> & {
  judul: React.ReactNode;
  deskripsi?: React.ReactNode;
  lencana?: React.ReactNode;
}) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "group flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-primary/5",
        className,
      )}
      {...props}
    >
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-input group-data-[state=checked]:border-primary">
        <RadioGroupPrimitive.Indicator className="size-2 rounded-full bg-primary" />
      </span>
      <span className="grid gap-1">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {judul}
          {lencana}
        </span>
        {deskripsi ? <span className="text-sm text-muted-foreground">{deskripsi}</span> : null}
      </span>
    </RadioGroupPrimitive.Item>
  );
}
