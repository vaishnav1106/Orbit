import {z} from 'zod'
export const ids=['CPU','RAM','Battery','Storage','Network','Clock','Media','Volume','Brightness'] as const
export type Widget=typeof ids[number]
export const layouts={
  'System Monitor':['CPU','RAM','Battery','Storage','Network','Clock'],
  Entertainment:['Media','Volume','Clock'],
  Minimal:['Clock','Battery','CPU']
} satisfies Record<string,Widget[]>
export const options=z.strictObject({wide:z.boolean(),graph:z.boolean()})
export const placement=z.strictObject({id:z.enum(ids),options})
export type Placement=z.infer<typeof placement>
export function layout(preset:keyof typeof layouts):Placement[]{
  return layouts[preset].map(id=>({id,options:{wide:id==='Media'||(id==='Clock'&&preset==='Minimal'),graph:id==='RAM'||id==='CPU'}}))
}
export const panelSchema=z.strictObject({
  preset:z.enum(['System Monitor','Entertainment','Minimal','Custom']),
  custom:z.array(placement).max(ids.length).refine(list=>new Set(list.map(x=>x.id)).size===list.length),
  awake:z.boolean(),night:z.boolean(),dim:z.boolean(),idle:z.boolean(),offline:z.enum(['Dashboard','Clock','Exit'])
})
export type PanelOptions=z.infer<typeof panelSchema>
export const defaults:PanelOptions={preset:'System Monitor',custom:layout('System Monitor'),awake:false,night:false,dim:false,idle:false,offline:'Dashboard'}
export function move(items:Placement[],i:number,step:number){
  const next=items.slice(),j=i+step
  if(next[i]&&next[j])[next[i],next[j]]=[next[j],next[i]]
  return next
}
