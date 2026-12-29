// Official accounts only: every sign-in and every platform action is
// verified by this platform's own server (/api/actions -> its separate
// Postgres DB). There is NO local/device account fallback: without a
// server-verified session the platform cannot be used at all.
export type SessionRow = { id:number; exerciseId:string; exerciseName:string; mode:"camera"|"demo"|"test"; reps:number; score:number; errors:string[]; durationSec:number; createdAt:string };
export type AuthUser = { email:string; name:string; birthdate:string };
export type AuthResult = { ok:boolean; error:string|null; token:string|null; user:AuthUser|null; message?:string; needPassword?:boolean; email?:string; name?:string };
export type ApiResponse<T,K extends keyof T> = T[K] extends (...args:any[])=>any ? Awaited<ReturnType<T[K]>> : never;
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string|undefined) || "";
const API_URL =
  (import.meta.env.VITE_API_URL as string|undefined) ||
  (location.hostname.endsWith("github.io")
    ? "https://ghost-coach-husam.vercel.app/api/actions"
    : "/api/actions");
async function remote<T>(action:string,args:unknown):Promise<T>{
  const r=await fetch(API_URL,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,args})});
  const data=await r.json().catch(()=>null) as (T&{error?:string})|null;
  if(!r.ok)throw new Error(data?.error||`api ${r.status}`);
  return data as T;
}
export const api={
 listSessions(args:{limit?:number;token?:string|null}){
  return remote<{sessions:SessionRow[];weeklySessions?:SessionRow[];streakDays?:number;activeDates?:string[];bestByExercise:Record<string,number>;totalSessions:number;totalReps:number}>("listSessions",args);
 },
 saveSession(args:Omit<SessionRow,"id"|"createdAt">&{token?:string|null}){
  return remote<{id:number}>("saveSession",args);
 },
 getSettings(args:{token?:string|null}={}){return remote<{graphics:"smooth"|"medium"|"strong"|null;lang:"ar"|"en"|null;theme:"dark"|"light"|null;voice:"man"|"girl"|null}>("getSettings",args);},
 saveSettings(args:{graphics?:"smooth"|"medium"|"strong";lang?:"ar"|"en";theme?:"dark"|"light";voice?:"man"|"girl";token?:string|null}){return remote<{ok:boolean}>("saveSettings",args);},
 async register(args:{email:string;password:string;confirmPassword?:string;name:string;birthdate:string;phone?:string}):Promise<AuthResult>{
  try{return await remote<AuthResult>("register",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم المنصة، تأكد من الإنترنت وجرّب مرة ثانية",token:null,user:null};}
 },
 async requestPasswordReset(args:{email:string}):Promise<{ok:boolean;error?:string;message?:string}>{
  try{return await remote("requestPasswordReset",args);}
  catch(e){return{ok:false,error:e instanceof Error?e.message:"ما قدرنا نوصل لخادم المنصة، تأكد من الإنترنت وجرّب مرة ثانية"};}
 },
 async resetPassword(args:{email?:string;code?:string;token?:string;password:string;confirmPassword:string}):Promise<{ok:boolean;error?:string;message?:string}>{
  try{return await remote("resetPassword",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم المنصة، تأكد من الإنترنت وجرّب مرة ثانية"};}
 },
 async googleRegister(args:{credential:string;password?:string;confirmPassword?:string;birthdate?:string;phone?:string;name?:string}):Promise<AuthResult>{
  try{return await remote<AuthResult>("googleRegister",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم التحقق من جيميل، جرّب مرة ثانية",token:null,user:null};}
 },
 async googleLogin(args:{credential:string}):Promise<AuthResult>{
  try{return await remote<AuthResult>("googleLogin",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم التحقق من جيميل، جرّب مرة ثانية",token:null,user:null};}
 },
 async login(args:{email:string;password:string}):Promise<AuthResult>{
  try{return await remote<AuthResult>("login",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم المنصة، تأكد من الإنترنت وجرّب مرة ثانية",token:null,user:null};}
 },
 me(args:{token:string}){return remote<{user:AuthUser|null}>("me",args);},
 logout(args:{token:string}){return remote<{ok:boolean}>("logout",args);},
 deleteSession(args:{id:number;token?:string|null}){
  return remote<{ok:boolean}>("deleteSession",args);
 },
};
export type Actions=typeof api;
