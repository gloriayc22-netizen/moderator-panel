require('dotenv').config();
const express=require('express'),session=require('express-session'),Store=require('better-sqlite3-session-store')(session);
const crypto=require('crypto'),path=require('path'),db=require('./db'),bot=require('./bot');
const E=process.env,API='https://discord.com/api/v10',app=express(),n=(s,...a)=>db.prepare(s).get(...a).n;
app.set('trust proxy',1);
app.disable('x-powered-by');
app.use((q,r,nx)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});nx()});
app.use(session({store:new Store({client:db}),secret:E.SESSION_SECRET,resave:false,saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:'lax',secure:E.NODE_ENV==='production',maxAge:864e5}}));

app.get('/auth/discord',(q,r)=>{const s=crypto.randomBytes(16).toString('hex');q.session.state=s;
 r.redirect(API+'/oauth2/authorize?'+new URLSearchParams({client_id:E.CLIENT_ID,redirect_uri:E.REDIRECT_URI,response_type:'code',scope:'identify',state:s}))});
app.get('/auth/callback',async(q,r)=>{
 if(!q.query.code||q.query.state!==q.session.state)return r.status(400).send('Solicitud inválida');
 try{
  const t=await(await fetch(API+'/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_id:E.CLIENT_ID,client_secret:E.CLIENT_SECRET,grant_type:'authorization_code',code:q.query.code,redirect_uri:E.REDIRECT_URI})})).json();
  const u=await(await fetch(API+'/users/@me',{headers:{Authorization:'Bearer '+t.access_token}})).json();
  if(!u.id)throw 0;
  q.session.regenerate(()=>{q.session.user={id:u.id,name:u.global_name||u.username,tag:'@'+u.username,
   avatar:u.avatar?`https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64`:null};r.redirect('/')});
 }catch{r.status(500).send('Error al iniciar sesión')}
});
app.get('/auth/logout',(q,r)=>q.session.destroy(()=>r.redirect('/denied.html')));
app.get('/denied.html',(q,r)=>r.sendFile(path.join(__dirname,'views/denied.html')));

// Guardia: el rol "Web Perms" se verifica en el servidor en CADA petición.
app.use(async(q,r,nx)=>{
 if(E.OPEN_ACCESS==='true')return nx(); // MODO ABIERTO: sin login ni rol (solo si lo activas)
 const u=q.session.user,api=q.path.startsWith('/api');
 if(!u)return api?r.sendStatus(401):r.redirect('/auth/discord');
 if(!await bot.hasRole(u.id))return api?r.sendStatus(403):r.redirect('/denied.html');
 nx()});
app.use(express.static(path.join(__dirname,'public')));

const A=express.Router();
A.get('/me',(q,r)=>r.json(q.session.user||{name:'Acceso abierto',tag:'sin sesión',avatar:null}));
A.get('/stats',async(q,r)=>{const s=t=>n('select count(*) n from sanctions where type=?',t),k=t=>n('select count(*) n from tickets where status=?',t);
 r.json({members:await bot.memberCount(),bans:s('ban'),mutes:s('mute'),warns:s('warn'),open:k('open'),closed:k('closed'),
  mods:n('select count(distinct actor_id) n from activity where at>?',Date.now()-6048e5)})});
A.get('/sanctions',(q,r)=>r.json(db.prepare(`select * from sanctions where (@t is null or type=@t) and (user_name like @l or user_id like @l) order by at desc limit 200`)
 .all({t:q.query.type||null,l:`%${q.query.q||''}%`})));
A.get('/users',async(q,r)=>r.json((await bot.search(q.query.q||'')).map(u=>({...u,count:n('select count(*) n from sanctions where user_id=?',u.id)}))));
A.get('/tickets',(q,r)=>r.json(db.prepare(`select t.*,(select count(*) from ticket_messages m where m.channel_id=t.channel_id) msgs from tickets t
 where (@s is null or (case when status='open' and staff_id is null then 'pending' else status end)=@s)
 and (name like @l or creator_name like @l or creator_id like @l) order by created_at desc limit 200`).all({s:q.query.status||null,l:`%${q.query.q||''}%`})));
A.get('/tickets/:id',(q,r)=>r.json({ticket:db.prepare('select * from tickets where channel_id=?').get(q.params.id),
 messages:db.prepare('select * from ticket_messages where channel_id=? order by at').all(q.params.id)}));
A.get('/staff',async(q,r)=>r.json((await bot.staff()).map(m=>({...m,
 sanctions:n('select count(*) n from sanctions where mod_id=?',m.id),warns:n("select count(*) n from sanctions where mod_id=? and type='warn'",m.id),
 bans:n("select count(*) n from sanctions where mod_id=? and type='ban'",m.id),tickets:n('select count(*) n from tickets where staff_id=?',m.id),
 last:db.prepare('select max(at) a from activity where actor_id=?').get(m.id).a}))));
A.get('/activity',(q,r)=>r.json(db.prepare('select * from activity order by at desc limit 200').all()));
A.use((e,q,r,nx)=>{console.error(e);r.sendStatus(500)});
app.use('/api',A);

bot.start(db);
app.listen(E.PORT||3000,()=>console.log('Panel activo'));
