/* Product catalog only. Checkout and history are handled by server-checkout-fix. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
 const esc2=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let catalog=[], requestSeq=0;
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  const seq=++requestSeq;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw Error('Không tải được sản phẩm.');if(seq!==requestSeq||!host.isConnected)return;catalog=d.products||[];
   const q=(document.getElementById('search')?.value||'').toLowerCase().trim(),cat=document.getElementById('categoryFilter')?.value||'',min=Number(document.getElementById('minPrice')?.value||0),max=Number(document.getElementById('maxPrice')?.value||0);
   const list=catalog.filter(p=>String(p.name||'').toLowerCase().includes(q)&&(!cat||(p.category||'Play Together')===cat)&&(!min||p.price>=min)&&(!max||p.price<=max));
   host.innerHTML=list.map(p=>'<article class="card product"><div class="prodimg">'+(p.image_url?'<img src="'+esc2(p.image_url)+'" alt="">':'<div class="qphan-product-placeholder">PLAY TOGETHER</div>')+'</div><div class="prodbody"><h3>'+esc2(p.name)+'</h3><p>'+esc2(p.description)+'</p><b class="price">'+money(p.price)+'</b><p>'+(Number(p.available_accounts)>0?'Còn '+Number(p.available_accounts)+' tài khoản':'Đã bán hết')+'</p><button class="btn primary" data-qp-buy="'+esc2(p.id)+'" '+(Number(p.available_accounts)>0?'':'disabled')+'>'+(Number(p.available_accounts)>0?'Mua ngay':'Đã bán hết')+'</button></div></article>').join('')||'<p>Chưa có sản phẩm.</p>';
   host.querySelectorAll('[data-qp-buy]').forEach(b=>b.onclick=()=>window.qphanBuy(b.dataset.qpBuy));
  }catch(e){if(seq===requestSeq&&host.isConnected)host.textContent=e.message;}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();
