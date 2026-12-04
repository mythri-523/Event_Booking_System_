"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft,CalendarDays,MapPin,Minus,Plus } from "lucide-react";
type E={id:string;title:string;description:string;category:string;venue:string;city:string;startsAt:string;pricePaise:number;posterUrl:string|null;available:number};
function EventDetailContent(){const {id}=useParams<{id:string}>(),[event,setEvent]=useState<E|null>(null),[qty,setQty]=useState(1),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);useEffect(()=>{fetch(`/api/events/${id}`).then(r=>r.json()).then(d=>setEvent(d.event??null))},[id]);
 async function reserve(){
  setBusy(true);setMsg("");
  try{
   const r=await fetch("/api/holds",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventId:event!.id,quantity:qty})});
   const d=await r.json();
   if(!r.ok)throw Error(d.error);
   // A full navigation avoids leaving a successful reservation stranded if the client transition stalls.
   // eslint-disable-next-line @next/next/no-location-assign-relative-destination
   window.location.assign(`/checkout/${d.hold.id}`);
  }catch(e){setMsg((e as Error).message);setBusy(false)}
 }
 if(!event)return <main className="min-h-screen bg-[#080a12] p-10 text-white"><Link href="/events" className="text-slate-400">← All events</Link><p className="mt-10">Loading event…</p></main>;
 return <main className="min-h-screen bg-[#080a12] px-5 py-8 text-white sm:px-10"><div className="mx-auto max-w-5xl"><Link href="/events" className="inline-flex items-center gap-2 text-sm text-slate-400"><ArrowLeft size={16}/> All events</Link><div className="mt-7 overflow-hidden rounded-3xl border border-white/10 bg-[#11141e]"><div className="h-72 bg-cover bg-center sm:h-[420px]" style={{backgroundImage:`linear-gradient(180deg,transparent,rgba(8,10,18,.18)),url(${event.posterUrl||"https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=85"})`}}/><div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[1fr_300px]"><div><span className="text-xs font-semibold tracking-widest text-violet-300">{event.category.toUpperCase()}</span><h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{event.title}</h1><p className="mt-5 flex items-center gap-2 text-sm text-slate-300"><CalendarDays size={16}/>{new Date(event.startsAt).toLocaleString("en-IN",{dateStyle:"full",timeStyle:"short"})}</p><p className="mt-3 flex items-center gap-2 text-sm text-slate-300"><MapPin size={16}/>{event.venue}, {event.city}</p><p className="mt-8 whitespace-pre-line text-sm leading-7 text-slate-400">{event.description}</p><p className="mt-8 text-xs text-slate-500">Reservations are held for 2 minutes while you complete checkout.</p></div><aside className="h-fit rounded-2xl border border-white/10 bg-white/[.03] p-5"><p className="text-xs text-slate-400">TICKET PRICE</p><p className="mt-1 text-2xl font-semibold">₹{(event.pricePaise/100).toLocaleString("en-IN")}<span className="text-xs font-normal text-slate-500"> / ticket</span></p><p className="mt-2 text-xs text-slate-500">{event.available} tickets available</p><div className="mt-6 flex items-center justify-between rounded-xl border border-white/10 p-2"><button onClick={()=>setQty(Math.max(1,qty-1))} className="grid size-9 place-items-center rounded-lg bg-white/5"><Minus size={15}/></button><span className="text-sm font-medium">{qty} {qty===1?"ticket":"tickets"}</span><button onClick={()=>setQty(Math.min(8,event.available,qty+1))} className="grid size-9 place-items-center rounded-lg bg-white/5"><Plus size={15}/></button></div><div className="mt-4 flex justify-between border-t border-white/10 pt-4 text-sm"><span className="text-slate-400">Total</span><b>₹{(qty*event.pricePaise/100).toLocaleString("en-IN")}</b></div><button disabled={busy||event.available<1} onClick={reserve} className="mt-5 w-full rounded-xl bg-violet-500 py-3 text-sm font-semibold transition hover:bg-violet-400 disabled:opacity-50">{busy?"Reserving…":"Reserve tickets"}</button>{msg&&<p className="mt-3 text-xs text-red-300">{msg} {msg.includes("Sign in")&&<Link href="/login" className="underline">Log in</Link>}</p>}</aside></div></div></div></main>
}
export default function EventDetail(){return <Suspense fallback={<main className="min-h-screen bg-[#080a12] p-8 text-white">Loading event…</main>}><EventDetailContent/></Suspense>}

