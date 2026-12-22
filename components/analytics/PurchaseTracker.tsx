"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { YM_ID, goals, pushEcommerce, reachGoal, type EcommerceProduct } from "@/lib/metrika";

export function PaymentRefresh() {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = setInterval(() => {
      if (++count >= 12) clearInterval(timer);
      if (!document.hidden) router.refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  return <button type="button" className="btn btn-strap mb-4" onClick={() => router.refresh()}>Проверить оплату</button>;
}

const sent = new Set<string>();

export function PurchaseTracker({ orderId, total, products }: { orderId: string; total: number; products: EcommerceProduct[] }) {
  useEffect(() => {
    if (!YM_ID) return;
    const key = "ym-purchase-" + orderId;
    let attempts = 0;
    const timer = setInterval(() => {
      if (++attempts >= 100) clearInterval(timer);
      if (!window.ym) return;
      clearInterval(timer);
      if (sent.has(key)) return;
      try { if (localStorage.getItem(key) || sessionStorage.getItem(key)) return; } catch {}
      pushEcommerce("purchase", products, orderId);
      reachGoal(goals.orderPaid, { order_price: total });
      sent.add(key);
      try { localStorage.setItem(key, "1"); } catch {
        try { sessionStorage.setItem(key, "1"); } catch {}
      }
    }, 150);
    return () => clearInterval(timer);
  }, [orderId, total, products]);
  return null;
}
