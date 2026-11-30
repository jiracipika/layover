"use client";

import { useEffect } from "react";

/** Registers the offline service worker in production builds only. */
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // offline support is a bonus; never break the page over it
    });
  }, []);
  return null;
}
