import { NextResponse } from "next/server";
import { db } from "@/lib/db";import {requireUser} from "@/lib/auth";import {errorResponse} from "@/lib/http";
export async function GET(){try{const user=await requireUser();const bookings=await db.booking.findMany({where:{userId:user.id},include:{event:{select:{title:true,venue:true,city:true,startsAt:true,posterUrl:true}},payments:{select:{status:true,amountPaise:true}}},orderBy:{createdAt:"desc"}});return NextResponse.json({bookings})}catch(e){return errorResponse(e)}}
