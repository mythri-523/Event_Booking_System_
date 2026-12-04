"use client";
import {useSearchParams} from "next/navigation";
import EventsListing from "./listing";
export default function EventsSearch(){const params=useSearchParams();const q=params.get("q")||"",category=params.get("category")||"";return <EventsListing key={`${q}:${category}`} initialQ={q} initialCategory={category}/>}
