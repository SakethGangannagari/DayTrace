import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

const members = [];
const pool = { async execute(sql, args = []) {
  const [first, second] = args;
  if (sql.startsWith('INSERT INTO approved_members')) {
    const owner = sql.includes("'admin'");
    if (!members.some(m => m.email === first)) members.push({
      id: members.length + 1, email:first, firebase_uid:second,
      status:owner ? 'active' : 'pending', role:owner ? 'admin' : 'member'
    });
  } else if (sql.startsWith('SELECT')) {
    if (sql.includes('WHERE email')) return [members.filter(m => m.email === first)];
    if (sql.includes('WHERE id')) return [members.filter(m => m.id === first)];
    return [members];
  } else if (sql.includes('SET role =')) {
    const m = members.find(m => m.id === args[4] && m.status === args[5]);
    if (!m) return [{affectedRows:0}];
    m.status = second;
  } else if (!sql.startsWith('UPDATE')) throw Error('Unexpected SQL');
  return [{affectedRows:1}];
}};
mock.module('../src/config/db.js', { namedExports: { pool } });
mock.module('../src/config/env.js', { namedExports: { env:{adminFirebaseUids:['owner']} } });
mock.module('../src/config/firebaseAdmin.js', { namedExports: {
  getFirebaseAdminAuth: () => ({verifyIdToken: async token => ({
    uid:token === 'unverified' ? 'member' : token,
    email:token === 'owner' ? 'owner@example.org' : 'member@example.org',
    email_verified:token !== 'unverified'
  })})
}});
const {requireAuth,requireAdmin} = await import('../src/middleware/auth.js');
const {default:admin} = await import('../src/routes/admin.js');
test('Registration, decisions and per-request access', async t => {
  const app = express();
  app.use(express.json());
  for (const path of ['bootstrap','finance']) app.use('/api/'+path,requireAuth,(req,res)=>res.json(req.user));
  app.use('/api/admin',requireAuth,requireAdmin,admin);
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  async function request(token, path='bootstrap', body, status=200, method=body?'PATCH':'GET') {
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method, headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined
    });
    const data=await r.json();
    assert.equal(r.status,status,JSON.stringify(data));
    return data;
  }
  assert.equal((await request('unverified','bootstrap',null,403)).code,'PENDING_UNVERIFIED');
  await request('owner','admin/members',{email:'new@example.org'},405,'POST');
  assert.equal((await request('owner','admin/members')).stats.pending,1);
  assert.equal((await request('member','bootstrap',null,403)).code,'APPROVAL_PENDING');
  assert.equal(members.length,2); // One applicant and the owner.
  await request('member','finance',null,403);
  assert.equal((await request('owner')).isAdmin,true);
  assert.equal((await request('owner','admin/members')).stats.pending,1);
  const path='admin/members/1';
  await request('member',path,{status:'active'},403);
  await request('owner',path,{status:'rejected',expectedStatus:'pending'});
  assert.equal((await request('member','bootstrap',null,403)).code,'APPROVAL_REJECTED');
  await request('owner',path,{status:'active',expectedStatus:'pending'},409);
  await request('owner',path,{status:'active',expectedStatus:'rejected'});
  assert.equal((await request('member')).isAdmin,false);
  await request('member','finance');
  await request('member',path,{status:'inactive'},403);
  await request('other','finance',null,403);
  await request('unverified','finance',null,403);
  await request('owner','admin/members/2',{status:'inactive'},400);
  await request('owner',path,{status:'inactive'});
  await request('member','finance',null,403);
  members.length=0;
  await request('member','bootstrap',null,403);
  await request('owner',path,{status:'active',expectedStatus:'pending'});
  assert.equal((await request('unverified','bootstrap',null,403)).code,'EMAIL_NOT_VERIFIED');
  await request('member');
});
