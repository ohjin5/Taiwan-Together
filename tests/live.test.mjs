import {PGlite} from "@electric-sql/pglite"
import {readFileSync} from "node:fs"
import {test} from "node:test"
import assert from "node:assert/strict"
test("location TTL, owner-only meeting, arrival and departure",async()=>{
const db=new PGlite()
try{
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid',true)::uuid $$;`)
for(const f of ['002_beta','009_group','014_live'])await db.exec(readFileSync('supabase/migrations/'+f+'.sql','utf8').split('-- Physical cleanup')[0])
const q=async(s,args=[])=> (await db.query(s,args)).rows
const [a,b,c]=(await q('insert into auth.users select gen_random_uuid() from generate_series(1,3) returning id')).map(x=>x.id)
await q("insert into tt_beta.people select id,'user',0 from auth.users")
const room=(await q("insert into tt_beta.rooms(id,owner_id,members,doc) values(gen_random_uuid(),$1,array[$1,$2]::uuid[],'{\"days\":3,\"start\":\"2027-06-01\",\"lists\":[[],[],[],[],[],[]]}') returning id",[a,b]))[0].id
const login=id=>db.exec("set role authenticated;set app.uid='"+id+"'")
const call=async(op,arg={})=>(await q('select tt_live($1,$2,$3) r',[room,op,JSON.stringify(arg)]))[0].r
const pin={title:'gate',lat:25,lon:121,time:'2027-06-01T12:00',who:a,accuracy:3}
await login(c);await assert.rejects(call('list'));await login(b);await assert.rejects(call('meet',pin))
assert.equal((await call('position',pin)).positions[0].who,b)
assert.equal((await call('stop')).positions.length,0)
await call('position',pin)
await login(a);await assert.rejects(call('meet',{...pin,time:'2027-07-01T12:00'}))
const {meeting}=await call('meet',pin);await login(b)
assert.deepEqual((await call('arrive',meeting)).meeting.arrived,[b])
await db.exec("reset role;update tt_beta.locations set updated=now()-interval '61 seconds'")
await login(b);assert.equal((await call('list')).positions.length,0)
await call('position',pin)
await db.exec('reset role;update tt_beta.rooms set members=array[owner_id]')
await login(a);const result=await call('list');assert.equal(result.positions.length,0);assert.deepEqual(result.meeting.arrived,[])
await call('cancel',meeting);assert.equal((await call('list')).meeting,null)
}finally{await db.close()}
})
