import { Suspense } from "react";
import EventsSearch from "./search";
export default function EventsPage(){return <Suspense fallback={<main className="min-h-screen bg-[#080a12] p-8 text-white">Loading events…</main>}><EventsSearch/></Suspense>}
