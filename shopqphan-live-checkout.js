/* Showcase categories. Account stock is shown only after opening a product. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let catalog=[],requestSeq=0;
 const style=document.createElement('style');
 style.textContent=`
 .qp-showcase-card .prodbody{display:flex;flex-direction:column;gap:7px}
 .qp-showcase-card .qp-showcase-action{width:100%;margin-top:4px}
 .qp-account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:10px 0}
 .qp-account-tile{min-width:0;padding:9px;border:1px solid var(--border,#38516b);border-radius:11px;background:var(--panel,#17283b);display:flex;flex-direction:column;gap:6px}
 .qp-account-tile img{width:100%;height:88px;object-fit:cover;border-radius:7px}
 .qp-account-tile .qp-account-name{font-size:12px;font-weight:700}
 .qp-account-tile .qp-account-desc{font-size:11px;line-height:1.35;overflow-wrap:anywhere;max-height:44px;overflow:hidden}
 .qp-account-tile .qp-account-price{font-size:12px;font-weight:700;margin-top:auto}
 .qp-account-footer{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
 @media(max-width:360px){.qp-account-grid{gap:6px}.qp-account-tile{padding:7px}.qp-account-tile img{height:72px}}
 `;
 document.head.appendChild(style);
 function openAccountList(product){
  modal('Tài khoản trong mục: '+esc(product.name),'<p>Đang tải danh sách tài khoản…</p>');
  fetch(QPHAN_BACKEND_URL+'/products/'+encodeURIComponent(product.id)+'/accounts',{cache:'no-store'})
   .then(async r=>{const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được tài khoản.');return d;})
   .then(d=>{
    const accounts=d.accounts||[];
    const cards=accounts.map(a=>'<article class="qp-account-tile">'+(a.image_url?'<img src="'+esc(a.image_url)+'" alt="">':'')+'<div class="qp-account-name">Tài khoản #'+a.number+'</div>'+(a.description?'<div class="qp-account-desc">'+esc(a.description)+'</div>':'')+'<div class="qp-account-price">'+money(a.sale_price??product.price)+'</div><button class="btn primary qp-buy-account" data-qp-buy-account="'+esc(a.id)+'">Mua tài khoản này</button></article>').join('');
    const body=accounts.length
     ?'<p class="small">Có '+accounts.length+' tài khoản đang hiển thị. Bấm mua trên đúng thẻ tài khoản bạn chọn.</p><div class="qp-account-grid">'+cards+'</div>'
     :'<p>Hiện mục này đã hết tài khoản.</p>';
    modal('Tài khoản trong mục: '+esc(product.name),body);
    document.querySelectorAll('[data-qp-buy-account]').forEach(b=>b.onclick=()=>{const accountId=b.dataset.qpBuyAccount;const selected=accounts.find(a=>String(a.id)===String(accountId));closeModal();if(typeof window.qphanBuyAccount==='function')window.qphanBuyAccount(product.id,accountId,selected?.sale_price??product.price);else toast('Chức năng mua tài khoản chưa sẵn sàng.');});
   })
   .catch(e=>modal('Không tải được tài khoản','<p>'+esc(e.message)+'</p><button class="btn ghost" onclick="closeModal()">Đóng</button>'));
 }
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  const seq=++requestSeq;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});
   const d=await r.json();if(!r.ok||!d.success)throw Error('Không tải được sản phẩm.');
   if(seq!==requestSeq||!host.isConnected)return;
   catalog=d.products||[];
   const q=(document.getElementById('search')?.value||'').toLowerCase().trim();
   const cat=document.getElementById('categoryFilter')?.value||'';
   const min=Number(document.getElementById('minPrice')?.value||0),max=Number(document.getElementById('maxPrice')?.value||0);
   const list=catalog.filter(p=>String(p.name||'').toLowerCase().includes(q)&&(!cat||(p.category||'Play Together')===cat)&&(!min||p.price>=min)&&(!max||p.price<=max));
   host.innerHTML=list.map(p=>'<article class="card product qp-showcase-card"><div class="prodimg">'+(p.image_url?'<img src="'+esc(p.image_url)+'" alt="">':'<div class="qphan-product-placeholder">TÀI KHOẢN GAME</div>')+'</div><div class="prodbody"><h3>'+esc(p.name)+'</h3><p>'+esc(p.description||'')+'</p><p>'+(Number(p.available_accounts)>0?'Có '+Number(p.available_accounts)+' tài khoản':'Đã bán hết')+'</p><button class="btn primary qp-showcase-action" data-qp-show="'+esc(p.id)+'" '+(Number(p.available_accounts)>0?'':'disabled')+'>'+(Number(p.available_accounts)>0?'Xem tài khoản':'Đã bán hết')+'</button></div></article>').join('')||'<p>Chưa có mục trưng bày.</p>';
   host.querySelectorAll('[data-qp-show]').forEach(b=>b.onclick=()=>{const p=catalog.find(x=>String(x.id)===String(b.dataset.qpShow));if(p)openAccountList(p);});
  }catch(e){if(seq===requestSeq&&host.isConnected)host.textContent=e.message;}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();