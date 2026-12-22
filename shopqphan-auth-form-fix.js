/* ShopQPhan registration UX patch: server-confirmed email, 8-char password, visibility toggles. */
(function(){
  const BACKEND = 'https://shopqphan-api-new.onrender.com';
  function passwordField(id,label,autocomplete){
    return '<div class="formrow"><label>'+label+'</label><div style="display:flex;gap:8px;align-items:center"><input class="field" style="flex:1;min-width:0" id="'+id+'" type="password" autocomplete="'+autocomplete+'"><button class="btn soft" type="button" data-toggle-password="'+id+'" aria-label="Hiện mật khẩu" style="white-space:nowrap">Hiện</button></div></div>';
  }
  document.addEventListener('click',function(e){
    const b=e.target.closest('[data-toggle-password]');
    if(!b)return;
    const input=document.getElementById(b.getAttribute('data-toggle-password'));
    if(!input)return;
    const show=input.type==='password';
    input.type=show?'text':'password';
    b.textContent=show?'Ẩn':'Hiện';
    b.setAttribute('aria-label',show?'Ẩn mật khẩu':'Hiện mật khẩu');
  });
  window.registerBox=function(){
    modal('Tạo tài khoản',
      ''+
      '<div class="formrow"><label>Tên hiển thị</label><input class="field" id="rn" autocomplete="name"></div>'+
      '<div class="formrow"><label>Tên đăng nhập</label><input class="field" id="ru" autocomplete="username"></div>'+
      '<div class="formrow"><label>Email</label><input class="field" id="re" type="email" autocomplete="email" placeholder="Nhập email của bạn"></div>'+
      passwordField('rp','Mật khẩu (ít nhất 8 ký tự)','new-password')+
      passwordField('rpConfirm','Nhập lại mật khẩu','new-password')+
      '<button class="btn primary" style="width:100%" onclick="register()">Tạo tài khoản</button>'+
      '<p class="small">Đã có tài khoản? <a onclick="loginBox()">Đăng nhập</a></p>');
  };
  window.register=async function(){
    const name=document.getElementById('rn')?.value.trim()||'';
    const username=document.getElementById('ru')?.value.trim()||'';
    const email=document.getElementById('re')?.value.trim().toLowerCase()||'';
    const password=document.getElementById('rp')?.value||'';
    const confirm=document.getElementById('rpConfirm')?.value||'';
    if(!name||!username||!email||!password)return toast('Vui lòng nhập đầy đủ thông tin.');
    if(password.length<8)return toast('Mật khẩu phải có ít nhất 8 ký tự.');
    if(password!==confirm)return toast('Mật khẩu nhập lại không khớp.');
    const button=document.querySelector('#modal button[onclick="register()"]');
    if(button){button.disabled=true;button.textContent='Đang tạo tài khoản…';}
    try{
      const response=await fetch(BACKEND+'/auth-register',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,username,email,password})
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success)throw new Error(result.message||'Không thể tạo tài khoản.');
      if(result.session){
        const c=qphanGetAuth();
        const {data,error}=await c.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});
        if(error)throw error;
        await qphanFinishAuth(data.session,username,name);
      }else{
        closeModal();
        toast('Tạo tài khoản thành công. Bạn có thể đăng nhập ngay.');
        loginBox();
      }
    }catch(err){
      toast('Đăng ký thất bại: '+(err.message||'Vui lòng thử lại.'));
      if(button){button.disabled=false;button.textContent='Tạo tài khoản';}
    }
  };
    window.loginBox=function(){
    modal('Đăng nhập',
      '<div class="formrow"><label>Tên đăng nhập hoặc Email</label><input class="field" id="lu" autocomplete="username"></div>'+
      passwordField('lp','Mật khẩu','current-password')+
      '<button class="btn primary" style="width:100%" onclick="login()">Đăng nhập</button>'+
      '<p class="small">Chưa có tài khoản? <a onclick="registerBox()">Đăng ký</a></p>');
  };
})();
/* Deposit QR safety fix: always use the QR URL returned by the backend. */
window.sendTopup=async function(){
  const amount=Number(document.getElementById('ta')?.value||0), u=me(), result=document.getElementById('qphanTopupResult');
  if(!u)return loginBox();
  if(!Number.isSafeInteger(amount)||amount<1000)return toast('Số tiền tối thiểu 1.000đ.');
  try{
    const session=await qphanSession();
    if(!session)return toast('Phiên đăng nhập hết hạn. Hãy đăng nhập lại.');
    if(result)result.innerHTML='<p class="small">Đang tạo yêu cầu nạp…</p>';
    const response=await fetch(QPHAN_BACKEND_URL+'/deposit',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},body:JSON.stringify({amount})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.success===false)throw new Error(data.message||data.error||('Máy chủ trả về HTTP '+response.status));
    const order=data.order||data.deposit||data.data||data;
    const code=order.transfer_code||order.transferCode||data.transfer_code||data.transferCode||order.code||data.code;
    const finalAmount=Number(order.amount||data.amount||amount);
    const qr=data.qr_url||order.qr_url;
    if(!code)throw new Error('Máy chủ chưa trả mã chuyển khoản. Không chuyển tiền; vui lòng kiểm tra API /deposit.');
    if(!qr)throw new Error('Backend chưa trả URL QR. Không chuyển tiền; vui lòng kiểm tra cấu hình tài khoản nhận trên Render.');
    window.qphanLastTransferCode=String(code);
    if(result)result.innerHTML=`<div class="notice success"><b>Đã tạo yêu cầu nạp tiền</b><p>Số tiền: <b>${cash(finalAmount)}</b></p><p>Nội dung chuyển khoản: <b>${esc(code)}</b></p><img src="${esc(qr)}" alt="QR chuyển khoản" style="display:block;width:min(100%,300px);margin:12px auto;border-radius:10px;background:#fff"><p class="small">Chuyển khoản đúng số tiền và nội dung trên. Ví chỉ được cộng sau khi SePay xác nhận.</p><button class="btn soft" onclick="qphanCopyTransferCode()">Sao chép nội dung</button></div>`;
    db.topups.push({id:order.id||Date.now(),userId:u.id,amount:finalAmount,code,status:'pending',date:new Date().toLocaleString('vi-VN'),serverOrder:true});save();
  }catch(e){
    if(result)result.innerHTML=`<div class="notice">${esc(e.message||'Không thể tạo yêu cầu nạp.')}</div>`;
    else toast(e.message||'Không thể tạo yêu cầu nạp.');
  }
};

(function(){
const old=adminPage;
adminPage=async function(pg,b){
const c=document.getElementById('admincontent');if(!c)return;
document.querySelectorAll('#adminroot .side button').forEach(x=>{if(x.textContent.includes('Dữ liệu demo'))x.remove();x.classList.remove('active')});if(b)b.classList.add('active');
if(!['home','products'].includes(pg)){if(typeof old==='function')return old(pg,b);c.innerHTML='<h3>Quản trị</h3><p>Không tải được mục quản trị này.</p>';return;}
c.textContent='Đang tải dữ liệu...';
try{
const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập.');
async function req(path,method='GET',body){const r=await fetch(QPHAN_BACKEND_URL+path,{method,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Có lỗi');return d;}
const data=await req('/admin/products');if(!c.isConnected)return;const products=data.products||[];
if(pg==='home'){c.innerHTML='<div class="dash"><div class="panel"><span>Sản phẩm đang bán</span><b>'+products.filter(p=>p.active).length+'</b></div><div class="panel"><span>Tài khoản còn</span><b>'+products.reduce((n,p)=>n+Number(p.available_accounts||0),0)+'</b></div></div><div class="panel">Chọn chức năng ở thanh bên trái.</div>';return;}
c.innerHTML='<h3>Quản lý tài khoản</h3><button class="btn primary" id="qpAdd">＋ Thêm sản phẩm</button><div id="qpList"></div>';
const list=c.querySelector('#qpList');
function button(label,fn){const x=document.createElement('button');x.className='btn';x.textContent=label;x.onclick=fn;return x;}
products.forEach(p=>{const row=document.createElement('div');row.className='panel';const name=document.createElement('b');name.textContent=p.name;row.append(name,document.createElement('br'),document.createTextNode(Number(p.price).toLocaleString('vi-VN')+' đ • Còn '+p.available_accounts+' • '+(p.active?'Đang bán':'Đã ẩn')),document.createElement('br'),button('Sửa',()=>form(p)),button('Thêm tài khoản game',()=>account(p)),button('Ẩn',async()=>{if(!confirm('Ẩn sản phẩm này?'))return;try{await req('/admin/products/'+encodeURIComponent(p.id),'DELETE');adminPage('products',b);}catch(e){alert(e.message)}}));list.append(row);});
if(!products.length)list.textContent='Chưa có sản phẩm.';
c.querySelector('#qpAdd').onclick=()=>form(null);
function form(p){const box=document.createElement('div');box.className='panel';box.innerHTML='<h3>'+(p?'Sửa sản phẩm':'Thêm sản phẩm')+'</h3><p>Tên</p><input class="field" name="name"><p>Giá</p><input class="field" name="price" type="number" min="0"><p>Ảnh sản phẩm</p><input class="field" name="photo" type="file" accept="image/*"><img name="preview" style="max-width:160px;display:none"><button class="btn" name="removePhoto" type="button">Bỏ ảnh</button><p>Mô tả</p><textarea class="field" name="desc"></textarea><p><label><input type="checkbox" name="active"> Đang bán</label></p><button class="btn primary" name="save">Lưu</button><button class="btn" name="cancel">Hủy</button><p name="msg"></p>';
const el=n=>box.querySelector('[name="'+n+'"]');let photo=p?.image_url||'';let loading=false;const preview=()=>{el('preview').src=photo;el('preview').style.display=photo?'block':'none';};preview();el('removePhoto').onclick=()=>{photo='';el('photo').value='';preview();};el('photo').onchange=async()=>{const f=el('photo').files[0];if(!f)return;loading=true;try{const bitmap=await createImageBitmap(f);const c=document.createElement('canvas');const scale=Math.min(1,600/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);photo=c.toDataURL('image/jpeg',0.72);if(photo.length>200000)throw Error('Ảnh quá lớn.');preview();}catch(e){el('msg').textContent=e.message||'Không đọc được ảnh.';}finally{loading=false;}};el('name').value=p?.name||'';el('price').value=p?.price??'';el('desc').value=p?.description||'';el('active').checked=p?.active??true;el('cancel').onclick=()=>box.remove();el('save').onclick=async()=>{try{el('save').disabled=true;if(loading)throw Error('Đang xử lý ảnh.');const body={name:el('name').value.trim(),price:Number(el('price').value),description:el('desc').value,active:el('active').checked,image_url:photo};if(!body.name||el('price').value===''||!Number.isSafeInteger(body.price)||body.price<0)throw Error('Nhập tên và giá hợp lệ.');await req('/admin/products'+(p?'/'+encodeURIComponent(p.id):''),p?'PATCH':'POST',body);adminPage('products',b);}catch(e){el('msg').textContent=e.message;el('save').disabled=false;}};c.prepend(box);}
function account(p){const box=document.createElement('div');box.className='panel';box.innerHTML='<h3>Thêm tài khoản game</h3><p>Tên đăng nhập</p><input class="field" name="u" autocomplete="off"><p>Mật khẩu</p><input class="field" name="pw" type="password" autocomplete="new-password"><button class="btn primary" name="save">Lưu</button><button class="btn" name="cancel">Hủy</button><p name="msg"></p>';const el=n=>box.querySelector('[name="'+n+'"]');el('cancel').onclick=()=>box.remove();el('save').onclick=async()=>{try{el('save').disabled=true;await req('/admin/products/'+encodeURIComponent(p.id)+'/accounts','POST',{game_username:el('u').value.trim(),game_password:el('pw').value});adminPage('products',b);}catch(e){el('msg').textContent=e.message;el('save').disabled=false;}};c.prepend(box);}
}catch(e){c.textContent='Lỗi: '+e.message;}
};
})();
/* Live read-only admin views */
(function(){
const previous=adminPage;
const labels={topups:'Yêu cầu nạp',orders:'Đơn hàng',users:'Khách hàng'};
adminPage=async function(pg,b){
if(!labels[pg])return previous(pg,b);
const c=document.getElementById('admincontent');if(!c)return;
document.querySelectorAll('#adminroot .side button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');
c.textContent='Đang tải dữ liệu...';
try{
const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập.');
const r=await fetch(QPHAN_BACKEND_URL+'/admin/overview',{headers:{Authorization:'Bearer '+session.access_token}});
const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được dữ liệu.');
if(!c.isConnected||!b?.classList.contains('active'))return;
const h=document.createElement('h3');h.textContent=labels[pg];c.replaceChildren(h);
const rows=pg==='users'?d.users:pg==='orders'?d.orders:d.deposits;
const cols=pg==='users'?[['Tên đăng nhập','username'],['Tên','display_name'],['Email','email'],['Vai trò','role']]:pg==='orders'?[['Sản phẩm','product_name'],['Khách','user_id'],['Số tiền','amount'],['Trạng thái','status'],['Ngày','created_at']]:[['Mã nạp','transfer_code'],['Khách','user_id'],['Số tiền','amount'],['Trạng thái','status'],['Ngày','created_at']];
if(!rows?.length){const p=document.createElement('p');p.textContent='Chưa có dữ liệu.';c.append(p);return;}
const wrap=document.createElement('div');wrap.className='tablewrap';const table=document.createElement('table');const head=table.insertRow();cols.forEach(([label])=>{const th=document.createElement('th');th.textContent=label;head.append(th)});
rows.forEach(row=>{const tr=table.insertRow();cols.forEach(([,key])=>{const td=tr.insertCell();let v=row[key];if(key==='amount')v=Number(v).toLocaleString('vi-VN')+' đ';if(key==='created_at'&&v)v=new Date(v).toLocaleString('vi-VN');if(key==='user_id')v=d.users?.find(u=>u.id===v)?.username||v;td.textContent=String(v??'');});});wrap.append(table);c.append(wrap);
}catch(e){c.textContent='Lỗi: '+e.message;}
};
})();

/* Live admin dashboard: real data only. */
(function(){
 const previous=adminPage;
 adminPage=async function(pg,b){
  if(pg!=='home')return previous(pg,b);
  const c=document.getElementById('admincontent');if(!c)return;
  document.querySelectorAll('#adminroot .side button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');
  c.textContent='Đang tải tổng quan...';
  try{
   const session=await qphanSession();if(!session)throw Error('Vui lòng đăng nhập.');
   const get=async path=>{const r=await fetch(QPHAN_BACKEND_URL+path,{headers:{Authorization:'Bearer '+session.access_token}});const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được dữ liệu.');return d;};
   const [p,d]=await Promise.all([get('/admin/products'),get('/admin/overview')]);
   if(!c.isConnected||!b?.classList.contains('active'))return;
   const dash=document.createElement('div');dash.className='dash';
   const products=p.products||[], orders=d.orders||[], deposits=d.deposits||[];
   const metrics=[['Sản phẩm đang bán',products.filter(x=>x.active).length],['Tài khoản còn',products.reduce((n,x)=>n+Number(x.available_accounts||0),0)],['Khách hàng',(d.users||[]).length],['Đơn hàng',orders.length],['Nạp tiền chờ xử lý',deposits.filter(x=>x.status==='pending').length]];
   for(const [label,value] of metrics){const panel=document.createElement('div');panel.className='panel';const span=document.createElement('span');span.textContent=label;const count=document.createElement('b');count.textContent=String(value);panel.append(span,count);dash.append(panel);}
   const note=document.createElement('div');note.className='panel';note.textContent='Tổng quan dữ liệu thật từ máy chủ.';c.replaceChildren(dash,note);
  }catch(e){c.textContent='Lỗi: '+e.message;}
 };
})();

/* Inventory controls for real, unsold game accounts. */
(function(){
 const previous=adminPage;
 adminPage=async function(pg,b){
  await previous(pg,b);
  if(pg!=='products'||!b?.classList.contains('active'))return;
  const list=document.getElementById('qpList');if(!list)return;
  const session=await qphanSession();if(!session||!list.isConnected)return;
  async function request(path,method='GET',body){
   const r=await fetch(QPHAN_BACKEND_URL+path,{method,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không thực hiện được.');return d;
  }
  try{
   const {products}=await request('/admin/products');
   if(!list.isConnected)return;
   Array.from(list.children).forEach((row,i)=>{
    const p=products[i];if(!p)return;
    const btn=document.createElement('button');btn.className='btn';btn.textContent='Danh sách tài khoản';
    btn.onclick=async()=>{
     const c=document.getElementById('admincontent');if(!c)return;
     const panel=document.createElement('div');panel.className='panel';panel.textContent='Đang tải...';c.prepend(panel);
     const base='/admin/products/'+encodeURIComponent(p.id)+'/accounts';
     function button(label,fn){const x=document.createElement('button');x.className='btn';x.textContent=label;x.onclick=fn;return x;}
     async function show(){
      try{
       const {accounts}=await request(base);panel.replaceChildren();
       const h=document.createElement('h3');h.textContent='Tài khoản: '+p.name;panel.append(h,button('Đóng',()=>panel.remove()));
       if(!accounts.length){const t=document.createElement('p');t.textContent='Chưa có tài khoản.';panel.append(t);}
       accounts.forEach(a=>{
        const line=document.createElement('div');line.className='panel';
        const label=document.createElement('p');label.textContent=a.game_username+' • '+(a.status==='available'?(a.is_hidden?'Đang ẩn':'Đang hiển thị'):a.status);line.append(label);
        if(a.status==='available'){
         line.append(button(a.is_hidden?'Hiện tài khoản':'Ẩn tài khoản',async()=>{try{await request(base+'/'+encodeURIComponent(a.id),'PATCH',{is_hidden:!a.is_hidden});await show();}catch(e){alert(e.message);}}),
          button('Sửa',()=>{
          const form=document.createElement('div');form.innerHTML='<p>Tên đăng nhập</p><input class="field" name="u"><p>Mật khẩu mới</p><input class="field" name="pw" type="password" autocomplete="new-password"><p name="msg"></p>';
          const u=form.querySelector('[name=u]'),pw=form.querySelector('[name=pw]');u.value=a.game_username;
          form.append(button('Lưu',async()=>{try{await request(base+'/'+encodeURIComponent(a.id),'PATCH',{game_username:u.value,game_password:pw.value});await show();}catch(e){form.querySelector('[name=msg]').textContent=e.message;}}),button('Hủy',()=>form.remove()));line.append(form);
         }),button('Xóa',async()=>{if(!confirm('Xóa tài khoản này khỏi kho?'))return;try{await request(base+'/'+encodeURIComponent(a.id),'DELETE');await show();}catch(e){alert(e.message);}}));
        }
        panel.append(line);
       });
      }catch(e){panel.textContent='Lỗi: '+e.message;panel.append(button('Đóng',()=>panel.remove()));}
     }
     await show();
    };
    row.append(btn);
   });
  }catch(e){console.error(e);}
 };
})();

/* Customer and sales summaries from live administration data. */
(function(){
 const previous=adminPage;
 adminPage=async function(pg,b){
  if(pg!=='users'&&pg!=='home')return previous(pg,b);
  await previous(pg,b);
  const c=document.getElementById('admincontent');
  if(!c||!b?.classList.contains('active'))return;
  try{
   const session=await qphanSession();if(!session)return;
   const r=await fetch(QPHAN_BACKEND_URL+'/admin/overview',{headers:{Authorization:'Bearer '+session.access_token}});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được dữ liệu.');
   if(!c.isConnected||!b.classList.contains('active'))return;
   const users=d.users||[],orders=d.orders||[];
   const money=n=>Number(n||0).toLocaleString('vi-VN')+' đ';
   if(pg==='home'){
    const paid=orders.filter(o=>['paid','completed','success','delivered'].includes(String(o.status).toLowerCase()));
    const panel=document.createElement('div');panel.className='panel';
    panel.textContent='Doanh thu đơn hoàn tất: '+money(paid.reduce((n,o)=>n+Number(o.amount||0),0));
    c.append(panel);return;
   }
   const h=document.createElement('h3');h.textContent='Khách hàng';
   c.replaceChildren(h);
   if(!users.length){c.append(document.createTextNode('Chưa có khách hàng.'));return;}
   for(const u of users){
    const p=document.createElement('div');p.className='panel';
    const title=document.createElement('b');title.textContent=u.username||u.display_name||u.email;
    p.append(title);
    for(const line of ['Tên: '+(u.display_name||'—'),'Email: '+(u.email||'—'),'Vai trò: '+(u.role||'customer'),'Số dư: '+(u.balance==null?'Chưa có ví':money(u.balance)),'Số đơn: '+orders.filter(o=>o.user_id===u.id).length]){
     const t=document.createElement('p');t.textContent=line;p.append(t);
    }c.append(p);
   }
  }catch(e){console.error(e);}
 };
})();

/* Admin settings: change the current signed-in account password. */
(function(){
 const previous=adminPage;
 adminPage=async function(pg,b){
  if(pg!=='settings')return previous(pg,b);
  const c=document.getElementById('admincontent');if(!c)return;
  document.querySelectorAll('#adminroot .side button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');
  c.innerHTML='<h3>Đổi mật khẩu quản trị</h3><div class="panel"><p>Mật khẩu mới (ít nhất 8 ký tự)</p><input class="field" id="qpNewPw" type="password" autocomplete="new-password"><p>Nhập lại mật khẩu</p><input class="field" id="qpNewPw2" type="password" autocomplete="new-password"><button class="btn primary" id="qpSavePw">Đổi mật khẩu</button><p id="qpPwMsg"></p></div>';
  const btn=c.querySelector('#qpSavePw'),msg=c.querySelector('#qpPwMsg');
  btn.onclick=async()=>{
   const p=c.querySelector('#qpNewPw').value,q=c.querySelector('#qpNewPw2').value;
   if(p.length<8||p!==q){msg.textContent='Mật khẩu cần ít nhất 8 ký tự và phải trùng nhau.';return;}
   btn.disabled=true;
   try{
    const session=await qphanSession();if(!session||!(await qphanIsAdmin(session)))throw Error('Vui lòng đăng nhập quản trị.');
    const client=qphanGetAuth();
    const {error}=await client.auth.updateUser({password:p});if(error)throw error;
    c.querySelector('#qpNewPw').value='';c.querySelector('#qpNewPw2').value='';msg.textContent='Đã đổi mật khẩu.';
   }catch(e){msg.textContent=e.message||'Không đổi được mật khẩu.';}finally{btn.disabled=false;}
  };
 };
 const style=document.createElement('style');
 style.textContent='@media(max-width:700px){#adminroot .adminlayout{display:flex!important;flex-direction:column!important;gap:12px!important}#adminroot .side{display:flex!important;flex-direction:row!important;flex-wrap:wrap!important;gap:6px!important;position:static!important;width:100%!important}#adminroot .side button{width:auto!important;flex:1 1 42%!important;white-space:normal!important;text-align:center!important}#adminroot #admincontent{min-width:0!important;width:100%!important}#adminroot .adminwrap{padding:12px!important}#adminroot .tablewrap{overflow-x:auto!important}}';
 document.head.append(style);
})();

/* Live coupon management */
(function(){
 const previous=adminPage;
 adminPage=async function(pg,b){
  if(pg!=='coupons')return previous(pg,b);
  const c=document.getElementById('admincontent');if(!c)return;
  document.querySelectorAll('#adminroot .side button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');
  const session=await qphanSession();if(!session){c.textContent='Vui lòng đăng nhập.';return;}
  async function req(path,method='GET',body){
   const r=await fetch(QPHAN_BACKEND_URL+'/admin/coupons'+path,{method,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Có lỗi.');return d;
  }
  async function show(){
   c.textContent='Đang tải...';
   try{
    const {coupons}=await req('');if(!c.isConnected||!b?.classList.contains('active'))return;
    c.innerHTML='<h3>Mã giảm giá</h3><div class="panel"><p>Mã giảm giá</p><input class="field" id="qcCode" placeholder="VD: SALE10"><p>Phần trăm giảm</p><input class="field" id="qcPct" type="number" min="1" max="100"><p>Hạn dùng (không bắt buộc)</p><input class="field" id="qcExp" type="datetime-local"><button class="btn primary" id="qcAdd">Tạo mã</button><p id="qcMsg"></p></div><div id="qcList"></div>';
    const el=id=>c.querySelector('#'+id);
    el('qcAdd').onclick=async()=>{try{el('qcAdd').disabled=true;const date=el('qcExp').value;await req('','POST',{code:el('qcCode').value,percent:Number(el('qcPct').value),expires_at:date?new Date(date).toISOString():null});await show();}catch(e){el('qcMsg').textContent=e.message;el('qcAdd').disabled=false;}};
    const list=el('qcList');
    if(!coupons.length)list.textContent='Chưa có mã giảm giá.';
    for(const x of coupons){
     const p=document.createElement('div');p.className='panel';
     const t=document.createElement('p');t.textContent=x.code+' • '+x.percent+'% • '+(x.active?'Đang bật':'Đã tắt')+(x.expires_at?' • Hạn: '+new Date(x.expires_at).toLocaleString('vi-VN'):'');p.append(t);
     function btn(label,fn){const z=document.createElement('button');z.className='btn';z.textContent=label;z.onclick=async()=>{try{await fn();await show();}catch(e){alert(e.message);}};p.append(z);}
     btn(x.active?'Tắt':'Bật',()=>req('/'+x.id,'PATCH',{active:!x.active}));
     btn('Xóa',async()=>{if(confirm('Xóa mã này?'))await req('/'+x.id,'DELETE');});list.append(p);
    }
   }catch(e){c.textContent='Lỗi: '+e.message;}
  }await show();
 };
})();

/* Live storefront: purchase from server inventory, never from demo data. */
(function(){
 let products=[];
 window.productsView=async function(){
  const host=document.getElementById('products');if(!host)return;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products',{cache:'no-store'});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Không tải được sản phẩm.');
   products=d.products||[];
   if(!host.isConnected)return;
   const search=(document.getElementById('search')?.value||'').toLowerCase().trim();
   const category=document.getElementById('categoryFilter')?.value||'';
   const min=Number(document.getElementById('minPrice')?.value||0);
   const max=Number(document.getElementById('maxPrice')?.value||0);
   let items=products.filter(p=>String(p.name||'').toLowerCase().includes(search)&&(!category||(p.category||'Play Together')===category)&&(!min||Number(p.price)>=min)&&(!max||Number(p.price)<=max));
   const sort=document.getElementById('sort')?.value;
   if(sort==='l')items.sort((a,b)=>Number(a.price)-Number(b.price));
   if(sort==='h')items.sort((a,b)=>Number(b.price)-Number(a.price));
   host.innerHTML=items.length?items.map(p=>{
    const id=String(p.id),stock=Number(p.available_accounts||0);
    const photo=p.image_url||p.photo||'';
    const tag=p.tag||'';
    return `<article class="card product">
     <div class="prodimg">${photo?`<img src="${esc(photo)}" alt="${esc(p.name)}" style="width:100%;height:165px;object-fit:cover">`:'<div class="qphan-product-placeholder"><span>✦</span><small>PLAY TOGETHER</small></div>'}</div>
     <div class="prodbody">
      <div class="prod-badges"><span class="prod-badge">${esc(p.category||'Play Together')}</span>${tag?`<span class="prod-badge ${tag==='HOT'?'hot':(['NEW','MỚI'].includes(String(tag).toUpperCase())?'new':'')}">${esc(tag)}</span>`:''}<span class="prod-badge">${stock>0?'CÒN HÀNG':'HẾT HÀNG'}</span></div>
      <h3>${esc(p.name)}</h3><p>${esc(p.description||p.desc||'Tài khoản Play Together chất lượng.')}</p><div class="price">${cash(p.price)}</div>
      <p class="small">Còn ${stock} tài khoản</p>
      <div class="productfoot"><button class="btn ghost" onclick="qphanShowProduct('${esc(id)}')">Xem acc</button><button class="btn primary" ${stock<=0?'disabled':''} onclick="qphanBuy('${esc(id)}')">${stock>0?'Mua ngay':'Hết hàng'}</button></div>
     </div></article>`;
   }).join(''):'<div class="panel">Chưa có tài khoản đang mở bán.</div>';
   if(typeof cartCount==='function')cartCount();
  }catch(e){host.textContent=e.message||'Không tải được sản phẩm.';}
 };
 window.qphanShowProduct=function(id){
  const p=products.find(x=>String(x.id)===String(id));if(!p)return;
  const stock=Number(p.available_accounts||0);
  const safeName=esc(p.name||'');
  const safeDesc=esc(p.description||'Tài khoản Play Together chất lượng.');
  modal('Chi tiết tài khoản','<div class="panel"><h3>'+safeName+'</h3><p>'+safeDesc+'</p><p>Giá: <b>'+cash(p.price)+'</b></p><p>Tình trạng: <b>'+(stock>0?'Còn '+stock+' tài khoản':'Hết hàng')+'</b></p><p>Thông tin đăng nhập chỉ được cung cấp cho người mua sau khi đơn hàng được xác nhận.</p></div>');
 };
 window.qphanBuy=function(id){
  const p=products.find(x=>String(x.id)===String(id));if(!p)return;
  qphanSession().then(session=>{
   if(!session)return loginBox();
   modal('Mã giảm giá','<div class="formrow"><label>Nhập mã giảm giá (có thể bỏ trống)</label><input class="field" id="qphanCouponCode" autocomplete="off" placeholder="Nhập mã giảm giá"></div><p class="small">Mã giảm giá sẽ được kiểm tra trước khi xác nhận mua.</p><button class="btn primary" style="width:100%" id="qphanQuoteNext">Tiếp tục</button><button class="btn ghost" style="width:100%;margin-top:8px" onclick="closeModal()">Hủy</button>');
   document.getElementById('qphanQuoteNext').onclick=()=>window.qphanQuotePurchase(id);
  }).catch(e=>toast(e.message||'Không thể kiểm tra đăng nhập.'));
 };
 window.qphanQuotePurchase=async function(id){
  const p=products.find(x=>String(x.id)===String(id));if(!p)return;
  const session=await qphanSession();if(!session)return loginBox();
  const coupon=(document.getElementById('qphanCouponCode')?.value||'').trim().toUpperCase();
  const headers={Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'};
  let total=Number(p.price);
  try{
   if(coupon){
    const r=await fetch(QPHAN_BACKEND_URL+'/coupon-quote',{method:'POST',headers,body:JSON.stringify({code:coupon})});
    const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||'Mã giảm giá không hợp lệ.');
    total-=Math.floor(total*Number(d.percent)/100);
   }
   const money=n=>Number(n).toLocaleString('vi-VN')+' đ';
   modal('Xác nhận mua','<div class="panel"><h3>'+esc(p.name)+'</h3><p>Giá gốc: <b>'+money(p.price)+'</b></p><p>Mã giảm giá: <b>'+(coupon?esc(coupon):'Không sử dụng')+'</b></p><p>Tổng thanh toán: <b class="price">'+money(total)+'</b></p></div><button class="btn primary" style="width:100%" id="qphanConfirmBuy">Xác nhận mua</button><button class="btn ghost" style="width:100%;margin-top:8px" id="qphanBackBuy">Quay lại</button>');
   document.getElementById('qphanConfirmBuy').onclick=()=>window.qphanCompleteBuy(id,coupon);
   document.getElementById('qphanBackBuy').onclick=()=>window.qphanBuy(id);
  }catch(e){toast(e.message||'Không kiểm tra được mã giảm giá.');}
 };
 window.qphanCompleteBuy=async function(id,coupon){
  const session=await qphanSession();if(!session)return loginBox();
  const headers={Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'};
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/purchase',{method:'POST',headers,body:JSON.stringify({product_id:id,coupon})});
   const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||'Mua không thành công.');
   const o=d.order||{},money=n=>Number(n).toLocaleString('vi-VN')+' đ';
   let delivered=o;
   try{
    const history=await fetch(QPHAN_BACKEND_URL+'/orders',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
    const h=await history.json();
    if(history.ok&&h.success){const match=(h.orders||[]).find(x=>(o.id||o.order_id)?String(x.id)===String(o.id||o.order_id):String(x.product_id)===String(id));if(match)delivered=match;}
   }catch(e){}
   const username=String(delivered.game_username||o.game_username||''),password=String(delivered.game_password||o.game_password||'');
   const purchased=delivered.created_at?new Date(delivered.created_at).toLocaleString('vi-VN'):new Date().toLocaleString('vi-VN');
   const amount=delivered.amount??delivered.price??o.amount??o.price;
   const overlay=document.createElement('div');
   overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px';
   const panel=document.createElement('div');
   panel.style.cssText='background:#172434;color:#fff;border:1px solid #50647b;border-radius:16px;padding:20px;width:min(420px,100%);max-height:85vh;overflow:auto';
   panel.innerHTML='<h2>Mua thành công</h2><p>Đã mua: <b>'+esc(String(delivered.product_name||o.product_name||'Tài khoản'))+'</b></p><p>Thời gian: '+esc(purchased)+'</p>'+(amount!=null?'<p>Giá: '+money(amount)+'</p>':'')+(username&&password?'<p>Tên tài khoản: <b>'+esc(username)+'</b></p><p>Mật khẩu: <b>'+esc(password)+'</b></p><button id="qphanCopyPurchased" class="btn">Sao chép tên và mật khẩu</button>':'<p>Chưa lấy được thông tin bàn giao. Kiểm tra mục Đã mua.</p>')+'<p><button id="qphanClosePurchased" class="btn">Đóng</button></p>';
   overlay.appendChild(panel);document.body.appendChild(overlay);
   panel.querySelector('#qphanClosePurchased').onclick=()=>overlay.remove();
   if(o.balance!=null){const u=typeof me==='function'?me():null;if(u){u.balance=Number(o.balance);if(typeof save==='function')save();}if(typeof nav==='function')nav();}
   Promise.resolve().then(()=>window.productsView()).catch(e=>console.warn('Store refresh:',e));
   const copy=panel.querySelector('#qphanCopyPurchased');
   if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText('Tên tài khoản: '+username+'\\nMật khẩu: '+password);toast('Đã sao chép.');}catch(e){toast('Không thể sao chép tự động.');}};

  }catch(e){toast(e.message||'Không mua được.');}
 };
})();

// Render live inventory after the storefront overrides are installed.
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>window.productsView()); else window.productsView();



/* Remove only the four disconnected legacy demo entries explicitly approved for cleanup. */
(function(){
 try{
  if(typeof db==='undefined'||!db||!Array.isArray(db.products))return;
  const demoUsers=new Set(['demo_user_01','demo_user_02','demo_user_03']);
  const isApprovedDemo=p=>demoUsers.has(String(p.user||''))||
   (Number(p.id)===2026120901&&p.name==='ACC CHU TƯỚC ĐIỆN CỰC VIP'&&!p.user&&!p.pass);
  const before=db.products.length;
  db.products=db.products.filter(p=>!isApprovedDemo(p));
  if(db.products.length!==before&&typeof save==='function')save();
 }catch(e){console.warn('ShopQPhan legacy demo cleanup skipped:',e);}
})();

/* Remove the retired blind-bag / prize-wheel feature and restore the account storefront. */
(()=>{
 const retiredIds=[
  'qphan-mystery-style','qphan-mystery-bag','qphan-mystery-showcase-card',
  'qphan-mystery-showcase-integration','qphan-spin-upgrade','qphan-spin-upgrade-js',
  'qphan-prize-account-inventory','qphan-spin-fix-391','qphan-mystery-product-visibility-style',
  'qphan-mystery-product-visibility','qphan-wheel-401-style','qphan-wheel-401-logic'
 ];
 const purge=()=>{
  retiredIds.forEach(id=>document.getElementById(id)?.remove());
  ['qphanMysteryPage','qphanMysteryAdmin','qphanMysteryPrices','qphanMysteryProductVisibility','mbWinModal'].forEach(id=>document.getElementById(id)?.remove());
  document.querySelectorAll('.qphan-mystery-card,[onclick*="openMysteryBagPage"],[onclick*="mysteryBagAdmin"],[onclick*="spinMysteryBag"]').forEach(n=>n.remove());
  document.querySelectorAll('.navlinks a,.side button,.side a,header a,header button,nav a,nav button').forEach(n=>{
   const t=(n.textContent||'').trim().toLocaleLowerCase('vi');
   if(t.includes('túi mù')||t.includes('vòng quay')||t.includes('quản lý túi'))n.remove();
  });
 };
 window.openMysteryBagPage=()=>purge();
 window.mysteryBagAdmin=()=>purge();
 window.spinMysteryBag=()=>purge();
 if(typeof db==='object'&&db){
  delete db.mysteryBags;
  delete db.mysteryPrices;
  if(typeof save==='function')save();
 }
 /* Keep the server-backed productsView defined above. Admin and storefront must use the same API data source. */
 const install=()=>{purge();window.productsView();};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
 new MutationObserver(()=>{purge();}).observe(document.documentElement,{childList:true,subtree:true});
})();


/* Customer account: load order history and delivered credentials from the authenticated API. */
(function(){
 const previous=window.accountBox;
 if(typeof previous!=='function')return;
 window.accountBox=async function(){
  previous();
  const host=document.getElementById('accountcontent');
  if(host)host.textContent='Đang tải lịch sử mua hàng...';
  try{
   const session=await qphanSession();
   if(!session)throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
   const headers={Authorization:'Bearer '+session.access_token};
   const [ordersResponse,meResponse]=await Promise.all([
    fetch(QPHAN_BACKEND_URL+'/orders',{headers}),
    fetch(QPHAN_BACKEND_URL+'/me',{headers})
   ]);
   const ordersData=await ordersResponse.json().catch(()=>({}));
   const meData=await meResponse.json().catch(()=>({}));
   if(!ordersResponse.ok||!ordersData.success)throw new Error(ordersData.message||'Không tải được lịch sử đơn hàng.');
   if(meResponse.ok&&meData.success&&meData.wallet){
    const user=typeof me==='function'?me():null;
    if(user){user.balance=Number(meData.wallet.balance||0);if(typeof save==='function')save();}
    const balance=document.querySelector('#modal .balance b');
    if(balance)balance.textContent=Number(meData.wallet.balance||0).toLocaleString('vi-VN')+'đ';
   }
   const target=document.getElementById('accountcontent');
   if(!target)return;
   target.replaceChildren();
   const orders=ordersData.orders||[];
   if(!orders.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Bạn chưa có đơn hàng nào.';target.append(empty);return;}
   for(const order of orders){
    const panel=document.createElement('div');panel.className='panel';panel.style.margin='8px 0';
    const title=document.createElement('b');title.textContent=order.product_name||'Sản phẩm';
    const meta=document.createElement('p');meta.className='small';
    const date=order.created_at?new Date(order.created_at).toLocaleString('vi-VN'):'';
    meta.textContent=(date?date+' · ':'')+Number(order.amount||0).toLocaleString('vi-VN')+'đ · '+String(order.status||'');
    panel.append(title,meta);
    if(order.game_username&&order.game_password){
     const details=document.createElement('div');details.className='notice success';
     const username=document.createElement('p');username.textContent='Tên đăng nhập: '+order.game_username;
     const password=document.createElement('p');password.textContent='Mật khẩu: '+order.game_password;
     const copy=document.createElement('button');copy.className='btn soft';copy.textContent='Sao chép thông tin';
     copy.onclick=async()=>{
      const value='Tên đăng nhập: '+order.game_username+'\\nMật khẩu: '+order.game_password;
      try{await navigator.clipboard.writeText(value);toast('Đã sao chép thông tin tài khoản.');}
      catch(e){toast('Không thể sao chép tự động trên thiết bị này.');}
     };
     details.append(username,password,copy);panel.append(details);
    }else{
     const note=document.createElement('p');note.className='small muted';note.textContent='Thông tin tài khoản chưa khả dụng cho đơn này.';panel.append(note);
    }
    target.append(panel);
   }
  }catch(error){
   const target=document.getElementById('accountcontent');
   if(target){target.textContent='Không tải được lịch sử mua hàng: '+(error.message||'Vui lòng thử lại.');}
  }
 };
})();
