import {createPrivateKey,createPublicKey,generateKeyPairSync,randomBytes,randomUUID,sign,verify} from 'node:crypto'
import {identity,type Identity} from '../../protocol'
import type {IdentityProvider} from '..'

export const nonce=()=>randomBytes(32).toString('base64url')
export type Label=Pick<Identity,'name'|'platform'|'type'|'appVersion'>
export function createIdentity(){
  const {privateKey}=generateKeyPairSync('ed25519')
  return {id:randomUUID(),created:Date.now(),secret:privateKey.export({format:'pem',type:'pkcs8'}).toString()}
}
export function verifySignature(key:string,value:string,signature:string){
  try{
    const pub=createPublicKey({key:Buffer.from(key,'base64url'),type:'spki',format:'der'})
    return pub.asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(value),pub,Buffer.from(signature,'base64url'))
  }catch{return false}
}
export function signer(stored:ReturnType<typeof createIdentity>,label:Label):IdentityProvider{
  const privateKey=createPrivateKey(stored.secret)
  if(privateKey.asymmetricKeyType!=='ed25519')throw Error('Invalid identity')
  const key=createPublicKey(privateKey).export({type:'spki',format:'der'}).toString('base64url')
  return {
    identity:identity.parse({...label,created:stored.created,id:stored.id,key,version:1}),
    async sign(value){return sign(null,Buffer.from(value),privateKey).toString('base64url')},
    async verify(...args){return verifySignature(...args)}
  }
}
