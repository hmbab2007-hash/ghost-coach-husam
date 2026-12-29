// Vercel: /api/actions -> this platform's own separate Postgres DB.
// Static hosting: PBKDF2-hashed accounts/sessions on the user's device.
export type SessionRow = { id:number; exerciseId:string; exerciseName:string; mode:"camera"|"demo"|"test"; reps:number; score:number; errors:string[]; durationSec:number; createdAt:string };
export type AuthUser = { email:string; name:string; birthdate:string };
export type AuthResult = { ok:boolean; error:string|null; token:string|null; user:AuthUser|null };
export type ApiResponse<T,K extends keyof T> = T[K] extends (...args:any[])=>any ? Awaited<ReturnType<T[K]>> : never;
const API_URL = (import.meta.env.VITE_API_URL as string|undefined) || "";
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string|undefined) || "";
const DB_KEY = "ghost-coach-external-db-v1";
type LocalUser = AuthUser & { salt:string; passwordHash:string };
type LocalDb = { users:LocalUser[]; tokens:Record<string,string>; sessions:(SessionRow&{userEmail:string|null})[]; graphics:"smooth"|"medium"|"strong"|null; nextId:number };
function loadDb():LocalDb{try{const r=localStorage.getItem(DB_KEY);if(r)return JSON.parse(r) as LocalDb;}catch{}return{users:[],tokens:{},sessions:[],graphics:null,nextId:1};}
function saveDb(db:LocalDb){localStorage.setItem(DB_KEY,JSON.stringify(db));}
const enc=new TextEncoder();const hex=(b:ArrayBuffer)=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const randomHex=(n:number)=>hex(crypto.getRandomValues(new Uint8Array(n)).buffer as ArrayBuffer);
async function hashPassword(p:string,saltHex:string){const salt=Uint8Array.from(saltHex.match(/.{2}/g)??[],h=>parseInt(h,16));const key=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:120000,hash:"SHA-256"},key,256));}
function userForToken(db:LocalDb,token?:string|null){if(!token)return null;return db.users.find(u=>u.email===db.tokens[token])??null;}
async function remote<T>(action:string,args:unknown):Promise<T>{const r=await fetch(API_URL||"/api/actions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,args})});if(!r.ok)throw new Error(`api ${r.status}`);return await r.json() as T;}
const useRemote=()=>Boolean(API_URL)||!location.hostname.endsWith("github.io");
export const api={
 async listSessions(args:{limit?:number;token?:string|null}){
  if(useRemote()){try{return await remote<{sessions:SessionRow[];bestByExercise:Record<string,number>;totalSessions:number;totalReps:number}>("listSessions",args);}catch{}}
  const db=loadDb(),user=userForToken(db,args.token),mine=db.sessions.filter(s=>user?s.userEmail===user.email:s.userEmail===null),bestByExercise:Record<string,number>={};
  for(const s of mine)if(s.mode!=="demo")bestByExercise[s.exerciseId]=Math.max(bestByExercise[s.exerciseId]??0,s.score);
  return{sessions:[...mine].sort((a,b)=>b.id-a.id).slice(0,args.limit??30),bestByExercise,totalSessions:mine.length,totalReps:mine.reduce((n,s)=>n+s.reps,0)};
 },
 async saveSession(args:Omit<SessionRow,"id"|"createdAt">&{token?:string|null}){
  if(useRemote()){try{return await remote<{id:number}>("saveSession",args);}catch{}}
  const db=loadDb(),user=userForToken(db,args.token),row={...args,id:db.nextId++,createdAt:new Date().toISOString(),userEmail:user?.email??null};
  db.sessions.push(row);saveDb(db);return{id:row.id};
 },
 async getSettings(_args?:Record<string,never>){if(useRemote()){try{return await remote<{graphics:LocalDb["graphics"]}>("getSettings",{});}catch{}}return{graphics:loadDb().graphics};},
 async saveSettings(args:{graphics:"smooth"|"medium"|"strong"}){if(useRemote()){try{return await remote<{ok:boolean}>("saveSettings",args);}catch{}}const db=loadDb();db.graphics=args.graphics;saveDb(db);return{ok:true};},
 async register(args:{email:string;password:string;name:string;birthdate:string}):Promise<AuthResult>{
  if(useRemote()){try{return await remote<AuthResult>("register",args);}catch{}}
  const db=loadDb(),email=args.email.trim().toLowerCase();
  if(db.users.some(u=>u.email===email))return{ok:false,error:"هاد الجيميل مسجل من قبل، سجّل دخولك فيه",token:null,user:null};
  const salt=randomHex(16),user:LocalUser={email,name:args.name.trim(),birthdate:args.birthdate,salt,passwordHash:await hashPassword(args.password,salt)};
  db.users.push(user);const token=randomHex(32);db.tokens[token]=email;saveDb(db);
  return{ok:true,error:null,token,user:{email,name:user.name,birthdate:user.birthdate}};
 },
 async googleLogin(args:{credential:string}):Promise<AuthResult>{
  if(!useRemote())return{ok:false,error:"الدخول بجيميل بده خادم المنصة يتحقق من حسابك، ولسه ما انربط بهاد الرابط. جرّب التسجيل اليدوي هسا",token:null,user:null};
  try{return await remote<AuthResult>("googleLogin",args);}
  catch{return{ok:false,error:"ما قدرنا نوصل لخادم التحقق من جيميل، جرّب مرة ثانية",token:null,user:null};}
 },
 async login(args:{email:string;password:string}):Promise<AuthResult>{
  if(useRemote()){try{return await remote<AuthResult>("login",args);}catch{}}
  const db=loadDb(),email=args.email.trim().toLowerCase(),user=db.users.find(u=>u.email===email);
  if(!user)return{ok:false,error:"ما في حساب بهاد الجيميل، اعمل حساب جديد",token:null,user:null};
  if(await hashPassword(args.password,user.salt)!==user.passwordHash)return{ok:false,error:"كلمة المرور غلط، تأكد منها وجرّب مرة ثانية",token:null,user:null};
  const token=randomHex(32);db.tokens[token]=email;saveDb(db);
  return{ok:true,error:null,token,user:{email,name:user.name,birthdate:user.birthdate}};
 },
 async me(args:{token:string}){if(useRemote()){try{return await remote<{user:AuthUser|null}>("me",args);}catch{}}const u=userForToken(loadDb(),args.token);return{user:u?{email:u.email,name:u.name,birthdate:u.birthdate}:null};},
 async logout(args:{token:string}){if(useRemote()){try{return await remote<{ok:boolean}>("logout",args);}catch{}}const db=loadDb();delete db.tokens[args.token];saveDb(db);return{ok:true};},
 async deleteSession(args:{id:number;token?:string|null}){
  if(useRemote()){try{return await remote<{ok:boolean}>("deleteSession",args);}catch{}}
  const db=loadDb(),user=userForToken(db,args.token);
  db.sessions=db.sessions.filter(s=>!(s.id===args.id&&(user?s.userEmail===user.email:s.userEmail===null)));saveDb(db);return{ok:true};
 },
};
export type Actions=typeof api;
