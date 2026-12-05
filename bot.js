const {Client,GatewayIntentBits:G}=require('discord.js');
const E=process.env,list=k=>(E[k]||'').split(',').map(s=>s.trim()).filter(Boolean);
const c=new Client({intents:[G.Guilds,G.GuildMembers,G.GuildMessages,G.MessageContent]});
const staffIds=list('STAFF_ROLE_IDS'),cats=list('TICKET_CATEGORY_IDS');
let db;const guild=()=>c.guilds.cache.get(E.GUILD_ID);
const isStaff=m=>!!m&&staffIds.some(i=>m.roles.cache.has(i));
const roles=m=>[...m.roles.cache.filter(r=>r.name!=='@everyone').sort((a,b)=>b.position-a.position).values()].map(r=>r.name).join(', ');
const card=m=>({id:m.id,name:m.displayName,avatar:m.displayAvatarURL({size:64}),roles:roles(m),joined:m.joinedTimestamp});
const member=id=>id?guild()?.members.fetch(id).catch(()=>null):null;
function log(a){db.prepare('insert into activity(actor_id,actor_name,target_id,target_name,type,reason,evidence,at) values(?,?,?,?,?,?,?,?)').run(a.actor_id||null,a.actor_name||null,a.target_id||null,a.target_name||null,a.type,a.reason||null,a.evidence||null,a.at||Date.now())}

exports.hasRole=async id=>{
 const g=guild();
 if(!g){console.error('[ACCESO] El bot no está conectado al servidor. Revisa BOT_TOKEN y GUILD_ID, y que el bot esté invitado.');return false}
 const m=await g.members.fetch(id).catch(e=>{console.error('[ACCESO] No se pudo leer al usuario',id,'-',e.message);return null});
 if(!m){console.error('[ACCESO] Rechazado: el usuario',id,'no está en el servidor con GUILD_ID',E.GUILD_ID);return false}
 const want=(E.WEB_ROLE||'Web Perms').trim().toLowerCase();
 const ok=E.WEB_ROLE_ID?m.roles.cache.has(E.WEB_ROLE_ID):m.roles.cache.some(r=>r.name.trim().toLowerCase()===want);
 if(!ok)console.error('[ACCESO] Rechazado:',m.user.tag,'no tiene el rol. Sus roles:',[...m.roles.cache.values()].map(r=>r.name).join(', '));
 return ok};
exports.memberCount=async()=>guild()?.memberCount??null;
exports.search=async q=>q?[...(await guild().members.search({query:q,limit:25})).values()].map(card):[];
exports.staff=async()=>{const g=guild();await g.members.fetch();return [...g.members.cache.filter(isStaff).values()].map(card)};

/* ---- DYNO: lee el embed del canal de mod logs. AJUSTAR con tu formato real. ---- */
async function saveSanction(m){
 const e=m.embeds[0];if(!e)return;
 const all=[e.title,e.description,...e.fields.map(x=>x.name+' '+x.value)].join(' ');
 if(/\b(un-?ban|un-?mute|unwarn)/i.test(all))return;
 const type=/\bban/i.test(all)?'ban':/mute|timeout/i.test(all)?'mute':/kick/i.test(all)?'kick':/warn/i.test(all)?'warn':null;
 if(!type)return;
 const f=re=>e.fields.find(x=>re.test(x.name))?.value||'';
 const id=v=>(v.match(/\d{17,20}/)||[])[0],txt=v=>v.replace(/<@!?\d+>/g,'').replace(/[`*]/g,'').trim();
 const uV=f(/user|usuario|member/i),mV=f(/moderator|moderador/i),reason=f(/reason|motivo/i)||e.description||'';
 const uid=id(uV),mid=id(mV),um=await member(uid),mm=await member(mid);
 const ev=[e.image?.url,...m.attachments.map(a=>a.url),...(reason.match(/https?:\/\/\S+/g)||[])].filter(Boolean).join(' ');
 const r=db.prepare('insert or ignore into sanctions(type,user_id,user_name,user_avatar,mod_id,mod_name,reason,duration,evidence,at,src) values(?,?,?,?,?,?,?,?,?,?,?)')
  .run(type,uid,um?.displayName||txt(uV)||uid,um?.displayAvatarURL({size:64})||null,mid,mm?.displayName||txt(mV)||mid,reason,f(/duration|length|duraci/i)||null,ev||null,m.createdTimestamp,m.id);
 if(r.changes)log({actor_id:mid,actor_name:mm?.displayName||txt(mV),target_id:uid,target_name:um?.displayName||txt(uV),type,reason,evidence:ev,at:m.createdTimestamp});
}
/* ---- TICKETKING: canales dentro de TICKET_CATEGORY_IDS ---- */
const isTicket=ch=>ch&&cats.includes(ch.parentId);
async function openTicket(ch){
 const o=ch.permissionOverwrites?.cache.find(x=>x.type===1&&x.id!==c.user.id&&!isStaff(guild().members.cache.get(x.id)));
 const cm=await member(o?.id);
 db.prepare('insert or ignore into tickets(channel_id,name,creator_id,creator_name,created_at) values(?,?,?,?,?)').run(ch.id,ch.name,cm?.id||null,cm?.displayName||null,ch.createdTimestamp);
}
function closeTicket(id){
 const t=db.prepare("select * from tickets where channel_id=? and status='open'").get(id);if(!t)return;
 db.prepare("update tickets set status='closed',closed_at=? where channel_id=?").run(Date.now(),id);
 log({actor_id:t.staff_id,actor_name:t.staff_name,target_id:t.creator_id,target_name:t.creator_name,type:'ticket_cerrado',reason:t.name});
}
c.on('channelCreate',ch=>{if(isTicket(ch))openTicket(ch)});
c.on('channelUpdate',(a,b)=>{if(E.CLOSED_CATEGORY_ID&&b.parentId===E.CLOSED_CATEGORY_ID&&a.parentId!==b.parentId)closeTicket(b.id)});
c.on('channelDelete',ch=>closeTicket(ch.id));
c.on('messageCreate',async m=>{
 if(E.DEBUG_LOGS==='true'&&(m.channelId===E.DYNO_LOG_CHANNEL_ID||isTicket(m.channel)))console.log('[DEBUG]',m.channelId,JSON.stringify({content:m.content,embeds:m.embeds.map(e=>e.toJSON())}));
 if(m.channelId===E.DYNO_LOG_CHANNEL_ID&&m.author.bot)return saveSanction(m).catch(console.error);
 if(!isTicket(m.channel))return;
 await openTicket(m.channel);
 db.prepare('insert or ignore into ticket_messages values(?,?,?,?,?,?)').run(m.id,m.channelId,m.author.id,m.member?.displayName||m.author.username,m.content||m.embeds[0]?.description||'',m.createdTimestamp);
 if(!m.author.bot&&isStaff(m.member)){
  const r=db.prepare('update tickets set staff_id=?,staff_name=? where channel_id=? and staff_id is null').run(m.author.id,m.member.displayName,m.channelId);
  if(r.changes){const t=db.prepare('select * from tickets where channel_id=?').get(m.channelId);
   log({actor_id:m.author.id,actor_name:m.member.displayName,target_id:t.creator_id,target_name:t.creator_name,type:'ticket_atendido',reason:t.name})}
 }
});
c.once('ready',async()=>{
 console.log('Bot conectado como',c.user.tag);
 // Importa los últimos 100 mod logs de Dyno (no duplica: cada mensaje se guarda una sola vez)
 try{const ch=await c.channels.fetch(E.DYNO_LOG_CHANNEL_ID);
  const ms=[...(await ch.messages.fetch({limit:100})).values()].reverse();
  for(const m of ms)if(m.author.bot)await saveSanction(m).catch(()=>{});
  console.log('[DYNO] Mensajes revisados al iniciar:',ms.length);
 }catch(e){console.error('[DYNO] No se pudo leer el canal de logs. Revisa DYNO_LOG_CHANNEL_ID y los permisos del bot:',e.message)}
});
exports.start=d=>{db=d;c.login(E.BOT_TOKEN)};
