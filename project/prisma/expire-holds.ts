import { PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
const db=new PrismaClient();
async function main(){const events=await db.hold.findMany({where:{status:"ACTIVE",expiresAt:{lte:new Date()}},select:{eventId:true},distinct:["eventId"]});let count=0;for(const e of events){count+=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT "eventId" FROM "EventInventory" WHERE "eventId"=${e.eventId} FOR UPDATE`;const holds=await tx.hold.findMany({where:{eventId:e.eventId,status:"ACTIVE",expiresAt:{lte:new Date()}},select:{id:true,quantity:true}});if(!holds.length)return 0;const changed=await tx.hold.updateMany({where:{id:{in:holds.map(h=>h.id)},status:"ACTIVE"},data:{status:"EXPIRED"}});const releasing=holds.reduce((n,h)=>n+h.quantity,0);if(changed.count)await tx.eventInventory.update({where:{eventId:e.eventId},data:{reserved:{decrement:releasing}}});return changed.count},{isolationLevel:"Serializable"})}console.log(`Expired ${count} holds.`)}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
