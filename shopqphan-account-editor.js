(function(){
'use strict';
let sequence=0;
async function api(path,method='GET',body){
 const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập lại.');
 const response=await fetch(QPHAN_BACKEND_URL+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok||!data.success)throw Error(data.message||'Lỗi máy chủ');return data;
}
const node=(tag,value)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;return e;};
const button=(value,handler)=>{const e=node('button',value);e.type='button';e.className='btn';e.addEventListener('click',handler);return e;};
function field(host,label,type,value){
 const row=node('div');row.className='formrow';row.append(node('label',label));
 const e=node(type==='textarea'?'textarea':'input');e.className='field';if(type!=='textarea')e.type=type;if(type!=='file')e.value=value??'';row.append(e);host.append(row);return e;
}
function imageField(host,label,current){
 const input=field(host,label,'file','');input.accept='image/png,image/jpeg,image/webp';
 let value=current||'',reading=false;const preview=node('img');preview.style.cssText='display:block;max-width:180px;max-height:130px;object-fit:contain;margin:8px 0';if(value)preview.src=value;host.append(preview);
 input.addEventListener('change',()=>{const f=input.files?.[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>2*1024*1024){toast('Ảnh phải là PNG, JPG hoặc WebP, tối đa 2 MB.');input.value='';return;}reading=true;const reader=new FileReader();reader.onload=()=>{value=String(reader.result||'');preview.src=value;reading=false;};reader.onerror=()=>{reading=false;toast('Không đọc được ảnh.');};reader.readAsDataURL(f);});
 return {get value(){return value;},get reading(){return reading;},clear(){value='';input.value='';preview.removeAttribute('src');}};
}
const previous=adminPage;
adminPage=async function(page,nav){
 if(page!=='products')return previous(page,nav);
 const ticket=++sequence;document.querySelectorAll('.side button').forEach(x=>x.classList.remove('active'));if(nav)nav.classList.add('active');
 const host=document.getElementById('admincontent');if(!host)return;
 const staleModal=document.getElementById('modal');if(staleModal)staleModal.replaceChildren();
 host.replaceChildren(node('p','Đang tải sản phẩm và kho tài khoản…'));
 const refresh=()=>adminPage('products',nav);
 try{
  const data=await api('/admin/products');if(ticket!==sequence||!host.isConnected)return;
  host.replaceChildren();host.append(node('h3','Quản lý sản phẩm và kho tài khoản'));
  host.append(button('＋ Thêm sản phẩm',()=>productForm(null)));
  function productForm(product){
   const panel=node('section');panel.className='panel';panel.style.marginTop='12px';panel.append(node('h3',product?'Sửa sản phẩm':'Thêm sản phẩm'));
   const name=field(panel,'Tên sản phẩm','text',product?.name||'');
   const description=field(panel,'Mô tả sản phẩm','textarea',product?.description||'');
   const price=field(panel,'Giá bán mặc định (VNĐ)','number',product?.price??'');
   const photo=imageField(panel,'Ảnh sản phẩm',product?.image_url||'');
   const save=button('Lưu sản phẩm',async()=>{if(!name.value.trim()||price.value===''||!Number.isSafeInteger(Number(price.value))||Number(price.value)<0)return toast('Nhập tên và giá hợp lệ.');if(photo.reading)return toast('Đang đọc ảnh.');save.disabled=true;try{await api(product?'/admin/products/'+encodeURIComponent(product.id):'/admin/products',product?'PATCH':'POST',{name:name.value.trim(),description:description.value,price:Number(price.value),image_url:photo.value});toast('Đã lưu sản phẩm.');refresh();}catch(e){toast(e.message);save.disabled=false;}});
   panel.append(save,button('Hủy',refresh));host.prepend(panel);
  }
  for(const product of data.products||[]){
   const card=node('section');card.className='panel';card.style.marginTop='12px';
   if(product.image_url){const img=node('img');img.src=product.image_url;img.alt='';img.style.cssText='max-width:140px;max-height:110px;object-fit:contain';card.append(img);}
   card.append(node('h4',product.name),node('p',product.description||''),node('p','Giá mặc định: '+Number(product.price||0).toLocaleString('vi-VN')+'đ · Còn '+Number(product.available_accounts||0)+' tài khoản'));
   card.append(button('Sửa sản phẩm',()=>productForm(product)));
   const inventory=node('div');inventory.style.marginTop='10px';
   card.append(button('＋ Thêm tài khoản game',()=>accountForm(product,null)),button('Xem kho tài khoản',async()=>{
    inventory.textContent='Đang tải kho…';try{const result=await api('/admin/products/'+encodeURIComponent(product.id)+'/accounts');inventory.replaceChildren();if(!result.accounts?.length){inventory.append(node('p','Kho hiện không còn tài khoản.'));return;}
     for(const account of result.accounts){const item=node('div');item.className='panel';item.style.marginTop='8px';if(account.image_url){const img=node('img');img.src=account.image_url;img.alt='';img.style.cssText='max-width:110px;max-height:90px;object-fit:contain';item.append(img);}item.append(node('b',account.game_username),node('p',account.description||'Chưa có mô tả'),node('p','Giá riêng: '+(account.sale_price==null?'Dùng giá sản phẩm':Number(account.sale_price).toLocaleString('vi-VN')+'đ')),node('p',account.is_hidden?'Đang ẩn':'Đang hiển thị'));
      item.append(button('Sửa tài khoản',()=>accountForm(product,account)),button(account.is_hidden?'Hiện tài khoản':'Ẩn tài khoản',async()=>{try{await api('/admin/products/'+encodeURIComponent(product.id)+'/accounts/'+encodeURIComponent(account.id),'PATCH',{is_hidden:!account.is_hidden});toast('Đã cập nhật trạng thái.');refresh();}catch(e){toast(e.message);}}));inventory.append(item);
     }
    }catch(e){inventory.textContent=e.message;}
   }),inventory);host.append(card);
  }
  function accountForm(product,account){
   const panel=node('section');panel.className='panel';panel.style.marginTop='12px';panel.append(node('h3',account?'Sửa tài khoản riêng':'Thêm tài khoản game'));
   const username=field(panel,'Tên đăng nhập game','text',account?.game_username||'');
   const password=field(panel,'Mật khẩu game (để trống nếu không đổi)','password','');
   const description=field(panel,'Mô tả tài khoản','textarea',account?.description||'');
   const price=field(panel,'Giá bán riêng (VNĐ) — để trống dùng giá sản phẩm','number',account?.sale_price??'');
   const photo=imageField(panel,'Ảnh tài khoản',account?.image_url||'');
   panel.append(button('Xóa ảnh',()=>photo.clear()));
   const save=button(account?'Lưu thay đổi':'Thêm vào kho',async()=>{
    if(!username.value.trim())return toast('Nhập tên đăng nhập game.');if(!account&&!password.value)return toast('Nhập mật khẩu game.');if(photo.reading)return toast('Đang đọc ảnh.');if(price.value!==''&&(!Number.isSafeInteger(Number(price.value))||Number(price.value)<0))return toast('Giá bán không hợp lệ.');
    const body={game_username:username.value.trim(),description:description.value,sale_price:price.value===''?null:Number(price.value),image_url:photo.value};if(password.value)body.game_password=password.value;save.disabled=true;
    try{const path='/admin/products/'+encodeURIComponent(product.id)+'/accounts'+(account?'/'+encodeURIComponent(account.id):'');await api(path,account?'PATCH':'POST',body);toast(account?'Đã sửa đúng tài khoản đã chọn.':'Đã thêm tài khoản.');refresh();}catch(e){toast(e.message);save.disabled=false;}
   });
   panel.append(save,button('Hủy',refresh));host.prepend(panel);
  }
 }catch(error){if(ticket===sequence)host.textContent=error.message;}
};
})();