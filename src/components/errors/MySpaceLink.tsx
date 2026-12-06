"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { btnSecondaryLg } from "@/components/marketing/styles";
import { hasSession } from "./has-session";

export function MySpaceLink() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let active = true;
    hasSession().then((ok) => {
      if (active) setConnected(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!connected) return null;
  return (
    <Link href="/select" className={btnSecondaryLg}>
      Mon espace
    </Link>
  );
}
