/* Public storefront: one simple entry to the admin-managed account inventory. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let requestSeq=0;
 const style=document.createElement('style');
 style.textContent=`
 #products .qp-public-account-entry{width:100%;min-height:54px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border:1px solid var(--border,#38516b);border-radius:12px;background:var(--panel,#17283b);color:inherit;font-size:16px;font-weight:700;text-align:left;cursor:pointer}
 #products .qp-public-account-entry:after{content:'›';font-size:24px;line-height:1}
 .qp-account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:10px 0}
 .qp-account-tile{min-width:0;padding:9px;border:1px solid var(--border,#38516b);border-radius:11px;background:var(--panel,#17283b);display:flex;flex-direction:column;gap:6px}
 .qp-account-tile img{width:100%;height:88px;object-fit:cover;border-radius:7px}
 .qp-account-tile .qp-account-name{font-size:12px;font-weight:700}
 .qp-account-tile .qp-account-desc{font-size:11px;line-height:1.35;overflow-wrap:anywhere;max-height:44px;overflow:hidden}
 .qp-account-tile .qp-account-price{font-size:12px;font-weight:700;margin-top:auto}
 @media(max-width:360px){.qp-account-grid{gap:6px}.qp-account-tile{padding:7px}.qp-account-tile img{height:72px}}
 `;
 document.head.appendChild(style);
 async function openAllAccounts(){
  modal('Danh sách tài khoản','<p>Đang tải tài khoản…</p>');
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được danh mục tài khoản.');
   const products=d.products||[];
   const results=await Promise.all(products.map(async product=>{
    const response=await fetch(QPHAN_BACKEND_URL+'/products/'+encodeURIComponent(product.id)+'/accounts',{cache:'no-store'});
    const data=await response.json();if(!response.ok||!data.success)throw Error(data.message||'Không tải được tài khoản.');
    return (data.accounts||[]).map(account=>({product,account}));
   }));
   const entries=results.flat();
   const cards=entries.map(({product,account})=>'<article class="qp-account-tile">'+(account.image_url?'<img src="'+esc(account.image_url)+'" alt="">':'')+'<div class="qp-account-name">'+esc(product.name)+' · Tài khoản #'+account.number+'</div>'+(account.description?'<div class="qp-account-desc">'+esc(account.description)+'</div>':'')+'<div class="qp-account-price">'+money(account.sale_price??product.price)+'</div><button class="btn primary qp-buy-account" data-qp-product="'+esc(product.id)+'" data-qp-account="'+esc(account.id)+'">Mua tài khoản này</button></article>').join('');
   modal('Danh sách tài khoản',entries.length?'<p class="small">Các tài khoản admin đang trưng bày.</p><div class="qp-account-grid">'+cards+'</div>':'<p>Hiện chưa có tài khoản nào được trưng bày.</p>');
   document.querySelectorAll('[data-qp-account]').forEach(b=>b.onclick=()=>{
    const productId=b.dataset.qpProduct,accountId=b.dataset.qpAccount;
    const chosen=entries.find(x=>String(x.account.id)===String(accountId)&&String(x.product.id)===String(productId));
    closeModal();
    if(typeof window.qphanBuyAccount==='function')window.qphanBuyAccount(productId,accountId,chosen?.account.sale_price??chosen?.product.price);
    else toast('Chức năng mua tài khoản chưa sẵn sàng.');
   });
  }catch(e){modal('Không tải được tài khoản','<p>'+esc(e.message)+'</p><button class="btn ghost" onclick="closeModal()">Đóng</button>');}
 }
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  const seq=++requestSeq;
  const renderEntry=()=>{
   if(!host.isConnected)return;
   if(host.children.length===1&&host.firstElementChild?.id==='qpPublicAccountEntry')return;
   host.innerHTML='<button type="button" class="qp-public-account-entry" id="qpPublicAccountEntry">Xem tài khoản</button>';
   host.querySelector('#qpPublicAccountEntry').onclick=openAllAccounts;
  };
  renderEntry();
  if(!host.dataset.qpEntryGuard){
   host.dataset.qpEntryGuard='1';
   new MutationObserver(()=>renderEntry()).observe(host,{childList:true,subtree:false});
  }
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();