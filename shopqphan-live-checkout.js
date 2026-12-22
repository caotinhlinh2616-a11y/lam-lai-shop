/* Live checkout and account history: use server data only. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
 const esc2=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=v=>v?new Date(v).toLocaleString('vi-VN'):'';
 let catalog=[], buying=false;
 async function api(path,body){
  const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập lại.');
  const r=await fetch(QPHAN_BACKEND_URL+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||'Không kết nối được máy chủ.');return d;
 }
 function balance(n){if(n==null)return;const u=typeof me==='function'?me():null;if(u){u.balance=Number(n);if(typeof save==='function')save();}if(typeof nav==='function')nav();const b=document.getElementById('qphanLiveBalance');if(b)b.textContent=money(n);}
 async function copy(text){try{await navigator.clipboard.writeText(text);toast('Đã sao chép.');}catch(e){const t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();const ok=document.execCommand('copy');t.remove();toast(ok?'Đã sao chép.':'Không sao chép được.');}}
 function receipt(o){
  const overlay=document.createElement('div');overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px';
  const panel=document.createElement('div');panel.style.cssText='background:#17283b;color:#edf5ff;border:1px solid #38516b;border-radius:16px;padding:20px;width:min(420px,100%);max-height:85vh;overflow:auto';
  panel.innerHTML='<h2>Mua thành công</h2><p>Sản phẩm: <b>'+esc2(o.product_name)+'</b></p><p>Thời gian: '+esc2(date(o.created_at)||new Date().toLocaleString('vi-VN'))+'</p><p>Giá: '+money(o.amount)+'</p><p>Tên tài khoản: <b>'+esc2(o.game_username)+'</b></p><p>Mật khẩu: <b>'+esc2(o.game_password)+'</b></p><button class="btn primary" id="qpCopyReceipt">Sao chép tên và mật khẩu</button> <button class="btn ghost" id="qpCloseReceipt">Đóng</button>';
  overlay.appendChild(panel);document.body.appendChild(overlay);
  panel.querySelector('#qpCopyReceipt').onclick=()=>copy('Tên tài khoản: '+o.game_username+'\nMật khẩu: '+o.game_password);
  panel.querySelector('#qpCloseReceipt').onclick=()=>overlay.remove();
 }
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw Error('Không tải được sản phẩm.');catalog=d.products||[];
   const q=(document.getElementById('search')?.value||'').toLowerCase().trim(),cat=document.getElementById('categoryFilter')?.value||'',min=Number(document.getElementById('minPrice')?.value||0),max=Number(document.getElementById('maxPrice')?.value||0);
   const list=catalog.filter(p=>String(p.name||'').toLowerCase().includes(q)&&(!cat||(p.category||'Play Together')===cat)&&(!min||p.price>=min)&&(!max||p.price<=max));
   host.innerHTML=list.map(p=>'<article class="card product"><div class="prodimg">'+(p.image_url?'<img src="'+esc2(p.image_url)+'" alt="">':'<div class="qphan-product-placeholder">PLAY TOGETHER</div>')+'</div><div class="prodbody"><h3>'+esc2(p.name)+'</h3><p>'+esc2(p.description)+'</p><b class="price">'+money(p.price)+'</b><p>Còn '+Number(p.available_accounts||0)+' tài khoản</p><button class="btn primary" data-qp-buy="'+esc2(p.id)+'" '+(Number(p.available_accounts)>0?'':'disabled')+'>Mua ngay</button></div></article>').join('')||'<p>Chưa có sản phẩm.</p>';
   host.querySelectorAll('[data-qp-buy]').forEach(b=>b.onclick=()=>window.qphanBuy(b.dataset.qpBuy));
  }catch(e){host.textContent=e.message;}
 };
 window.qphanBuy=async function(id){
  const p=catalog.find(x=>String(x.id)===String(id));if(!p)return;
  try{await api('/me');}catch(e){toast(e.message);return;}
  modal('Xác nhận mua','<div class="panel"><h3>'+esc2(p.name)+'</h3><p>Giá: '+money(p.price)+'</p></div><button class="btn primary" id="qpConfirm">Xác nhận mua</button><button class="btn ghost" id="qpCancel">Hủy</button>');
  document.getElementById('qpCancel').onclick=()=>closeModal();
  document.getElementById('qpConfirm').onclick=async function(){
   if(buying)return;buying=true;this.disabled=true;
   try{
    const d=await api('/purchase',{product_id:id});const o=d.order||{};
    closeModal();receipt(o);balance(o.balance);
    Promise.resolve(window.productsView()).catch(()=>{});
   }catch(e){toast(e.message);this.disabled=false;}finally{buying=false;}
  };
 };
 window.buy=window.qphanBuy;
 window.openCheckoutUI=function(kind,id){if(kind==='single')return window.qphanBuy(String(id));toast('Vui lòng mua trực tiếp tại sản phẩm.');};
 window.accountTab=async function(type,b){
  const host=document.getElementById('accountcontent');if(!host)return;
  document.querySelectorAll('#modal .tabs .tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');host.dataset.tab=type;host.textContent='Đang tải…';
  try{
   const d=await api(type==='top'?'/deposits':'/orders');if(!host.isConnected||host.dataset.tab!==type)return;
   const rows=type==='top'?d.deposits:d.orders;
   host.innerHTML=(rows||[]).map((o,i)=>type==='top'?'<div class="panel"><b>'+money(o.amount)+'</b> · '+esc2(({paid:'Đã nạp',approved:'Đã duyệt',pending:'Chờ thanh toán',rejected:'Từ chối',expired:'Hết hạn'})[o.status]||o.status)+'<p>'+esc2(o.transfer_code)+' · '+esc2(date(o.created_at))+'</p></div>':'<div class="panel"><b>'+esc2(o.product_name)+'</b><p>Đã mua: '+esc2(date(o.created_at))+' · '+money(o.amount)+'</p>'+(o.game_username&&o.game_password?'<p>Tên tài khoản: '+esc2(o.game_username)+'</p><p>Mật khẩu: '+esc2(o.game_password)+'</p><button class="btn soft" data-qp-copy="'+i+'">Sao chép tên và mật khẩu</button>':'<p>Chưa có thông tin bàn giao.</p>')+'</div>').join('')||(type==='top'?'<p>Chưa có yêu cầu nạp.</p>':'<p>Bạn chưa mua tài khoản nào.</p>');
   host.querySelectorAll('[data-qp-copy]').forEach(b=>b.onclick=()=>{const o=rows[Number(b.dataset.qpCopy)];copy('Tên tài khoản: '+o.game_username+'\nMật khẩu: '+o.game_password);});
  }catch(e){if(host.isConnected)host.textContent=e.message;}
 };
 window.accountBox=async function(){
  try{
   const d=await api('/me');balance(d.wallet.balance);
   modal('Tài khoản của tôi','<div class="balance">SỐ DƯ HIỆN TẠI<br><b id="qphanLiveBalance">'+money(d.wallet.balance)+'</b><br><button class="btn primary" onclick="topupBox()">＋ Gửi yêu cầu nạp</button></div><div class="tabs"><button class="tab active" id="qpBought">Đã mua</button><button class="tab" id="qpTop">Lịch sử nạp</button></div><div id="accountcontent"></div>');
   const a=document.getElementById('qpBought'),b=document.getElementById('qpTop');a.onclick=()=>window.accountTab('buy',a);b.onclick=()=>window.accountTab('top',b);a.onclick();
  }catch(e){toast(e.message);}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();