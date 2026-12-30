"use client";
import { motion } from "motion/react";
import { useId } from "react";
import { NETWORK_NAMES, type Network } from "@/lib/posts/types";
import { NetworkIcon } from "./NetworkIcon";

type Props = { networks: Network[]; value: Network; onChange: (n: Network) => void; panelId: string; flag?: (n: Network) => React.ReactNode };

export function Tabs({ networks, value, onChange, panelId, flag }: Props) {
  const line = useId();
  function key(e: React.KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = networks[(networks.indexOf(value) + step + networks.length) % networks.length];
    onChange(n);
    document.getElementById(`${panelId}-${n}`)?.focus();
  }
  return (
    <div className="tabs" role="tablist" aria-label="Redes" onKeyDown={key}>
      {networks.map((n) => (
        <button key={n} id={`${panelId}-${n}`} type="button" role="tab" className="tab" aria-selected={n === value} aria-controls={panelId} tabIndex={n === value ? 0 : -1} onClick={() => onChange(n)}>
          <NetworkIcon network={n} />{NETWORK_NAMES[n]}{flag?.(n)}
          {n === value && <motion.i layoutId={line} transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
        </button>
      ))}
    </div>
  );
}
