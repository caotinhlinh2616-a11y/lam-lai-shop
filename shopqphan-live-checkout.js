/* Public storefront: compact two-column product showcase with per-product account lists. */
(function(){
 'use strict';
 const money=n=>Number(n||0).toLocaleString('vi-VN')+' đ';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let requestSeq=0;
 const style=document.createElement('style');
 style.textContent=`
 #products .qp-showcase-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .qp-showcase-card{min-width:0;overflow:hidden;border:1px solid #a7a5c8;border-radius:13px;background:#fff;color:#202333;box-shadow:0 1px 2px #0001;display:flex;flex-direction:column}
 .qp-showcase-image{width:100%;height:clamp(112px,34vw,190px);object-fit:cover;background:#eef1f8}
 .qp-showcase-no-image{height:clamp(112px,34vw,190px);display:grid;place-items:center;background:linear-gradient(135deg,#d9e8ff,#f8e5ff);font-weight:800;color:#394b83;text-align:center;padding:8px}
 .qp-showcase-body{padding:10px 8px 12px;display:flex;flex:1;flex-direction:column;gap:8px;text-align:center}
 .qp-showcase-name{font-size:clamp(12px,3.4vw,16px);font-weight:800;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.7em}
 .qp-showcase-price{font-size:clamp(12px,3.4vw,15px);font-weight:800;color:#258b58}
 .qp-showcase-count{font-size:clamp(11px,3vw,14px);font-weight:700;color:#25283a;white-space:nowrap}
 .qp-showcase-count .sold{color:#27a66a}.qp-showcase-count .left{color:#dc4d55}
 .qp-showcase-all{width:100%;border:0;border-radius:24px;padding:10px 5px;background:linear-gradient(#ffb12a,#ff6900 72%,#e63818);color:#fff7a6;text-shadow:1px 2px 2px #7e2600;font-size:clamp(12px,3.3vw,16px);font-weight:900;box-shadow:0 3px 0 #c92e1a;cursor:pointer;margin-top:auto}
 .qp-showcase-all:disabled{opacity:.55;cursor:not-allowed}
 .qp-account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:10px 0}
 .qp-account-tile{min-width:0;padding:9px;border:1px solid var(--border,#38516b);border-radius:11px;background:var(--panel,#17283b);display:flex;flex-direction:column;gap:6px}
 .qp-account-tile img{width:100%;height:88px;object-fit:cover;border-radius:7px}
 .qp-account-tile .qp-account-name{font-size:12px;font-weight:700}
 .qp-account-tile .qp-account-desc{font-size:11px;line-height:1.35;overflow-wrap:anywhere;max-height:44px;overflow:hidden}
 .qp-account-tile .qp-account-price{font-size:12px;font-weight:700;margin-top:auto}
 @media(max-width:360px){#products .qp-showcase-grid{gap:8px}.qp-showcase-body{padding:8px 6px 10px;gap:6px}.qp-showcase-all{padding:9px 3px}}
 `;
 document.head.appendChild(style);
 async function openProductAccounts(product){
  modal(product.name,'<p>Đang tải tài khoản…</p>');
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products/'+encodeURIComponent(product.id)+'/accounts',{cache:'no-store'});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được tài khoản.');
   const accounts=d.accounts||[];
   const cards=accounts.map(account=>'<article class="qp-account-tile">'+(account.image_url?'<img src="'+esc(account.image_url)+'" alt="">':'')+'<div class="qp-account-name">'+esc(product.name)+' · Tài khoản #'+account.number+'</div>'+(account.description?'<div class="qp-account-desc">'+esc(account.description)+'</div>':'')+'<div class="qp-account-price">'+money(account.sale_price??product.price)+'</div><button class="btn primary qp-buy-account" data-qp-product="'+esc(product.id)+'" data-qp-account="'+esc(account.id)+'">Mua tài khoản này</button></article>').join('');
   modal(product.name,accounts.length?'<p class="small">Chọn đúng tài khoản bạn muốn mua.</p><div class="qp-account-grid">'+cards+'</div>':'<p>Sản phẩm này hiện đã hết tài khoản.</p>');
   document.querySelectorAll('[data-qp-account]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.qpAccount;const chosen=accounts.find(a=>String(a.id)===String(id));closeModal();
    if(typeof window.qphanBuyAccount==='function')window.qphanBuyAccount(product.id,id,chosen?.sale_price??product.price);
    else toast('Chức năng mua tài khoản chưa sẵn sàng.');
   });
  }catch(e){modal('Không tải được tài khoản','<p>'+esc(e.message)+'</p><button class="btn ghost" onclick="closeModal()">Đóng</button>');}
 }
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  const seq=++requestSeq;
  host.innerHTML='<p style="text-align:center">Đang tải sản phẩm…</p>';
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được sản phẩm.');
   if(seq!==requestSeq||!host.isConnected)return;
   const products=d.products||[];
   host.innerHTML='<div class="qp-showcase-grid">'+products.map(p=>'<article class="qp-showcase-card">'+(p.image_url?'<img class="qp-showcase-image" src="'+esc(p.image_url)+'" alt="'+esc(p.name)+'">':'<div class="qp-showcase-no-image">'+esc(p.name)+'</div>')+'<div class="qp-showcase-body"><div class="qp-showcase-name">'+esc(p.name)+'</div><div class="qp-showcase-price">Giá chỉ từ: '+money(p.price)+'</div><div class="qp-showcase-count">Đã bán <span class="sold">'+Number(p.sold_accounts||0)+'</span> | Còn lại <span class="left">'+Number(p.available_accounts||0)+'</span></div><button type="button" class="qp-showcase-all" data-qp-open="'+esc(p.id)+'">XEM TẤT CẢ</button></div></article>').join('')+'</div>';
   host.querySelectorAll('[data-qp-open]').forEach(button=>button.addEventListener('click',()=>{const p=products.find(x=>String(x.id)===String(button.dataset.qpOpen));if(p)openProductAccounts(p);}));
   if(!products.length)host.innerHTML='<p style="text-align:center">Chưa có sản phẩm trưng bày.</p>';
  }catch(e){if(seq===requestSeq&&host.isConnected)host.textContent=e.message||'Không tải được sản phẩm.';}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();