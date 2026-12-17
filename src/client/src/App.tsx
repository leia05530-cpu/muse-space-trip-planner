import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Trip = State["trips"][number];
const TABS = ["总览","逐日行程","预订汇总","预算花费","打包清单","想去清单"] as const;
type Tab = typeof TABS[number];

const TEMPLATES: Record<string,[string,string][]>={
"通用出行":[["证件","身份证 / 护照"],["证件","银行卡与少量现金"],["衣物","换洗衣物"],["衣物","睡衣"],["电子","手机充电器"],["电子","充电宝"],["洗护","牙刷牙膏"],["洗护","常用药"],["其他","雨伞"],["其他","水杯"]],
"海岛度假":[["衣物","泳衣"],["衣物","沙滩巾"],["洗护","防晒霜"],["洗护","晒后修复"],["其他","墨镜"],["其他","防水袋"],["衣物","拖鞋"],["电子","相机 / 运动相机"]],
"商务出差":[["证件","身份证"],["衣物","正装"],["电子","笔记本电脑"],["电子","电脑充电器"],["其他","名片"],["洗护","剃须 / 化妆包"],["衣物","备用衬衫"]],
"亲子出行":[["证件","孩子证件"],["洗护","湿巾纸巾"],["其他","零食水杯"],["衣物","孩子备用衣物"],["洗护","退烧药与体温计"],["其他","安抚玩具"],["其他","推车 / 背带"]],
"登山徒步":[["衣物","冲锋衣"],["衣物","速干衣裤"],["其他","登山鞋"],["其他","登山杖"],["其他","头灯"],["洗护","防晒与驱蚊"],["其他","能量棒与水袋"],["电子","离线地图"]],
};

function fmtDate(d:string){ if(!d) return "未定日期"; const dt=new Date(d+"T00:00:00"); return `${dt.getMonth()+1}月${dt.getDate()}日 周${"日一二三四五六"[dt.getDay()]}`;}
function daysUntil(d:string){ if(!d) return null; const t=new Date(); t.setHours(0,0,0,0); return Math.round((new Date(d+"T00:00:00").getTime()-t.getTime())/86400000);}
function money(c:string,n:number){ return c+Math.round(n).toLocaleString();}
function dateRange(t:Trip){ if(!t.startDate) return []; const out:string[]=[]; const cur=new Date(t.startDate+"T00:00:00"); const end=t.endDate?new Date(t.endDate+"T00:00:00"):cur; for(let i=0;i<31&&cur<=end;i++){out.push(cur.toISOString().slice(0,10));cur.setDate(cur.getDate()+1);} return out;}

export function App(){
const qc=useQueryClient();
const q=useQuery({queryKey:["state"],queryFn:()=>api.getState({})});
const inv=()=>qc.invalidateQueries({queryKey:["state"]});
const [tab,setTab]=useState<Tab>("总览");
const [tripId,setTripId]=useState<number|null>(null);
const [notice,setNotice]=useState("");
const mut=(fn:()=>Promise<unknown>,msg:string)=>({mutationFn:fn,onSuccess:()=>{setNotice(msg);inv();},onError:(e:Error)=>setNotice("没成功："+e.message)});
const loadEx=useMutation(mut(()=>api.loadExamples({}),"示例已载入，标题都以「示例·」开头。"));
const clearEx=useMutation(mut(()=>api.clearExamples({}),"示例已清空，你自己的旅行不受影响。"));
const delRow=useMutation(mut(async()=>{},"已删除。")); // placeholder replaced below
void delRow;

if(q.isPending) return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]">正在打开旅行管家…</div>;
if(q.error||!q.data) return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]">打开失败，请下拉重试。</div>;
const data=q.data;
const trip=data.trips.find(t=>t.id===tripId)?? data.trips.find(t=>(daysUntil(t.endDate||t.startDate)??-1)>=0)?? data.trips[0]?? null;
const next=[...data.trips].filter(t=>(daysUntil(t.startDate)??-999)>=0).sort((a,b)=>a.startDate.localeCompare(b.startDate))[0];
const ongoing=data.trips.find(t=>{const a=daysUntil(t.startDate),b=daysUntil(t.endDate||t.startDate);return a!==null&&b!==null&&a<=0&&b>=0;});
const hero=ongoing??next??trip;

return <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
<SafeAreaTopScrim backgroundColor="var(--bg)"/>
{!data.profile.onboarded && <Onboarding onDone={inv} loadEx={()=>loadEx.mutate()} setNotice={setNotice}/>}
<div className="mx-auto max-w-6xl md:grid md:grid-cols-[220px_1fr] md:gap-6 px-4 pb-24 md:pb-10">
<aside className="hidden md:block pt-8 sticky top-0 self-start">
<p className="serif text-2xl font-black leading-tight">旅行<br/>行程管家</p>
<p className="text-sm text-[var(--dim)] mt-2">{data.profile.nickname?`${data.profile.nickname} 的下一站`:"把每一趟旅行装进口袋"}</p>
<nav className="mt-6 space-y-1" aria-label="主导航">{TABS.map(t=><button key={t} onClick={()=>setTab(t)} className={`block w-full text-left px-3 py-2.5 rounded-xl ${tab===t?"bg-[var(--navy)] text-white font-bold":"hover:bg-[var(--surface)]"}`}>{t}</button>)}</nav>
<p className="text-xs text-[var(--dim)] mt-8 leading-relaxed">只帮你整理行程与预订，不碰账号、不订票。数据只存在你自己的空间里。</p>
</aside>
<main className="pt-4 md:pt-8 min-w-0">
{/* Hero ticket */}
<section className="ticket rounded-3xl p-5 md:p-7 relative overflow-hidden">
<div className="absolute -right-6 -top-6 w-32 h-32 rounded-full border-4 border-white/15 rotate-12 flex items-center justify-center"><span className="serif font-black text-white/40 -rotate-12">出发</span></div>
{hero? <>
<p className="text-sm text-white/75">{ongoing?"正在旅行中":next?"下一趟旅行":"最近一趟旅行"}{data.profile.homeCity?` · 从 ${data.profile.homeCity} 出发`:""}</p>
<div className="flex items-end gap-4 flex-wrap mt-1">
<h1 className="serif text-3xl md:text-5xl font-black">{hero.destination||hero.title}</h1>
{next&&!ongoing&&<p className="pb-1"><span className="serif text-5xl md:text-6xl font-black text-[#ffb199]">{daysUntil(hero.startDate)}</span> <span className="text-white/85">天后出发</span></p>}
{ongoing&&<p className="serif text-3xl font-black text-[#7be8d4] pb-1">旅途中</p>}
</div>
<p className="mt-1 text-white/85">{hero.title} · {fmtDate(hero.startDate)} — {fmtDate(hero.endDate)}{hero.travelers?` · ${hero.travelers}`:""}</p>
<div className="dash mt-5 pt-4 grid grid-cols-3 gap-3 text-center">
<div><p className="serif text-2xl font-black">{data.itinerary.filter(i=>i.tripId===hero.id).length}</p><p className="text-xs text-white/70">行程安排</p></div>
<div><p className="serif text-2xl font-black">{data.bookings.filter(i=>i.tripId===hero.id).length}</p><p className="text-xs text-white/70">预订确认</p></div>
<div><p className="serif text-2xl font-black">{data.packing.filter(i=>i.tripId===hero.id&&i.done).length}/{data.packing.filter(i=>i.tripId===hero.id).length}</p><p className="text-xs text-white/70">打包进度</p></div>
</div>
</>:<>
<p className="text-sm text-white/75">下一趟旅行</p>
<h1 className="serif text-3xl md:text-5xl font-black mt-1">去哪儿？先建一趟</h1>
<p className="mt-2 text-white/85">建好旅行后，逐日安排、航班酒店、预算和打包清单都挂在它下面，出发倒计时会自动出现在这里。</p>
</>}
</section>

{notice&&<p role="status" className="mt-3 text-sm bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2">{notice}</p>}

{/* Trip switcher */}
{data.trips.length>0&&<div className="flex gap-2 flex-wrap mt-4" aria-label="选择旅行">
{data.trips.map(t=><button key={t.id} onClick={()=>setTripId(t.id)} className={`px-3 py-2 rounded-full border text-sm ${trip?.id===t.id?"bg-[var(--accent)] text-[var(--on-accent)] border-transparent font-bold":"bg-[var(--surface)] border-[var(--border)]"}`}>{t.title}{t.startDate?` · ${fmtDate(t.startDate)}`:""}</button>)}
</div>}

<div className="mt-5">
{tab==="总览"&&<Overview data={data} trip={trip} setTab={setTab} setTripId={setTripId} inv={inv} setNotice={setNotice} loadEx={()=>loadEx.mutate()} clearEx={()=>clearEx.mutate()}/>}
{tab!=="总览"&&!trip&&<Empty text="还没有旅行。先去总览建一趟，或载入示例看看。" action="去总览" onAction={()=>setTab("总览")}/>}
{trip&&tab==="逐日行程"&&<Itinerary data={data} trip={trip} inv={inv} setNotice={setNotice}/>}
{trip&&tab==="预订汇总"&&<Bookings data={data} trip={trip} inv={inv} setNotice={setNotice}/>}
{trip&&tab==="预算花费"&&<Budget data={data} trip={trip} inv={inv} setNotice={setNotice}/>}
{trip&&tab==="打包清单"&&<Packing data={data} trip={trip} inv={inv} setNotice={setNotice}/>}
{trip&&tab==="想去清单"&&<Wishlist data={data} trip={trip} inv={inv} setNotice={setNotice}/>}
</div>
</main>
</div>
{/* Mobile tab bar */}
<nav className="md:hidden fixed bottom-0 inset-x-0 bg-[var(--surface)] border-t border-[var(--border)] pb-safe z-20" aria-label="主导航">
<div className="grid grid-cols-6">{TABS.map(t=><button key={t} onClick={()=>setTab(t)} className={`py-2.5 text-[11px] leading-tight ${tab===t?"text-[var(--accent)] font-black":"text-[var(--dim)]"}`}>{t.replace("逐日","").replace("汇总","").replace("花费","").replace("清单","")}</button>)}</div>
</nav>
</div>;
}

function Onboarding({onDone,loadEx,setNotice}:{onDone:()=>void;loadEx:()=>void;setNotice:(s:string)=>void}){
const [nickname,setNickname]=useState("");const [homeCity,setHomeCity]=useState("");const [style,setStyle]=useState("");
const [skipped,setSkipped]=useState(false);
const save=useMutation({mutationFn:()=>api.saveProfile({nickname,homeCity,style}),onSuccess:onDone,onError:(e:Error)=>setNotice(e.message)});
if(skipped) return null;
return <div className="fixed inset-0 z-40 bg-black/55 flex items-end sm:items-center justify-center p-3">
<div className="bg-[var(--surface)] text-[var(--text)] rounded-3xl max-w-lg w-full p-6 max-h-[92vh] overflow-auto">
<p className="text-sm text-[var(--dim)]">欢迎来到</p>
<h2 className="serif text-3xl font-black mt-1">旅行行程管家</h2>
<p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">给所有爱出发的人：多趟旅行、逐日行程、航班酒店预订汇总、预算花费、打包清单和想去清单，出发倒计时一目了然。只整理、不订票、不碰账号。先花半分钟填你的信息，之后随时能在总览页改。</p>
<div className="space-y-3 mt-4">
<div><label htmlFor="ob-nick">你的昵称</label><input id="ob-nick" {...FIELDS.saveProfile.nickname} value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="例如：小林"/></div>
<div><label htmlFor="ob-city">常住城市（出发地）</label><input id="ob-city" {...FIELDS.saveProfile.homeCity} value={homeCity} onChange={e=>setHomeCity(e.target.value)} placeholder="例如：上海"/></div>
<div><label htmlFor="ob-style">旅行风格（一句话）</label><input id="ob-style" {...FIELDS.saveProfile.style} value={style} onChange={e=>setStyle(e.target.value)} placeholder="例如：慢旅行，爱吃当地小吃"/></div>
</div>
<div className="flex flex-wrap gap-2 mt-5">
<button className="bg-[var(--accent)] text-[var(--on-accent)] font-bold px-4 py-2.5 rounded-xl" onClick={()=>save.mutate()} disabled={save.isPending}>保存并开始</button>
<button className="border border-[var(--border)] px-4 py-2.5 rounded-xl" onClick={()=>{loadEx();save.mutate();}}>载入示例数据看看</button>
<button className="border border-[var(--border)] px-4 py-2.5 rounded-xl" onClick={()=>setSkipped(true)}>先逛逛，跳过</button>
</div>
<p className="text-xs text-[var(--dim)] mt-4">示例数据都以「示例·」开头，看懂用法后可在总览页一键清空，不影响你自己的旅行。你的数据只存在你自己的空间里。</p>
</div>
</div>;
}

function Section({title,action,children}:{title:string;action?:ReactNode;children:ReactNode}){
return <section className="mt-7"><div className="flex items-center justify-between gap-3 border-b-2 border-[var(--text)] pb-2"><h2 className="serif text-xl font-black">{title}</h2>{action}</div><div className="mt-3">{children}</div></section>;
}
function Empty({text,action,onAction}:{text:string;action?:string;onAction?:()=>void}){
return <div className="border border-dashed border-[var(--border)] rounded-2xl p-6 text-center text-[var(--dim)] text-sm bg-[var(--surface)]">{text}{action&&<div className="mt-3"><button className="bg-[var(--accent)] text-[var(--on-accent)] font-bold px-4 py-2 rounded-xl" onClick={onAction}>{action}</button></div>}</div>;
}
function Card({children}:{children:ReactNode}){return <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4">{children}</div>;}

function Overview({data,trip,setTab,setTripId,inv,setNotice,loadEx,clearEx}:{data:State;trip:Trip|null;setTab:(t:Tab)=>void;setTripId:(n:number)=>void;inv:()=>void;setNotice:(s:string)=>void;loadEx:()=>void;clearEx:()=>void}){
const [form,setForm]=useState({title:"",destination:"",startDate:"",endDate:"",travelers:"",budget:"",currency:"¥",note:""});
const [err,setErr]=useState("");
const create=useMutation({mutationFn:()=>api.createTrip({...form,budget:Number(form.budget)||0}),onSuccess:(r)=>{setForm({title:"",destination:"",startDate:"",endDate:"",travelers:"",budget:"",currency:"¥",note:""});setTripId(r.id);setNotice("旅行已建好，去逐日行程排安排吧。");inv();},onError:(e:Error)=>setErr(e.message)});
const del=useMutation({mutationFn:(id:number)=>api.deleteTrip({id}),onSuccess:()=>{setNotice("旅行已删除。");inv();},onError:(e:Error)=>setNotice(e.message)});
const [profile,setProfile]=useState({nickname:data.profile.nickname,homeCity:data.profile.homeCity,style:data.profile.style});
const saveP=useMutation({mutationFn:()=>api.saveProfile(profile),onSuccess:()=>{setNotice("资料已保存。");inv();},onError:(e:Error)=>setNotice(e.message)});
const today=new Date().toISOString().slice(0,10);
const todayItems=data.itinerary.filter(i=>i.date===today);
const upcomingBookings=data.bookings.filter(b=>b.date>=today).slice(0,4);
const hasExample=data.trips.some(t=>t.isExample);
return <>
<Section title="我的旅行" action={<button className="text-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 rounded-full" onClick={loadEx}>载入示例</button>}>
{data.trips.length===0?<Empty text="还没有旅行。在下面建第一趟，或载入示例看看用法。"/>:
<div className="grid sm:grid-cols-2 gap-3">{data.trips.map(t=>{const d=daysUntil(t.startDate);return <Card key={t.id}>
<button className="text-left w-full" onClick={()=>setTripId(t.id)} aria-label={`选择旅行 ${t.title}`}>
<p className="serif font-black text-lg">{t.title}</p>
<p className="text-sm text-[var(--dim)] mt-1">{t.destination||"目的地未填"} · {fmtDate(t.startDate)} — {fmtDate(t.endDate)}{t.travelers?` · ${t.travelers}`:""}</p>
<p className="mt-2 text-sm">{d===null?"":d>0?<span className="text-[var(--accent)] font-black">还有 {d} 天出发</span>:d===0?<span className="text-[var(--teal)] font-black">今天出发！</span>:<span className="text-[var(--dim)]">已出发 / 已结束</span>}
{t.budget>0&&<span className="text-[var(--dim)]"> · 预算 {money(t.currency,t.budget)}，已花 {money(t.currency,data.expenses.filter(e=>e.tripId===t.id).reduce((a,e)=>a+e.amount,0))}</span>}</p>
</button>
<div className="flex gap-2 mt-3 flex-wrap">
<button className="text-sm border border-[var(--border)] px-3 py-1.5 rounded-full" onClick={()=>{setTripId(t.id);setTab("逐日行程");}}>看行程</button>
<button className="text-sm border border-[var(--border)] px-3 py-1.5 rounded-full" onClick={()=>{setTripId(t.id);setTab("预订汇总");}}>预订</button>
<button className="text-sm text-red-500 px-2 py-1.5" aria-label={`删除旅行 ${t.title}`} onClick={()=>del.mutate(t.id)}>删除</button>
</div>
</Card>;})}</div>}
</Section>

{(todayItems.length>0||upcomingBookings.length>0)&&<Section title="接下来">
{todayItems.length>0&&<Card><p className="font-bold text-sm text-[var(--teal)]">今日安排</p><ul className="mt-2 space-y-1.5 text-sm">{todayItems.map(i=><li key={i.id}><span className="font-mono">{i.time||"--:--"}</span> {i.title}{i.place?` · ${i.place}`:""}</li>)}</ul></Card>}
{upcomingBookings.length>0&&<div className="grid sm:grid-cols-2 gap-3 mt-3">{upcomingBookings.map(b=><Card key={b.id}><p className="text-xs text-[var(--dim)]">{b.kind} · {fmtDate(b.date)} {b.time}</p><p className="font-bold mt-1">{b.title}</p>{b.code&&<p className="text-sm mt-1">确认号 <span className="font-mono font-bold">{b.code}</span></p>}</Card>)}</div>}
</Section>}

<Section title="新建一趟旅行">
<Card><div className="grid sm:grid-cols-2 gap-3">
<div><label htmlFor="t-title">旅行名称 *</label><input id="t-title" {...FIELDS.createTrip.title} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="例如：五一成都吃喝之旅"/></div>
<div><label htmlFor="t-dest">目的地</label><input id="t-dest" {...FIELDS.createTrip.destination} value={form.destination} onChange={e=>setForm({...form,destination:e.target.value})} placeholder="例如：成都"/></div>
<div><label htmlFor="t-start">出发日期</label><input id="t-start" {...FIELDS.createTrip.startDate} type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></div>
<div><label htmlFor="t-end">返回日期</label><input id="t-end" {...FIELDS.createTrip.endDate} type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></div>
<div><label htmlFor="t-who">同行人</label><input id="t-who" {...FIELDS.createTrip.travelers} value={form.travelers} onChange={e=>setForm({...form,travelers:e.target.value})} placeholder="例如：2 人，和家人"/></div>
<div className="grid grid-cols-[70px_1fr] gap-2"><div><label htmlFor="t-cur">币种</label><input id="t-cur" {...FIELDS.createTrip.currency} value={form.currency} onChange={e=>setForm({...form,currency:e.target.value})}/></div>
<div><label htmlFor="t-budget">总预算</label><input id="t-budget" {...FIELDS.createTrip.budget} type="number" value={form.budget} onChange={e=>setForm({...form,budget:e.target.value})} placeholder="例如：8000"/></div></div>
<div className="sm:col-span-2"><label htmlFor="t-note">备注</label><input id="t-note" {...FIELDS.createTrip.note} value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="例如：想吃火锅，住春熙路附近"/></div>
</div>
{err&&<p className="text-sm text-red-500 mt-2">{err}</p>}
<button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-5 py-2.5 rounded-xl" disabled={create.isPending} onClick={()=>{if(!form.title.trim()){setErr("请先填旅行名称。");return;}setErr("");create.mutate();}}>建好这趟旅行</button>
</Card>
</Section>

{trip&&<EditTrip key={trip.id} trip={trip} inv={inv} setNotice={setNotice}/>}

<Section title="我的资料与示例">
<Card><div className="grid sm:grid-cols-3 gap-3">
<div><label htmlFor="p-nick">昵称</label><input id="p-nick" {...FIELDS.saveProfile.nickname} value={profile.nickname} onChange={e=>setProfile({...profile,nickname:e.target.value})} placeholder="例如：小林"/></div>
<div><label htmlFor="p-city">常住城市</label><input id="p-city" {...FIELDS.saveProfile.homeCity} value={profile.homeCity} onChange={e=>setProfile({...profile,homeCity:e.target.value})} placeholder="例如：上海"/></div>
<div><label htmlFor="p-style">旅行风格</label><input id="p-style" {...FIELDS.saveProfile.style} value={profile.style} onChange={e=>setProfile({...profile,style:e.target.value})} placeholder="例如：慢旅行爱美食"/></div>
</div>
<div className="flex flex-wrap gap-2 mt-4">
<button className="bg-[var(--navy)] text-white font-bold px-4 py-2 rounded-xl" onClick={()=>saveP.mutate()}>保存资料</button>
<button className="border border-[var(--border)] px-4 py-2 rounded-xl" onClick={loadEx}>载入示例数据</button>
{hasExample&&<button className="border border-red-300 text-red-500 px-4 py-2 rounded-xl" onClick={clearEx}>一键清空示例</button>}
</div></Card>
</Section>
</>;
}

function EditTrip({trip,inv,setNotice}:{trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const [open,setOpen]=useState(false);
const [f,setF]=useState({...trip,budget:String(trip.budget||"")});
const save=useMutation({mutationFn:()=>api.updateTrip({id:trip.id,title:f.title,destination:f.destination,startDate:f.startDate,endDate:f.endDate,travelers:f.travelers,budget:Number(f.budget)||0,currency:f.currency,note:f.note}),onSuccess:()=>{setNotice("旅行信息已更新，倒计时按新日期算。");setOpen(false);inv();},onError:(e:Error)=>setNotice(e.message)});
return <Section title={`编辑「${trip.title}」`} action={<button className="text-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 rounded-full" onClick={()=>setOpen(!open)}>{open?"收起":"展开编辑"}</button>}>
{open&&<Card><div className="grid sm:grid-cols-2 gap-3">
<div><label htmlFor="e-title">名称</label><input id="e-title" {...FIELDS.updateTrip.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})}/></div>
<div><label htmlFor="e-dest">目的地</label><input id="e-dest" {...FIELDS.updateTrip.destination} value={f.destination} onChange={e=>setF({...f,destination:e.target.value})}/></div>
<div><label htmlFor="e-start">出发</label><input id="e-start" {...FIELDS.updateTrip.startDate} type="date" value={f.startDate} onChange={e=>setF({...f,startDate:e.target.value})}/></div>
<div><label htmlFor="e-end">返回</label><input id="e-end" {...FIELDS.updateTrip.endDate} type="date" value={f.endDate} onChange={e=>setF({...f,endDate:e.target.value})}/></div>
<div><label htmlFor="e-who">同行人</label><input id="e-who" {...FIELDS.updateTrip.travelers} value={f.travelers} onChange={e=>setF({...f,travelers:e.target.value})}/></div>
<div><label htmlFor="e-budget">预算（{f.currency}）</label><input id="e-budget" {...FIELDS.updateTrip.budget} type="number" value={f.budget} onChange={e=>setF({...f,budget:e.target.value})}/></div>
</div><button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-4 py-2 rounded-xl" onClick={()=>save.mutate()}>保存修改</button></Card>}
</Section>;
}

function useRowActions(inv:()=>void,setNotice:(s:string)=>void){
const toggle=useMutation({mutationFn:(a:{kind:"itinerary"|"packing"|"wishlist";id:number;done:boolean})=>api.toggle(a),onSuccess:inv,onError:(e:Error)=>setNotice(e.message)});
const del=useMutation({mutationFn:(a:{kind:"itinerary"|"bookings"|"expenses"|"packing"|"wishlist";id:number})=>api.deleteRow(a),onSuccess:()=>{setNotice("已删除。");inv();},onError:(e:Error)=>setNotice(e.message)});
return {toggle,del};
}

function Itinerary({data,trip,inv,setNotice}:{data:State;trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const items=data.itinerary.filter(i=>i.tripId===trip.id);
const days=dateRange(trip);
const extraDates=[...new Set(items.map(i=>i.date).filter(d=>d&&!days.includes(d)))].sort();
const allDays=[...days,...extraDates];
const [f,setF]=useState({date:trip.startDate,time:"",title:"",place:"",kind:"景点",note:""});
const [err,setErr]=useState("");
const add=useMutation({mutationFn:()=>api.addItinerary({tripId:trip.id,...f}),onSuccess:()=>{setF({...f,title:"",place:"",note:"",time:""});setNotice("安排已加入行程。");inv();},onError:(e:Error)=>setErr(e.message)});
const {toggle,del}=useRowActions(inv,setNotice);
return <>
<Section title={`${trip.title} · 逐日行程`}>
{items.length===0&&<Empty text="还没有安排。在下面按天添加：几点、去哪、做什么。"/>}
{allDays.map((d,idx)=>{const dayItems=items.filter(i=>i.date===d);return <div key={d} className="mb-5">
<p className="serif font-black"><span className="text-[var(--accent)]">Day {idx+1}</span> · {fmtDate(d)} <span className="text-sm font-normal text-[var(--dim)]">{dayItems.length?`${dayItems.filter(i=>i.done).length}/${dayItems.length} 已完成`:"暂无安排"}</span></p>
<div className="mt-2 space-y-2 border-l-2 border-dashed border-[var(--border)] ml-2 pl-4">
{dayItems.map(i=><div key={i.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-3 flex gap-3">
<input type="checkbox" aria-label={`完成 ${i.title}`} checked={i.done} onChange={e=>toggle.mutate({kind:"itinerary",id:i.id,done:e.target.checked})} className="mt-1 w-5 h-5 shrink-0" style={{width:20}}/>
<div className="flex-1 min-w-0"><p className={i.done?"line-through text-[var(--dim)]":"font-bold"}><span className="font-mono text-sm text-[var(--teal)]">{i.time||"--:--"}</span> {i.title} <span className="text-xs bg-[var(--bg)] rounded-full px-2 py-0.5">{i.kind}</span></p>
{(i.place||i.note)&&<p className="text-sm text-[var(--dim)] mt-0.5">{[i.place,i.note].filter(Boolean).join(" · ")}</p>}</div>
<button aria-label={`删除安排 ${i.title}`} className="text-red-500 text-sm shrink-0" onClick={()=>del.mutate({kind:"itinerary",id:i.id})}>删除</button>
</div>)}
{dayItems.length===0&&<p className="text-sm text-[var(--dim)] py-1">这一天还空着，留白也是一种安排。</p>}
</div></div>;})}
{items.filter(i=>!i.date).length>0&&<p className="text-sm text-[var(--dim)]">另有 {items.filter(i=>!i.date).length} 条未定日期安排。</p>}
</Section>
<Section title="加一条安排"><Card><div className="grid sm:grid-cols-3 gap-3">
<div><label htmlFor="i-date">日期</label><input id="i-date" {...FIELDS.addItinerary.date} type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})}/></div>
<div><label htmlFor="i-time">时间</label><input id="i-time" {...FIELDS.addItinerary.time} type="time" value={f.time} onChange={e=>setF({...f,time:e.target.value})}/></div>
<div><label htmlFor="i-kind">类型</label><select id="i-kind" {...FIELDS.addItinerary.kind} value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}>{["景点","美食","交通","住宿","购物","休息","其他"].map(k=><option key={k}>{k}</option>)}</select></div>
<div className="sm:col-span-2"><label htmlFor="i-title">安排 *</label><input id="i-title" {...FIELDS.addItinerary.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})} placeholder="例如：去宽窄巷子逛吃"/></div>
<div><label htmlFor="i-place">地点</label><input id="i-place" {...FIELDS.addItinerary.place} value={f.place} onChange={e=>setF({...f,place:e.target.value})} placeholder="例如：青羊区"/></div>
<div className="sm:col-span-3"><label htmlFor="i-note">备注</label><input id="i-note" {...FIELDS.addItinerary.note} value={f.note} onChange={e=>setF({...f,note:e.target.value})} placeholder="例如：提前预约，带身份证"/></div>
</div>{err&&<p className="text-sm text-red-500 mt-2">{err}</p>}
<button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-5 py-2.5 rounded-xl" onClick={()=>{if(!f.title.trim()){setErr("请填安排内容。");return;}setErr("");add.mutate();}}>加入行程</button></Card></Section>
</>;
}

function Bookings({data,trip,inv,setNotice}:{data:State;trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const items=data.bookings.filter(b=>b.tripId===trip.id);
const [paste,setPaste]=useState("");
const [f,setF]=useState({kind:"航班",title:"",date:trip.startDate,time:"",code:"",detail:"",amount:"",status:"已确认"});
const [err,setErr]=useState("");
const parse=useMutation({mutationFn:()=>api.parseBooking({text:paste}),onSuccess:(r)=>{setF({kind:r.kind,title:r.title,date:r.date||trip.startDate,time:r.time,code:r.code,detail:r.detail,amount:r.amount?String(r.amount):"",status:"已确认"});setNotice("已解析并填入下面表单，核对无误再保存。");},onError:(e:Error)=>setErr("解析失败："+e.message+"。也可以手动填写。")});
const add=useMutation({mutationFn:()=>api.addBooking({tripId:trip.id,...f,amount:Number(f.amount)||0}),onSuccess:()=>{setF({kind:"航班",title:"",date:trip.startDate,time:"",code:"",detail:"",amount:"",status:"已确认"});setPaste("");setNotice("预订已保存到汇总。");inv();},onError:(e:Error)=>setErr(e.message)});
const {del}=useRowActions(inv,setNotice);
const total=items.reduce((a,b)=>a+b.amount,0);
return <>
<Section title={`${trip.title} · 预订汇总`} action={total>0?<span className="text-sm text-[var(--dim)]">预订合计 {money(trip.currency,total)}</span>:undefined}>
{items.length===0?<Empty text="还没有预订记录。把航班/酒店确认短信或邮件粘贴到下面自动解析，或手动录入。"/>:
<div className="grid sm:grid-cols-2 gap-3">{items.map(b=><Card key={b.id}>
<div className="flex justify-between gap-2"><span className="text-xs font-bold bg-[var(--bg)] rounded-full px-2.5 py-1">{b.kind}</span><span className="text-xs text-[var(--teal)] font-bold">{b.status}</span></div>
<p className="serif font-black text-lg mt-2">{b.title}</p>
<p className="text-sm text-[var(--dim)] mt-1">{fmtDate(b.date)} {b.time}{b.amount>0?` · ${money(trip.currency,b.amount)}`:""}</p>
{b.code&&<p className="mt-2 text-sm">确认号 <button className="font-mono font-black underline decoration-dotted" aria-label={`复制确认号 ${b.code}`} onClick={()=>{navigator.clipboard?.writeText(b.code);setNotice("确认号已复制："+b.code);}}>{b.code}</button> <span className="text-xs text-[var(--dim)]">点按复制</span></p>}
{b.detail&&<p className="text-sm mt-1.5 leading-relaxed">{b.detail}</p>}
<button className="text-red-500 text-sm mt-3" aria-label={`删除预订 ${b.title}`} onClick={()=>del.mutate({kind:"bookings",id:b.id})}>删除</button>
</Card>)}</div>}
</Section>
<Section title="粘贴确认文本自动解析">
<Card>
<label htmlFor="b-paste">航班 / 酒店 / 火车确认短信、邮件正文</label>
<textarea id="b-paste" {...FIELDS.parseBooking.text} rows={4} value={paste} onChange={e=>setPaste(e.target.value)} placeholder="例如：您预订的 MU5137 上海虹桥→成都天府 5月1日 08:30 起飞，订单号 ABC123，座位 32A…"/>
<button className="mt-3 bg-[var(--navy)] text-white font-bold px-4 py-2.5 rounded-xl disabled:opacity-50" disabled={parse.isPending||paste.trim().length<5} onClick={()=>parse.mutate()}>{parse.isPending?"正在解析…":"解析并填入表单"}</button>
<p className="text-xs text-[var(--dim)] mt-2">只提取文本里写明的信息填入表单，不会自动保存、更不会订票；保存前请核对。</p>
</Card>
</Section>
<Section title="手动录入 / 核对后保存"><Card><div className="grid sm:grid-cols-3 gap-3">
<div><label htmlFor="b-kind">类型</label><select id="b-kind" {...FIELDS.addBooking.kind} value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}>{["航班","酒店","火车","门票","租车","其他"].map(k=><option key={k}>{k}</option>)}</select></div>
<div className="sm:col-span-2"><label htmlFor="b-title">名称 *</label><input id="b-title" {...FIELDS.addBooking.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})} placeholder="例如：航班 MU5137 上海→成都"/></div>
<div><label htmlFor="b-date">日期</label><input id="b-date" {...FIELDS.addBooking.date} type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})}/></div>
<div><label htmlFor="b-time">时间</label><input id="b-time" {...FIELDS.addBooking.time} type="time" value={f.time} onChange={e=>setF({...f,time:e.target.value})}/></div>
<div><label htmlFor="b-code">确认号 / 订单号</label><input id="b-code" {...FIELDS.addBooking.code} value={f.code} onChange={e=>setF({...f,code:e.target.value})}/></div>
<div><label htmlFor="b-amount">金额（{trip.currency}）</label><input id="b-amount" {...FIELDS.addBooking.amount} type="number" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></div>
<div><label htmlFor="b-status">状态</label><select id="b-status" {...FIELDS.addBooking.status} value={f.status} onChange={e=>setF({...f,status:e.target.value})}>{["已确认","待确认","待付款","已取消"].map(k=><option key={k}>{k}</option>)}</select></div>
<div className="sm:col-span-3"><label htmlFor="b-detail">关键信息</label><input id="b-detail" {...FIELDS.addBooking.detail} value={f.detail} onChange={e=>setF({...f,detail:e.target.value})} placeholder="航站楼、座位、入住退房、地址、取消政策…"/></div>
</div>{err&&<p className="text-sm text-red-500 mt-2">{err}</p>}
<button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-5 py-2.5 rounded-xl" onClick={()=>{if(!f.title.trim()){setErr("请填预订名称。");return;}setErr("");add.mutate();}}>保存预订</button></Card></Section>
</>;
}

function Budget({data,trip,inv,setNotice}:{data:State;trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const items=data.expenses.filter(e=>e.tripId===trip.id);
const spent=items.reduce((a,e)=>a+e.amount,0);
const cats=useMemo(()=>{const m=new Map<string,number>();items.forEach(e=>m.set(e.category,(m.get(e.category)??0)+e.amount));return[...m.entries()].sort((a,b)=>b[1]-a[1]);},[items]);
const [f,setF]=useState({date:new Date().toISOString().slice(0,10),category:"餐饮",title:"",amount:"",note:""});
const [err,setErr]=useState("");
const add=useMutation({mutationFn:()=>api.addExpense({tripId:trip.id,...f,amount:Number(f.amount)||0}),onSuccess:()=>{setF({...f,title:"",amount:"",note:""});setNotice("已记一笔。");inv();},onError:(e:Error)=>setErr(e.message)});
const {del}=useRowActions(inv,setNotice);
const pct=trip.budget>0?Math.min(100,spent/trip.budget*100):0;
return <>
<Section title={`${trip.title} · 预算与花费`}>
<Card>
<div className="flex flex-wrap gap-6">
<div><p className="text-xs text-[var(--dim)]">总预算</p><p className="serif text-3xl font-black">{trip.budget>0?money(trip.currency,trip.budget):"未设置"}</p></div>
<div><p className="text-xs text-[var(--dim)]">已花费</p><p className="serif text-3xl font-black text-[var(--accent)]">{money(trip.currency,spent)}</p></div>
<div><p className="text-xs text-[var(--dim)]">还剩</p><p className="serif text-3xl font-black text-[var(--teal)]">{trip.budget>0?money(trip.currency,trip.budget-spent):"—"}</p></div>
</div>
{trip.budget>0&&<><div className="h-3 bg-[var(--bg)] rounded-full mt-4 overflow-hidden"><div className="h-full bg-[var(--accent)] rounded-full" style={{width:pct+"%"}}/></div>
<p className="text-sm text-[var(--dim)] mt-2">已用预算 {pct.toFixed(0)}%{spent>trip.budget?"，已经超支啦":""}。预算金额可在总览「编辑旅行」里改。</p></>}
{cats.length>0&&<div className="mt-5 space-y-2">{cats.map(([c,v])=><div key={c} className="flex items-center gap-3 text-sm"><span className="w-14 shrink-0">{c}</span><div className="flex-1 h-2.5 bg-[var(--bg)] rounded-full overflow-hidden"><div className="h-full bg-[var(--teal)]" style={{width:(spent?v/spent*100:0)+"%"}}/></div><span className="w-24 text-right font-bold">{money(trip.currency,v)}</span></div>)}</div>}
</Card>
<div className="mt-4 space-y-2">{items.length===0?<Empty text="还没有花费记录。订好的机票酒店、路上吃的每一顿，都记在这里。"/>:
[...items].reverse().map(e=><div key={e.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl px-4 py-3 flex items-center gap-3">
<span className="text-xs bg-[var(--bg)] rounded-full px-2.5 py-1 shrink-0">{e.category}</span>
<div className="flex-1 min-w-0"><p className="font-bold truncate">{e.title}</p><p className="text-xs text-[var(--dim)]">{fmtDate(e.date)}{e.note?` · ${e.note}`:""}</p></div>
<span className="font-black">{money(trip.currency,e.amount)}</span>
<button className="text-red-500 text-sm" aria-label={`删除花费 ${e.title}`} onClick={()=>del.mutate({kind:"expenses",id:e.id})}>删除</button>
</div>)}</div>
</Section>
<Section title="记一笔"><Card><div className="grid sm:grid-cols-4 gap-3">
<div><label htmlFor="x-date">日期</label><input id="x-date" {...FIELDS.addExpense.date} type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})}/></div>
<div><label htmlFor="x-cat">类别</label><select id="x-cat" {...FIELDS.addExpense.category} value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{["交通","住宿","餐饮","门票","购物","其他"].map(k=><option key={k}>{k}</option>)}</select></div>
<div><label htmlFor="x-title">名称 *</label><input id="x-title" {...FIELDS.addExpense.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})} placeholder="例如：火锅晚餐"/></div>
<div><label htmlFor="x-amount">金额（{trip.currency}）*</label><input id="x-amount" {...FIELDS.addExpense.amount} type="number" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></div>
</div>{err&&<p className="text-sm text-red-500 mt-2">{err}</p>}
<button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-5 py-2.5 rounded-xl" onClick={()=>{if(!f.title.trim()||!(Number(f.amount)>0)){setErr("请填名称和大于 0 的金额。");return;}setErr("");add.mutate();}}>记上</button></Card></Section>
</>;
}

function Packing({data,trip,inv,setNotice}:{data:State;trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const items=data.packing.filter(p=>p.tripId===trip.id);
const done=items.filter(p=>p.done).length;
const cats=[...new Set(items.map(p=>p.category))];
const [f,setF]=useState({category:"衣物",title:""});
const add=useMutation({mutationFn:()=>api.addPacking({tripId:trip.id,...f}),onSuccess:()=>{setF({...f,title:""});inv();},onError:(e:Error)=>setNotice(e.message)});
const tpl=useMutation({mutationFn:(name:string)=>api.addPackingTemplate({tripId:trip.id,items:(TEMPLATES[name]??[]).map(([category,title])=>({category,title}))}),onSuccess:(r)=>{setNotice(r.added?`模板已加入 ${r.added} 件（同名自动跳过）。`:"模板里的物品都已经在清单里了。");inv();},onError:(e:Error)=>setNotice(e.message)});
const {toggle,del}=useRowActions(inv,setNotice);
return <>
<Section title={`${trip.title} · 打包清单`} action={<span className="text-sm text-[var(--dim)]">{done}/{items.length} 已装箱</span>}>
{items.length>0&&<div className="h-3 bg-[var(--surface)] border border-[var(--border)] rounded-full overflow-hidden mb-4"><div className="h-full bg-[var(--teal)] transition-all" style={{width:(items.length?done/items.length*100:0)+"%"}}/></div>}
{items.length===0&&<Empty text="清单还空着。先套一个模板，再按自己的习惯增删。"/>}
{cats.map(c=><div key={c} className="mb-4"><p className="serif font-black">{c}</p>
<div className="grid sm:grid-cols-2 gap-2 mt-2">{items.filter(p=>p.category===c).map(p=>
<label key={p.id} className="flex items-center gap-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2.5 cursor-pointer" style={{marginBottom:0,fontSize:15,color:"var(--text)"}}>
<input type="checkbox" aria-label={`已装箱 ${p.title}`} checked={p.done} onChange={e=>toggle.mutate({kind:"packing",id:p.id,done:e.target.checked})} className="w-5 h-5 shrink-0" style={{width:20}}/>
<span className={`flex-1 ${p.done?"line-through text-[var(--dim)]":""}`}>{p.title}</span>
<button type="button" className="text-red-500 text-sm" aria-label={`删除物品 ${p.title}`} onClick={e=>{e.preventDefault();del.mutate({kind:"packing",id:p.id});}}>删</button>
</label>)}</div></div>)}
</Section>
<Section title="套用模板"><div className="flex flex-wrap gap-2">{Object.keys(TEMPLATES).map(name=>
<button key={name} className="bg-[var(--surface)] border border-[var(--border)] px-4 py-2.5 rounded-full font-bold text-sm" disabled={tpl.isPending} onClick={()=>tpl.mutate(name)}>{name} · {(TEMPLATES[name]??[]).length} 件</button>)}</div>
<p className="text-xs text-[var(--dim)] mt-2">可叠加多个模板，同名物品自动跳过。</p></Section>
<Section title="手动加一件"><Card><div className="grid grid-cols-[110px_1fr_auto] gap-2 items-end">
<div><label htmlFor="pk-cat">分类</label><select id="pk-cat" {...FIELDS.addPacking.category} value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{["证件","衣物","电子","洗护","其他"].map(k=><option key={k}>{k}</option>)}</select></div>
<div><label htmlFor="pk-title">物品</label><input id="pk-title" {...FIELDS.addPacking.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})} placeholder="例如：颈枕" onKeyDown={e=>{if(e.key==="Enter"){if(!f.title.trim()){setNotice("请先填物品名称。");return;}add.mutate();}}}/></div>
<button className="bg-[var(--accent)] text-[var(--on-accent)] font-bold px-4 py-2.5 rounded-xl" onClick={()=>{if(f.title.trim())add.mutate();else setNotice("请先填物品名称。");}}>加上</button>
</div></Card></Section>
</>;
}

function Wishlist({data,trip,inv,setNotice}:{data:State;trip:Trip;inv:()=>void;setNotice:(s:string)=>void}){
const items=data.wishlist.filter(w=>w.tripId===trip.id);
const [f,setF]=useState({title:"",place:"",priority:"想去",note:""});
const [err,setErr]=useState("");
const add=useMutation({mutationFn:()=>api.addWishlist({tripId:trip.id,...f}),onSuccess:()=>{setF({title:"",place:"",priority:"想去",note:""});setNotice("已加入想去清单。");inv();},onError:(e:Error)=>setErr(e.message)});
const toItin=useMutation({mutationFn:(w:State["wishlist"][number])=>api.addItinerary({tripId:trip.id,date:trip.startDate,time:"",title:w.title.replace("示例·",""),place:w.place,kind:"景点",note:w.note}),onSuccess:()=>{setNotice("已排进逐日行程（出发日），去行程页调整日期时间。");inv();},onError:(e:Error)=>setNotice(e.message)});
const {toggle,del}=useRowActions(inv,setNotice);
const order:Record<string,number>={"必去":0,"想去":1,"随缘":2};
const sorted=[...items].sort((a,b)=>(order[a.priority]??1)-(order[b.priority]??1));
return <>
<Section title={`${trip.title} · 想去清单`}>
{items.length===0?<Empty text="刷到想去的地方先攒在这里，排进行程时一键加入逐日安排。"/>:
<div className="grid sm:grid-cols-2 gap-3">{sorted.map(w=><Card key={w.id}>
<div className="flex items-start gap-2.5">
<input type="checkbox" aria-label={`去过了 ${w.title}`} checked={w.done} onChange={e=>toggle.mutate({kind:"wishlist",id:w.id,done:e.target.checked})} className="mt-1 w-5 h-5 shrink-0" style={{width:20}}/>
<div className="flex-1 min-w-0">
<p className={w.done?"line-through text-[var(--dim)]":"font-bold"}>{w.title} <span className={`text-xs rounded-full px-2 py-0.5 ${w.priority==="必去"?"bg-[var(--accent)] text-white":"bg-[var(--bg)]"}`}>{w.priority}</span></p>
{(w.place||w.note)&&<p className="text-sm text-[var(--dim)] mt-1">{[w.place,w.note].filter(Boolean).join(" · ")}</p>}
<div className="flex gap-3 mt-2.5">
{!w.done&&<button className="text-sm font-bold text-[var(--teal)]" onClick={()=>toItin.mutate(w)}>排进行程 →</button>}
<button className="text-sm text-red-500" aria-label={`删除想去 ${w.title}`} onClick={()=>del.mutate({kind:"wishlist",id:w.id})}>删除</button>
</div>
</div>
</div></Card>)}</div>}
</Section>
<Section title="加一个想去的地方"><Card><div className="grid sm:grid-cols-3 gap-3">
<div><label htmlFor="w-title">地方 / 体验 *</label><input id="w-title" {...FIELDS.addWishlist.title} value={f.title} onChange={e=>setF({...f,title:e.target.value})} placeholder="例如：熊猫基地看花花"/></div>
<div><label htmlFor="w-place">位置</label><input id="w-place" {...FIELDS.addWishlist.place} value={f.place} onChange={e=>setF({...f,place:e.target.value})} placeholder="例如：成华区"/></div>
<div><label htmlFor="w-pri">优先级</label><select id="w-pri" {...FIELDS.addWishlist.priority} value={f.priority} onChange={e=>setF({...f,priority:e.target.value})}>{["必去","想去","随缘"].map(k=><option key={k}>{k}</option>)}</select></div>
<div className="sm:col-span-3"><label htmlFor="w-note">备注（攻略要点）</label><input id="w-note" {...FIELDS.addWishlist.note} value={f.note} onChange={e=>setF({...f,note:e.target.value})} placeholder="例如：早上去人少，提前在公众号预约"/></div>
</div>{err&&<p className="text-sm text-red-500 mt-2">{err}</p>}
<button className="mt-4 bg-[var(--accent)] text-[var(--on-accent)] font-bold px-5 py-2.5 rounded-xl" onClick={()=>{if(!f.title.trim()){setErr("请填想去的地方。");return;}setErr("");add.mutate();}}>加入清单</button></Card></Section>
</>;
}
