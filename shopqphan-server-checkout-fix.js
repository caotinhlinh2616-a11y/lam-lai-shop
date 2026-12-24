/* Authoritative server checkout and account history. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=v=>v?new Date(v).toLocaleString('vi-VN'):'';
 let busy=false, catalog=[], tabSeq=0;
 async function api(path,body){
  const session=await qphanSession(); if(!session)throw Error('Vui lòng đăng nhập lại.');
  const r=await fetch(QPHAN_BACKEND_URL+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const d=await r.json().catch(()=>({})); if(!r.ok||!d.success)throw Error(d.message||'Không kết nối được máy chủ.');return d;
 }
 function sync(n){if(n==null)return;const u=typeof me==='function'?me():null;if(u){u.balance=Number(n);if(typeof save==='function')save();}if(typeof nav==='function')nav();const el=document.getElementById('qphanLiveBalance');if(el)el.textContent=money(n);}
 async function copyText(s){try{await navigator.clipboard.writeText(s);toast('Đã sao chép.');}catch(e){const t=document.createElement('textarea');t.value=s;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();toast(ok?'Đã sao chép.':'Không sao chép được.');}}
 function details(o){return '<p>Đã mua: <b>'+escH(o.product_name)+'</b></p><p>Thời gian: '+escH(date(o.created_at))+'</p><p>Giá: '+money(o.amount)+'</p>'+(o.game_username&&o.game_password?'<p>Tên tài khoản: <b>'+escH(o.game_username)+'</b></p><p>Mật khẩu: <b>'+escH(o.game_password)+'</b></p>':'<p>Thông tin bàn giao chưa có. Vui lòng liên hệ quản trị viên.</p>');}
 function bindCopy(root,o){const b=root.querySelector('[data-copy-account]');if(b)b.onclick=()=>copyText('Tên tài khoản: '+o.game_username+'\nMật khẩu: '+o.game_password);}
 function receipt(o){
  const overlay=document.createElement('div');overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px';
  const panel=document.createElement('div');panel.style.cssText='background:#17283b;color:#edf5ff;border:1px solid #38516b;border-radius:16px;padding:20px;width:min(420px,100%);max-height:85vh;overflow:auto';
  panel.innerHTML='<h2>Mua thành công</h2>'+details(o)+(o.game_username&&o.game_password?'<button class="btn primary" data-copy-account>Sao chép tên và mật khẩu</button>':'')+' <button class="btn ghost" data-close-receipt>Đóng</button>';
  overlay.append(panel);document.body.append(overlay);bindCopy(panel,o);panel.querySelector('[data-close-receipt]').onclick=()=>overlay.remove();
 }
 async function buy(id,accountId,accountPrice){
  if(busy)return;
  try{
   const meData=await api('/me');sync(meData.wallet.balance);
   const list=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'}).then(r=>r.json());if(!list.success)throw Error('Không tải được sản phẩm.');
   catalog=list.products||[];const p=catalog.find(x=>String(x.id)===String(id));if(!p||!Number(p.available_accounts))throw Error('Sản phẩm đã hết hoặc không còn bán.');
   modal('Xác nhận mua','<div class="panel"><h3>'+escH(p.name)+'</h3><p>Giá: '+money(accountPrice??p.price)+'</p><p>Số dư: '+money(meData.wallet.balance)+'</p></div><button class="btn primary" id="qpRealConfirm">Xác nhận mua</button> <button class="btn ghost" id="qpRealCancel">Hủy</button>');
   document.getElementById('qpRealCancel').onclick=()=>closeModal();
   document.getElementById('qpRealConfirm').onclick=async function(){
    if(busy)return;busy=true;this.disabled=true;
    try{
     const d=await api('/purchase',{product_id:String(p.id),...(accountId?{account_id:String(accountId)}:{})});const raw=(Array.isArray(d.order)?d.order[0]:d.order)||{};const item=raw.order||raw;let o={...item,id:item.id||item.order_id};
     if(!o.game_username||!o.game_password){
      try{
       const history=await api('/orders');
       const match=(history.orders||[]).find(x=>o.id&&String(x.id)===String(o.id));
       if(match)o={...o,...match};
      }catch(e){}
     }
     closeModal();
     receipt({...o,product_name:o.product_name||p.name,amount:o.amount??p.price,created_at:o.created_at||new Date().toISOString()});
     try{sync(o.balance);}catch(e){}
     api('/me').then(x=>sync(x.wallet.balance)).catch(()=>{});
     if(typeof window.productsView==='function')window.productsView();
    }catch(e){toast(e.message);this.disabled=false;}finally{busy=false;}
   };
  }catch(e){toast(e.message);}
 }
 window.buy=buy;window.qphanBuy=buy;window.qphanBuyAccount=(productId,accountId,accountPrice)=>buy(productId,accountId,accountPrice);
 window.openCheckoutUI=(kind,id)=>kind==='single'?buy(id):toast('Vui lòng mua trực tiếp tại sản phẩm.');
 window.accountTab=async function(type,b){
  const host=document.getElementById('accountcontent');if(!host)return;const seq=++tabSeq;
  document.querySelectorAll('#modal .tabs .tab').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');host.textContent='Đang tải…';
  try{
   const d=await api(type==='top'?'/deposits':'/orders');if(!host.isConnected||seq!==tabSeq)return;
   host.replaceChildren();const rows=type==='top'?d.deposits:d.orders;
   if(!rows||!rows.length){host.textContent=type==='top'?'Chưa có yêu cầu nạp.':'Bạn chưa mua tài khoản nào.';return;}
   for(const o of rows){
    const panel=document.createElement('div');panel.className='panel';panel.style.cssText='margin:8px 0;background:var(--panel,#17283b);color:inherit';
    if(type==='top'){
     const status=({paid:'Đã nạp',approved:'Đã duyệt',pending:'Chờ thanh toán',rejected:'Từ chối',expired:'Hết hạn'})[o.status]||o.status;
     panel.innerHTML='<b>'+money(o.amount)+'</b> · '+escH(status)+'<p>'+escH(o.transfer_code)+' · '+escH(date(o.created_at))+'</p>';
    }else{
     panel.innerHTML=details(o)+(o.game_username&&o.game_password?'<button class="btn primary" data-copy-account>Sao chép tên và mật khẩu</button>':'');bindCopy(panel,o);
    }
    host.append(panel);
   }
  }catch(e){if(host.isConnected&&seq===tabSeq)host.textContent=e.message;}
 };
 window.accountBox=async function(){
  try{
   const d=await api('/me');sync(d.wallet.balance);
   modal('Tài khoản của tôi','<div class="balance">SỐ DƯ HIỆN TẠI<br><b id="qphanLiveBalance">'+money(d.wallet.balance)+'</b><br><button class="btn primary" onclick="topupBox()">＋ Gửi yêu cầu nạp</button></div><div class="tabs"><button class="tab active" id="qpBought">Đã mua</button><button class="tab" id="qpTop">Lịch sử nạp</button></div><div id="accountcontent"></div>');
   const a=document.getElementById('qpBought'),b=document.getElementById('qpTop');a.onclick=()=>window.accountTab('buy',a);b.onclick=()=>window.accountTab('top',b);a.onclick();
  }catch(e){toast(e.message);}
 };

 // Refresh the displayed balance from the server after restoring a session.
 let refreshing=false;
 async function refreshBalance(){
  if(refreshing)return;
  refreshing=true;
  try{
   const session=await qphanSession();
   if(!session)return;
   const data=await api('/me');
   const current=typeof me==='function'?me():null;
   if(current && current.supabaseUserId===session.user.id && data.profile?.id===session.user.id && data.wallet)sync(data.wallet.balance);
  }catch(e){}finally{refreshing=false;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refreshBalance,{once:true});else refreshBalance();
 window.addEventListener('focus',refreshBalance);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshBalance();});
})();