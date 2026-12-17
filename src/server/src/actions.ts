import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as s from "./schema";

const ok = z.object({ ok: z.literal(true)});
const idRes = z.object({ id: z.number()});
const str = (n=200)=>z.string().max(n).default("");
function dstr(offset:number){ const d=new Date(); d.setDate(d.getDate()+offset); return d.toISOString().slice(0,10);}

export const Actions = {
getState: defineAction({
description:"读取资料、全部旅行及行程预订预算打包想去清单",
request:z.object({}),
response:z.object({
profile:z.object({nickname:z.string(),homeCity:z.string(),style:z.string(),onboarded:z.boolean()}),
trips:z.array(z.object({id:z.number(),title:z.string(),destination:z.string(),startDate:z.string(),endDate:z.string(),travelers:z.string(),budget:z.number(),currency:z.string(),note:z.string(),isExample:z.boolean()})),
itinerary:z.array(z.object({id:z.number(),tripId:z.number(),date:z.string(),time:z.string(),title:z.string(),place:z.string(),kind:z.string(),note:z.string(),done:z.boolean(),isExample:z.boolean()})),
bookings:z.array(z.object({id:z.number(),tripId:z.number(),kind:z.string(),title:z.string(),date:z.string(),time:z.string(),code:z.string(),detail:z.string(),amount:z.number(),status:z.string(),isExample:z.boolean()})),
expenses:z.array(z.object({id:z.number(),tripId:z.number(),date:z.string(),category:z.string(),title:z.string(),amount:z.number(),note:z.string(),isExample:z.boolean()})),
packing:z.array(z.object({id:z.number(),tripId:z.number(),category:z.string(),title:z.string(),done:z.boolean(),isExample:z.boolean()})),
wishlist:z.array(z.object({id:z.number(),tripId:z.number(),title:z.string(),place:z.string(),priority:z.string(),note:z.string(),done:z.boolean(),isExample:z.boolean()})),
}),
async handler(ctx){
const db=ctx.db<typeof s>();
const [p]=await db.select().from(s.profile).where(eq(s.profile.id,1));
const trips=await db.select().from(s.trips).orderBy(asc(s.trips.startDate),asc(s.trips.id));
const itinerary=await db.select().from(s.itinerary).orderBy(asc(s.itinerary.date),asc(s.itinerary.time),asc(s.itinerary.id));
const bookings=await db.select().from(s.bookings).orderBy(asc(s.bookings.date),asc(s.bookings.time));
const expenses=await db.select().from(s.expenses).orderBy(asc(s.expenses.date),asc(s.expenses.id));
const packing=await db.select().from(s.packing).orderBy(asc(s.packing.category),asc(s.packing.id));
const wishlist=await db.select().from(s.wishlist).orderBy(asc(s.wishlist.id));
return {
profile:{nickname:p?.nickname??"",homeCity:p?.homeCity??"",style:p?.style??"",onboarded:!!p?.onboarded},
trips:trips.map(t=>({...t,isExample:!!t.isExample,createdAt:undefined})).map(({createdAt:_c,...t})=>t),
itinerary:itinerary.map(x=>({...x,done:!!x.done,isExample:!!x.isExample})),
bookings:bookings.map(x=>({...x,isExample:!!x.isExample})),
expenses:expenses.map(x=>({...x,isExample:!!x.isExample})),
packing:packing.map(x=>({...x,done:!!x.done,isExample:!!x.isExample})),
wishlist:wishlist.map(x=>({...x,done:!!x.done,isExample:!!x.isExample})),
};
}}),

saveProfile: defineAction({description:"保存首次引导或个人旅行偏好",request:z.object({nickname:str(60),homeCity:str(60),style:str(120)}),response:ok,
async handler(ctx,a):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();const [p]=await db.select().from(s.profile).where(eq(s.profile.id,1));
if(p) await db.update(s.profile).set({...a,onboarded:1}).where(eq(s.profile.id,1)); else await db.insert(s.profile).values({id:1,...a,onboarded:1});
ctx.invalidateQueries();return{ok:true};}}),

createTrip: defineAction({description:"新建一趟旅行",request:z.object({title:z.string().trim().min(1,"请填旅行名称").max(80),destination:str(80),startDate:str(10),endDate:str(10),travelers:str(80),budget:z.number().min(0).max(100000000).default(0),currency:str(8),note:str(300)}),response:idRes,
async handler(ctx,a){const db=ctx.db<typeof s>();const [r]=await db.insert(s.trips).values({...a,currency:a.currency||"¥"}).returning({id:s.trips.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

updateTrip: defineAction({description:"修改旅行基本信息与预算",request:z.object({id:z.number(),title:z.string().trim().min(1).max(80),destination:str(80),startDate:str(10),endDate:str(10),travelers:str(80),budget:z.number().min(0).max(100000000).default(0),currency:str(8),note:str(300)}),response:ok,
async handler(ctx,a):Promise<z.infer<typeof ok>>{const{id,...rest}=a;await ctx.db<typeof s>().update(s.trips).set({...rest,currency:rest.currency||"¥"}).where(eq(s.trips.id,id));ctx.invalidateQueries();return{ok:true};}}),

deleteTrip: defineAction({description:"删除一趟旅行及其全部明细",request:z.object({id:z.number()}),response:ok,
async handler(ctx,a):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();
await db.delete(s.itinerary).where(eq(s.itinerary.tripId,a.id));await db.delete(s.bookings).where(eq(s.bookings.tripId,a.id));
await db.delete(s.expenses).where(eq(s.expenses.tripId,a.id));await db.delete(s.packing).where(eq(s.packing.tripId,a.id));
await db.delete(s.wishlist).where(eq(s.wishlist.tripId,a.id));await db.delete(s.trips).where(eq(s.trips.id,a.id));
ctx.invalidateQueries();return{ok:true};}}),

addItinerary: defineAction({description:"添加逐日行程安排",request:z.object({tripId:z.number(),date:str(10),time:str(10),title:z.string().trim().min(1,"请填安排").max(120),place:str(120),kind:str(20),note:str(300)}),response:idRes,
async handler(ctx,a){const [r]=await ctx.db<typeof s>().insert(s.itinerary).values(a).returning({id:s.itinerary.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

addBooking: defineAction({description:"手动添加航班酒店等预订",request:z.object({tripId:z.number(),kind:str(20),title:z.string().trim().min(1,"请填预订名称").max(160),date:str(10),time:str(10),code:str(80),detail:str(500),amount:z.number().min(0).max(100000000).default(0),status:str(20)}),response:idRes,
async handler(ctx,a){const [r]=await ctx.db<typeof s>().insert(s.bookings).values(a).returning({id:s.bookings.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

parseBooking: defineAction({description:"解析粘贴的航班酒店确认文本为结构化预订字段，不保存不订票",request:z.object({text:z.string().trim().min(5,"请粘贴确认文本").max(6000)}),
response:z.object({kind:z.string(),title:z.string(),date:z.string(),time:z.string(),code:z.string(),detail:z.string(),amount:z.number()}),
async handler(ctx,a){
const schema=z.object({kind:z.enum(["航班","酒店","火车","门票","租车","其他"]),title:z.string().describe("简洁名称，如 航班 MU123 上海→成都 或 酒店名"),date:z.string().describe("YYYY-MM-DD，没有则空"),time:z.string().describe("HH:MM，没有则空"),code:z.string().describe("确认号/订单号/航班号，没有则空"),detail:z.string().describe("航站楼座位入住退房地址等关键信息拼接"),amount:z.number().describe("总价数字，没有则0")});
return ctx.inference.complete(`从下面用户粘贴的旅行预订确认文本中提取信息。只提取文本中明确出现的内容，不要编造，没有的留空或0。\n\n${a.text}`,{schema});
}}),

addExpense: defineAction({description:"记一笔旅行花费",request:z.object({tripId:z.number(),date:str(10),category:str(20),title:z.string().trim().min(1,"请填花费名称").max(120),amount:z.number().min(0).max(100000000),note:str(200)}),response:idRes,
async handler(ctx,a){const [r]=await ctx.db<typeof s>().insert(s.expenses).values(a).returning({id:s.expenses.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

addPacking: defineAction({description:"添加打包清单物品",request:z.object({tripId:z.number(),category:str(30),title:z.string().trim().min(1).max(80)}),response:idRes,
async handler(ctx,a){const [r]=await ctx.db<typeof s>().insert(s.packing).values(a).returning({id:s.packing.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

addPackingTemplate: defineAction({description:"按模板批量添加打包物品，自动跳过已有同名",request:z.object({tripId:z.number(),items:z.array(z.object({category:z.string().max(30),title:z.string().max(80)})).max(80)}),response:z.object({added:z.number()}),
async handler(ctx,a){const db=ctx.db<typeof s>();const exist=await db.select().from(s.packing).where(eq(s.packing.tripId,a.tripId));const names=new Set(exist.map(x=>x.title));
const fresh=a.items.filter(i=>i.title.trim()&&!names.has(i.title.trim()));let added=0;
for(const i of fresh){await db.insert(s.packing).values({tripId:a.tripId,category:i.category,title:i.title.trim()});added++;}
ctx.invalidateQueries();return{added};}}),

addWishlist: defineAction({description:"添加想去的地方",request:z.object({tripId:z.number(),title:z.string().trim().min(1,"请填想去的地方").max(120),place:str(120),priority:str(20),note:str(300)}),response:idRes,
async handler(ctx,a){const [r]=await ctx.db<typeof s>().insert(s.wishlist).values(a).returning({id:s.wishlist.id});ctx.invalidateQueries();return{id:r?.id??0};}}),

toggle: defineAction({description:"勾选或取消行程打包想去条目",request:z.object({kind:z.enum(["itinerary","packing","wishlist"]),id:z.number(),done:z.boolean()}),response:ok,
async handler(ctx,a):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();const v=a.done?1:0;
if(a.kind==="itinerary")await db.update(s.itinerary).set({done:v}).where(eq(s.itinerary.id,a.id));
else if(a.kind==="packing")await db.update(s.packing).set({done:v}).where(eq(s.packing.id,a.id));
else await db.update(s.wishlist).set({done:v}).where(eq(s.wishlist.id,a.id));
ctx.invalidateQueries();return{ok:true};}}),

deleteRow: defineAction({description:"删除一条行程预订花费打包或想去记录",request:z.object({kind:z.enum(["itinerary","bookings","expenses","packing","wishlist"]),id:z.number()}),response:ok,
async handler(ctx,a):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();
if(a.kind==="itinerary")await db.delete(s.itinerary).where(eq(s.itinerary.id,a.id));
else if(a.kind==="bookings")await db.delete(s.bookings).where(eq(s.bookings.id,a.id));
else if(a.kind==="expenses")await db.delete(s.expenses).where(eq(s.expenses.id,a.id));
else if(a.kind==="packing")await db.delete(s.packing).where(eq(s.packing.id,a.id));
else await db.delete(s.wishlist).where(eq(s.wishlist.id,a.id));
ctx.invalidateQueries();return{ok:true};}}),

loadExamples: defineAction({description:"载入标注示例的旅行数据",request:z.object({}),response:ok,
async handler(ctx):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();
const exist=await db.select().from(s.trips); if(exist.some(t=>t.isExample)) return{ok:true};
const [t]=await db.insert(s.trips).values({title:"示例·大理慢旅行",destination:"大理",startDate:dstr(21),endDate:dstr(24),travelers:"2 人",budget:6000,currency:"¥",note:"示例数据，看懂用法后一键清空。",isExample:1}).returning({id:s.trips.id});
const tid=t?.id??0; if(!tid) return{ok:true};
const itin:[number,string,string,string,string][]=[[21,"09:30","抵达大理，入住古城民宿","大理古城","交通"],[21,"15:00","古城闲逛与咖啡","人民路","景点"],[22,"08:00","环洱海骑行","才村码头","景点"],[23,"10:00","喜洲古镇吃喜洲粑粑","喜洲","美食"],[24,"12:00","退房返程","大理站","交通"]];
for(const[o,time,title,place,kind]of itin)await db.insert(s.itinerary).values({tripId:tid,date:dstr(o),time,title,place,kind,isExample:1});
await db.insert(s.bookings).values([{tripId:tid,kind:"火车",title:"示例·动车前往大理",date:dstr(21),time:"07:40",code:"E123456",detail:"二等座，提前 40 分钟到站",amount:290,status:"已确认",isExample:1},{tripId:tid,kind:"酒店",title:"示例·古城民宿 3 晚",date:dstr(21),time:"14:00",code:"HTL-8899",detail:"含早餐，可免费取消至入住前一天",amount:1280,status:"已确认",isExample:1}]);
await db.insert(s.expenses).values([{tripId:tid,date:dstr(0),category:"交通",title:"示例·往返车票",amount:580,isExample:1},{tripId:tid,date:dstr(0),category:"住宿",title:"示例·民宿订金",amount:1280,isExample:1}]);
for(const[category,title]of[["证件","身份证"],["衣物","防晒衣"],["电子","充电宝"],["洗护","防晒霜"]]as const)await db.insert(s.packing).values({tripId:tid,category,title:"示例·"+title,isExample:1});
for(const[title,place,priority]of[["洱海日出","龙龛码头","必去"],["三塔倒影","崇圣寺三塔","想去"]]as const)await db.insert(s.wishlist).values({tripId:tid,title:"示例·"+title,place,priority,isExample:1});
ctx.invalidateQueries();return{ok:true};}}),

clearExamples: defineAction({description:"一键清空全部示例数据，不影响自己的旅行",request:z.object({}),response:ok,
async handler(ctx):Promise<z.infer<typeof ok>>{const db=ctx.db<typeof s>();
await db.delete(s.itinerary).where(eq(s.itinerary.isExample,1));await db.delete(s.bookings).where(eq(s.bookings.isExample,1));
await db.delete(s.expenses).where(eq(s.expenses.isExample,1));await db.delete(s.packing).where(eq(s.packing.isExample,1));
await db.delete(s.wishlist).where(eq(s.wishlist.isExample,1));await db.delete(s.trips).where(eq(s.trips.isExample,1));
ctx.invalidateQueries();return{ok:true};}}),
} satisfies ActionsModule;
