import {readFile,writeFile} from 'node:fs/promises'
import {collectFeed,dueRound} from './draw-feed.mjs'
const file=new URL('./draws.json',import.meta.url)
const prev=JSON.parse(await readFile(file,'utf8'))
const list=await collectFeed(prev,true)
if(list.at(-1).n<dueRound())console.warn('::warning::Awaiting verified data for draw '+(list.at(-1).n+1))
if(JSON.stringify(list)!==JSON.stringify(prev)){
 await writeFile(file,'[\n'+list.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n')
}
