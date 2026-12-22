(function(){
'use strict';
let seq=0;
async function api(path,method='GET',body){
 const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập lại.');
 const r=await fetch(QPHAN_BACKEND_URL+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Lỗi máy chủ');return d;
}
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e;};
const btn=(txt,fn)=>{const e=el('button',txt);e.className='btn';e.type='button';e.onclick=fn;return e;};
const field=(host,label,type,value)=>{
 const row=el('div');row.className='formrow';row.append(el('label',label));
 const input=el(type==='textarea'?'textarea':'input');input.className='field';if(type!=='textarea')input.type=type;
 if(type!=='file')input.value=value??'';row.append(input);host.append(row);return input;
};
function imageField(host,label,current){
 const input=field(host,label,'file','');input.accept='image/png,image/jpeg,image/webp';
 let value=current||'',reading=false;
 const preview=el('img');preview.style.cssText='display:block;max-width:180px;max-height:130px;object-fit:contain;margin:8px 0';if(value)preview.src=value;host.append(preview);
 input.onchange=()=>{const f=input.files&&input.files[0];if(!f)return;
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>2*1024*1024){toast('Ảnh phải là PNG, JPG hoặc WebP và tối đa 2 MB.');input.value='';return;}
  reading=true;const reader=new FileReader();reader.onload=()=>{value=String(reader.result||'');preview.src=value;reading=false;};reader.onerror=()=>{reading=false;toast('Không đọc được ảnh.');};reader.readAsDataURL(f);
 };
 return {get value(){return value;},get reading(){return reading;},clear(){value='';input.value='';preview.removeAttribute('src');}};
}
const old=adminPage;
adminPage=async function(pg,navButton){
 if(pg!=='products')return old(pg,navButton);
 const ticket=++seq;document.querySelectorAll('.side button').forEach(x=>x.classList.remove('active'));if(navButton)navButton.classList.add('active');
 const host=document.getElementById('admincontent');if(!host)return;host.textContent='Đang tải kho tài khoản…';
 try{
  const data=await api('/admin/products');if(ticket!==seq||!host.isConnected)return;host.replaceChildren();
  const refresh=()=>adminPage('products',navButton);
  host.append(el('h3','Sản phẩm và kho tài khoản'));
  for(const p of data.products||[]){
   const card=el('section');card.className='panel';
   if(p.image_url){const im=el('img');im.src=p.image_url;im.style.cssText='max-width:130px;max-height:100px;object-fit:contain';card.append(im);}
   card.append(el('h4',p.name),el('p',p.description||''),el('p','Giá sản phẩm: '+Number(p.price).toLocaleString('vi-VN')+'đ · Còn '+p.available_accounts+' tài khoản'));
   const list=el('div');list.style.marginTop='12px';
   const showInventory=async()=>{
    list.textContent='Đang tải tài khoản…';
    try{
     const result=await api('/admin/products/'+encodeURIComponent(p.id)+'/accounts');list.replaceChildren();
     if(!result.accounts?.length){list.append(el('p','Đã bán hết / không còn trong kho.'));return;}
     for(const a of result.accounts){
      const item=el('div');item.className='panel';item.style.marginTop='10px';
      if(a.image_url){const im=el('img');im.src=a.image_url;im.style.cssText='max-width:120px;max-height:90px;object-fit:contain';item.append(im);}
      item.append(el('b',a.game_username),el('p',a.description||'Chưa có mô tả'),el('p','Giá riêng: '+(a.sale_price==null?'Dùng giá sản phẩm':Number(a.sale_price).toLocaleString('vi-VN')+'đ')));
      const actions=el('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
      actions.append(btn('Sửa tài khoản',()=>editAccount(p,a)),btn(a.is_hidden?'Hiện':'Ẩn',async()=>{try{await api('/admin/products/'+encodeURIComponent(p.id)+'/accounts/'+encodeURIComponent(a.id),'PATCH',{is_hidden:!a.is_hidden});await showInventory();}catch(e){toast(e.message);}}));
      item.append(actions);list.append(item);
     }
    }catch(e){list.textContent=e.message;}
   };
   card.append(btn('＋ Thêm tài khoản',()=>addAccount(p)),btn('Xem kho tài khoản',showInventory),list);host.append(card);
  }
  function accountForm(p,a){
   const panel=el('div');panel.className='panel';panel.style.marginTop='12px';
   panel.append(el('h4',a?'Sửa tài khoản riêng':'Thêm tài khoản vào '+p.name));
   const username=field(panel,'Tên đăng nhập game','text',a?.game_username||'');
   const password=field(panel,'Mật khẩu game (để trống nếu không đổi)','password','');
   const description=field(panel,'Mô tả tài khoản','textarea',a?.description||'');
   const price=field(panel,'Giá bán riêng (VNĐ) — để trống dùng giá sản phẩm','number',a?.sale_price??'');
   const image=imageField(panel,'Ảnh tài khoản',a?.image_url||'');
   panel.append(btn('Xóa ảnh',()=>image.clear()));
   const save=btn(a?'Lưu thay đổi':'Thêm vào kho',async()=>{
    if(!username.value.trim())return toast('Nhập tên đăng nhập game.');
    if(!a&&!password.value)return toast('Nhập mật khẩu game.');
    if(image.reading)return toast('Đang tải ảnh, chờ một chút.');
    if(price.value!==''&&(!Number.isSafeInteger(Number(price.value))||Number(price.value)<0))return toast('Giá bán không hợp lệ.');
    const body={game_username:username.value.trim(),description:description.value,sale_price:price.value===''?null:Number(price.value),image_url:image.value};
    if(password.value)body.game_password=password.value;
    save.disabled=true;
    try{
     const path='/admin/products/'+encodeURIComponent(p.id)+'/accounts'+(a?'/'+encodeURIComponent(a.id):'');
     await api(path,a?'PATCH':'POST',body);toast(a?'Đã cập nhật riêng tài khoản.':'Đã thêm tài khoản.');await refresh();
    }catch(e){toast(e.message);save.disabled=false;}
   });
   panel.append(save,btn('Hủy',refresh));return panel;
  }
  function addAccount(p){host.prepend(accountForm(p,null));}
  function editAccount(p,a){host.prepend(accountForm(p,a));}
 }catch(e){if(ticket===seq)host.textContent=e.message;}
};
})();