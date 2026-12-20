import {z} from 'zod'
import type {ToolResult} from '../../shared/release'

const stable=/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
const endpoint='https://api.github.com/repos/vaishnav1106/Orbit/releases/latest'
const release=z.object({tag_name:z.string().max(48),draft:z.literal(false),prerelease:z.literal(false),body:z.string().nullable()})

export function compare(current:string,metadata:unknown):ToolResult{
  const result=release.parse(metadata)
  const latest=result.tag_name.replace(/^v/,'')
  const local=current.replace(/-rc\.[1-9]\d*$/,'')
  if(!stable.test(local)||!stable.test(latest))throw Error('Unrecognized release')
  const versions=local.split('.').map(Number)
  const diff=latest.split('.').map((v,i)=>Number(v)-versions[i]).find(n=>n!==0)
  if((diff??(local!==current?1:0))<=0)return {message:'No newer stable release found.'}
  return {message:'ORBIT '+latest+' is available. Review the release and verify the publisher before installing.',
    notes:result.body?.slice(0,4000)||'No release notes supplied.'}
}

// No credentials, redirects, application data, download URLs or executable update payloads.
export async function checkUpdates(current:string,get=fetch):Promise<ToolResult>{
  const response=await get(endpoint,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000),
    headers:{Accept:'application/vnd.github+json','User-Agent':'ORBIT-Control-Center'}})
  if(response.status===404)return {message:'No public stable release is visible. Check the releases page if you have repository access.'}
  if(!response.ok||!response.body)throw Error('Check unavailable')
  const stream=response.body.getReader()
  const chunks:Uint8Array[]=[]
  let size=0
  try{
    for(;;){
      const {done,value}=await stream.read()
      if(done)break
      size+=value.length
      if(size>524288)throw Error('Response too large')
      chunks.push(value)
    }
  }finally{await stream.cancel()}
  return compare(current,JSON.parse(Buffer.concat(chunks).toString('utf8')))
}
