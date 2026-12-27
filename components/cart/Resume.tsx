"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { goals, reachGoal } from "@/lib/metrika";
import { site } from "@/lib/site";
import type { CartItem } from "@/lib/types";

const key = "ht.checkout.v1";
type Draft = { id: string; url: string; at: number; items: CartItem[]; form: Record<string,string> };
export function remember(id: string, url: string, items: CartItem[], fields: Record<string,unknown>) {
  try {
    const form = Object.fromEntries(Object.entries(fields).filter(([,v]) => typeof v === "string"));
    sessionStorage.setItem(key, JSON.stringify({id:String(id),url,items,form,at:Date.now()}));
  } catch { /* Хранилище отключено */ }
}
function read(): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) || "null");
    if (d && Date.now()-d.at < 3600000 && /^https:\/\//.test(d.url)) return d;
    sessionStorage.removeItem(key);
  } catch {}
  return null;
}
export function forget() {
  try { sessionStorage.removeItem(key); } catch {}
}
export function Resume({id, paid, event, edit}: {
  id?:string; paid?:boolean; event?:"payment_cancel"|"payment_return_error"; edit?:(form:Draft["form"])=>void
}) {
  const router = useRouter();
  const [draft,setDraft] = useState<Draft|null>(null);
  const [state,setState] = useState("");
  useEffect(()=>{
    const d=read();
    if (!d || (id && d.id!==id)) return;
    if (paid) { forget(); return; }
    if (event) {
      try {
        const flag=key+event+d.id;
        if (!sessionStorage.getItem(flag)) { reachGoal(event); sessionStorage.setItem(flag,"1"); }
      } catch {}
    }
    const timer=setTimeout(()=>setDraft(d),0);
    return ()=>clearTimeout(timer);
  },[id,paid,event]);
  if (!draft || paid) return null;
  async function check(d:Draft, resume:boolean) {
    if (Date.now()-d.at >= 3600000) { forget(); setDraft(null); return; }
    setState("checking");
    try {
      const r=await fetch("/api/orders/resume",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:d.id,url:d.url})});
      const {state:result}=await r.json();
      if (result==="paid") { forget(); router.replace("/order/success?order="+encodeURIComponent(d.id)); return; }
      if (result==="pending" && resume) {
        reachGoal(goals.paymentRetry);
        window.location.assign(d.url);
        return;
      }
      if (!resume && edit && (result==="pending" || result==="closed") && !useCart.getState().items.length) {
        edit(d.form);
        useCart.setState({items:d.items});
        forget();
        return;
      }
      setState("blocked");
    } catch { setState("blocked"); }
  }
  return <section className="mb-5 rounded-3xl bg-paper p-5 text-ink">
    <h2 className="text-2xl">Заказ №{draft.id}</h2>
    <p className="my-3">Если деньги списались, дождитесь подтверждения. Повторно оплачивать не нужно.</p>
    {state==="blocked" ? <p role="alert">Оплата по этой ссылке недоступна. Уточните статус заказа по телефону <a className="underline" href={site.phoneHref}>{site.phone}</a>.</p> :
    <button type="button" className="btn btn-strap" disabled={!!state} onClick={()=>check(draft,true)}>{state==="checking"?"Проверяем…":"Продолжить оплату"}</button>}
    {edit && <button type="button" disabled={state==="checking"} className="btn btn-ghost mt-2" onClick={()=>check(draft,false)}>Изменить и оформить заново</button>}
  </section>;
}
