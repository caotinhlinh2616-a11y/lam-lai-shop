/* Product catalog only. Checkout and history are handled by server-checkout-fix. */
(function(){
 const money=n=>Number(n||0).toLocaleString('vi-VN')+'đ';
/* Public account inventory cards */
const publicInventoryStyle=document.createElement('style');
publicInventoryStyle.textContent='.qp-public-accounts{margin:12px 0}.qp-public-accounts h4{margin:0 0 8px;font-size:14px}.qp-public-account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.qp-public-account{display:flex;gap:8px;align-items:center;min-width:0;padding:8px;border:1px solid var(--border,#38516b);border-radius:10px;background:var(--panel,#17283b)}.qp-public-account img{width:56px;height:56px;object-fit:cover;border-radius:7px;flex:none}.qp-public-account div{min-width:0}.qp-public-account b{font-size:12px}.qp-public-account p{font-size:12px;margin:4px 0;overflow-wrap:anywhere}.qp-public-account strong{font-size:13px}@media(max-width:380px){.qp-public-account-grid{grid-template-columns:1fr}}';
document.head.appendChild(publicInventoryStyle);

 const esc2=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let catalog=[], requestSeq=0;
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  const seq=++requestSeq;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw Error('Không tải được sản phẩm.');if(seq!==requestSeq||!host.isConnected)return;catalog=d.products||[];
   const q=(document.getElementById('search')?.value||'').toLowerCase().trim(),cat=document.getElementById('categoryFilter')?.value||'',min=Number(document.getElementById('minPrice')?.value||0),max=Number(document.getElementById('maxPrice')?.value||0);
   const list=catalog.filter(p=>String(p.name||'').toLowerCase().includes(q)&&(!cat||(p.category||'Play Together')===cat)&&(!min||p.price>=min)&&(!max||p.price<=max));
   host.innerHTML=list.map(p=>{
    const accounts=Array.isArray(p.accounts)?p.accounts:[];
    const accountList=accounts.length
     ?'<section class="qp-public-accounts"><h4>Tài khoản đang có ('+accounts.length+')</h4><div class="qp-public-account-grid">'+accounts.map((a,i)=>'<article class="qp-public-account">'+(a.image_url?'<img src="'+esc2(a.image_url)+'" alt="">':'')+'<div><b>Tài khoản #'+(i+1)+'</b>'+(a.description?'<p>'+esc2(a.description)+'</p>':'')+'<strong>'+money(a.sale_price??p.price)+'</strong></div></article>').join('')+'</div></section>'
     :'<p>Đã bán hết</p>';
    return '<article class="card product"><div class="prodimg">'+(p.image_url?'<img src="'+esc2(p.image_url)+'" alt="">':'<div class="qphan-product-placeholder">TÀI KHOẢN GAME</div>')+'</div><div class="prodbody"><h3>'+esc2(p.name)+'</h3><p>'+esc2(p.description)+'</p><b class="price">'+money(p.price)+'</b><p>'+(accounts.length?'Còn '+accounts.length+' tài khoản':'Đã bán hết')+'</p>'+accountList+'<button class="btn primary" data-qp-buy="'+esc2(p.id)+'" '+(accounts.length?'':'disabled')+'>'+(accounts.length?'Mua 1 tài khoản':'Đã bán hết')+'</button></div></article>';
   }).join('')||'<p>Chưa có sản phẩm.</p>';
   host.querySelectorAll('[data-qp-buy]').forEach(b=>b.onclick=()=>window.qphanBuy(b.dataset.qpBuy));
  }catch(e){if(seq===requestSeq&&host.isConnected)host.textContent=e.message;}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.productsView(),{once:true});else window.productsView();
})();
