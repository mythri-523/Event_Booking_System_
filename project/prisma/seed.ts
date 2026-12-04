import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main(){
 const email=process.env.SEED_ORGANIZER_EMAIL||"organizer@example.com",password=process.env.SEED_ORGANIZER_PASSWORD;
 let user=await db.user.findUnique({where:{email}});
 if(!user){if(!password)throw new Error("Set SEED_ORGANIZER_PASSWORD before creating the sample organizer account.");user=await db.user.create({data:{name:"Afterglow Organizer",email,passwordHash:await bcrypt.hash(password,12),role:"ORGANIZER"}})}
 const samples=[{title:"Neon Nights: Live in Mumbai",category:"Live music",venue:"Mahalaxmi Racecourse",city:"Mumbai",startsAt:new Date("2027-01-30T14:30:00Z"),pricePaise:149900,capacity:450,posterUrl:"https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=85",description:"An open-air night of live music, immersive visuals, and the city under the stars. Doors open 90 minutes before the show."},{title:"The Future of Design",category:"Conference",venue:"Jio World Convention Centre",city:"Mumbai",startsAt:new Date("2027-02-13T04:30:00Z"),pricePaise:89900,capacity:300,posterUrl:"https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=85",description:"A day of ideas and conversations with the people shaping what comes next in design."},{title:"Midnight in the Garden",category:"Experiences",venue:"The Conservatory",city:"Bengaluru",startsAt:new Date("2027-02-20T14:00:00Z"),pricePaise:120000,capacity:120,posterUrl:"https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1200&q=85",description:"An intimate evening surrounded by candlelight, music, and a garden in bloom."}];
 for(const e of samples){const slug=`${e.title.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-${e.city.toLowerCase()}`,{capacity,...eventData}=e;await db.event.upsert({where:{slug},update:{},create:{...eventData,slug,organizerId:user.id,status:"PUBLISHED",inventory:{create:{capacity}}}})}
 console.log(`Seeded ${samples.length} events. Organizer: ${email}`);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
