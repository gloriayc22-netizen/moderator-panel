const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=t=>t?new Date(+t).toLocaleString('es'):'—',cur=()=>(location.hash||'#inicio').slice(1);
const who=(n,a)=>`<span style="display:inline-flex;align-items:center;gap:8px">${a?`<img src="${esc(a)}" alt="" width="26" height="26" style="border-radius:50%">`:''}${esc(n||'—')}</span>`;
const ev=s=>s?s.split(' ').filter(u=>/^https?:\/\//.test(u)).map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener" style="color:var(--purple)">Ver ${i+1}</a>`).join(' ')||'—':'—';
const san=r=>[who(r.user_name,r.user_avatar),esc(r.user_id),esc(r.mod_name),esc(r.reason),f(r.at),esc(r.duration||'—'),ev(r.evidence)];
const est=r=>r.status==='closed'?'Cerrado':r.staff_id?'Abierto':'Pendiente';
const V={bans:['/api/sanctions?type=ban',san],mutes:['/api/sanctions?type=mute',san],kicks:['/api/sanctions?type=kick',san],warns:['/api/sanctions?type=warn',san],
 historial:['/api/sanctions?',r=>[esc(r.type),...san(r)],1],usuarios:['/api/users?',r=>[who(r.name,r.avatar),esc(r.id),esc(r.roles),f(r.joined),r.count],1],
 tickets:['/api/tickets?',r=>[esc(r.name),esc(r.creator_name||r.creator_id),esc(r.staff_name||'Sin asignar'),est(r),f(r.created_at),f(r.closed_at),r.msgs],1],
 staff:['/api/staff',r=>[who(r.name,r.avatar),esc(r.roles),r.sanctions,r.warns,r.bans,r.tickets,f(r.last)]],
 registro:['/api/activity',r=>[esc(r.actor_name||'—'),esc(r.target_name||'—'),esc(r.type),esc(r.reason),f(r.at),ev(r.evidence)]]};
const j=async u=>{const r=await fetch(u);if(r.status==401||r.status==403)return location.href='/';if(!r.ok)throw new Error(r.status);return r.json()};
const td=c=>`<td style="padding:12px 18px;border-bottom:1px solid var(--line)">${c}</td>`;
function fill(v,rows,fn,tk){
 const t=v.querySelector('table');const b=t.querySelector('tbody')||t.appendChild(document.createElement('tbody'));
 b.innerHTML=rows.map(r=>`<tr${tk?` data-id="${esc(r.channel_id)}" style="cursor:pointer"`:''}>${fn(r).map(td).join('')}</tr>`).join('');
 const e=v.querySelector('.empty');if(e)e.style.display=rows.length?'none':'';
}
async function load(k){
 const v=$('#v-'+k);if(!v)return;
 try{
  if(k==='inicio'){
   const s=await j('/api/stats');['members','bans','mutes','warns','open','closed','mods'].forEach((x,i)=>{const el=$(`[data-slot="stat.${i}"]`);if(el)el.textContent=s[x]??'—'});
   const a=await j('/api/activity');
   if(a.length)v.querySelector('.box').innerHTML='<h3>Actividad reciente del STAFF</h3><div class="scroll"><table><tbody>'+a.slice(0,15).map(r=>`<tr>${[esc(r.actor_name||'—'),esc(r.type),esc(r.target_name||'—'),f(r.at)].map(td).join('')}</tr>`).join('')+'</tbody></table></div>';
   return;
  }
  const [url,fn,search]=V[k];
  if(search&&!v.querySelector('input')){const i=document.createElement('input');i.placeholder='Buscar…';i.setAttribute('aria-label','Buscar');
   i.style.cssText='width:100%;max-width:360px;margin-bottom:14px;padding:10px 12px;border-radius:9px;border:1px solid var(--line);background:var(--panel);color:var(--text)';
   let tm;i.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>load(k),300)};v.prepend(i)}
  const q=v.querySelector('input')?.value||'';
  fill(v,await j(url+(url.endsWith('?')?'':url.includes('?')?'&':'?')+'q='+encodeURIComponent(q)),fn,k==='tickets');
 }catch(e){const x=v.querySelector('.empty');if(x){x.style.display='';x.innerHTML='<b>No se pudieron cargar los datos</b>El panel necesita su servidor activo. Ábrelo desde la dirección del servidor (Railway o Render), no desde una página estática, y revisa los logs si sigue igual.'}}
}
document.addEventListener('click',async e=>{const tr=e.target.closest('tr[data-id]');if(!tr)return;
 const d=await j('/api/tickets/'+tr.dataset.id),dl=$('#dlg');
 dl.innerHTML=`<h3>${esc(d.ticket.name)}</h3><p>Creador: ${esc(d.ticket.creator_name)} · STAFF: ${esc(d.ticket.staff_name||'sin asignar')}<br>Creado: ${f(d.ticket.created_at)} · Cerrado: ${f(d.ticket.closed_at)}</p><div style="max-height:50vh;overflow:auto">${d.messages.map(m=>`<p><b>${esc(m.author_name)}</b> <small>${f(m.at)}</small><br>${esc(m.content)}</p>`).join('')||'<p>Sin mensajes registrados.</p>'}</div><button class="btn ghost" onclick="this.closest('dialog').close()">Cerrar</button>`;
 dl.showModal()});
j('/api/me').then(u=>{$('[data-slot="user.name"]').textContent=u.name;$('[data-slot="user.tag"]').textContent=u.tag;if(u.avatar)$('.me .av').innerHTML=`<img src="${esc(u.avatar)}" alt="" width="36" height="36" style="border-radius:50%">`});
addEventListener('hashchange',()=>load(cur()));load(cur());
