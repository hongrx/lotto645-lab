// Shared by the scheduled updater and the in-browser fallback.
const ANCHOR=1256,weekMs=604800000,drawEpoch=Date.parse('2026-12-26T20:35:00+09:00')
const dueRound=(time=Date.now())=>ANCHOR+Math.floor((time-drawEpoch)/weekMs)
const roundDay=n=>new Date(drawEpoch+(n-ANCHOR)*weekMs).toISOString().slice(0,10)
function checked(n,day,a,source){
 if(!Number.isSafeInteger(n)||n<ANCHOR||n>dueRound()||day!==roundDay(n)||!Array.isArray(a)||a.length!==7||new Set(a).size!==7||a.some(x=>!Number.isInteger(x)||x<1||x>45)||!['official','mirrors'].includes(source))return null
 return {n,day,values:a.slice(0,6).sort((x,y)=>x-y).concat(a[6]),source}
}
function validateFeed(list){
 if(!Array.isArray(list)||!list.length)throw Error('No draw records')
 const result=list.map((r,i)=>{
   if(r.n!==ANCHOR+i)throw Error('Gap before '+r.n)
   const item=checked(r.n,r.day,r.values,r.source)
   if(!item)throw Error('Invalid draw '+r.n)
   return item
 })
 if(result[0].values.join()!=='9,10,15,21,23,40,28')throw Error('Wrong anchor')
 return result
}
async function jsonUrl(url){
 const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.json()
}
function officialDraw(row){
 const day=String(row.ltRflYmd).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')
 return checked(row.ltEpsd,day,[1,2,3,4,5,6].map(i=>row['tm'+i+'WnNo']).concat(row.bnsWnNo),'official')
}
async function collectFeed(previous,verify=false){
 const byRound=new Map(validateFeed(previous).map(r=>[r.n,r]))
 const last=dueRound(),first=byRound.size+ANCHOR
 if(!verify&&first>last&&![...byRound.values()].some(x=>x.source==='mirrors'))return [...byRound.values()]
 const fresh=new Map()
 function ingest(records){
  if(!Array.isArray(records))return
  for(const raw of records){
   const r=officialDraw(raw)
   if(!r)continue
   if(fresh.has(r.n)&&fresh.get(r.n).values.join()!==r.values.join())throw Error('Conflicting official results '+r.n)
   fresh.set(r.n,r)
  }
 }
 const official='https://www.dhlottery.co.kr/'
 const query=n=>jsonUrl(official+'lt645/selectPstLt645InfoNew.do?srchLtEpsd='+n).then(d=>d.data.list).catch(()=>[])
 const [mainData,recent]=await Promise.all([jsonUrl(official+'selectMainInfo.do').then(d=>d.data.result.pstLtEpstInfo.lt645).catch(()=>[]),query(last)])
 ingest(mainData);ingest(recent)
 for(let n=last-10;n>=first;n-=10)ingest(await query(n))
 for(const item of byRound.values())if(item.source==='mirrors'&&!fresh.has(item.n)&&item.n<last-9)ingest(await query(item.n))
 if(fresh.has(ANCHOR)&&fresh.get(ANCHOR).values.join()!==byRound.get(ANCHOR).values.join())throw Error('Anchor mismatch')
 for(const [n,r] of fresh)byRound.set(n,r)
 let unresolved=false
 for(let i=ANCHOR;i<=last;i++)if(!byRound.has(i))unresolved=true
 if(unresolved){
  const [a,b]=await Promise.all(['https://smok95.github.io/lotto/results/all.json','https://papaya5rhw1984.github.io/lotto-data/all.json'].map(u=>jsonUrl(u).catch(()=>[])))
  function mirror(list,n){
   const x=list?.[n-1]
   if(x?.draw_no!==n||!Array.isArray(x.numbers)||typeof x.date!=='string')return null
   return checked(n,x.date.slice(0,10),x.numbers.concat(x.bonus_no),'mirrors')
  }
  for(let i=ANCHOR+1;i<=last;i++)if(!byRound.has(i)){
   const l=mirror(a,i),r=mirror(b,i)
   if(l&&r&&l.values.join()===r.values.join())byRound.set(i,l)
  }
 }
 const out=[]
 for(let n=ANCHOR;byRound.has(n);n++)out.push(byRound.get(n))
 if(verify)console.log('Latest official draw returned:',Math.max(0,...fresh.keys()),'Latest saved draw:',out.at(-1).n)
 return validateFeed(out)
}
export {collectFeed,validateFeed,dueRound,roundDay,officialDraw}
