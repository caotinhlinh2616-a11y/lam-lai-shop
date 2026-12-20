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
if(!['home','products'].includes(pg)){c.innerHTML='<h3>Quản trị</h3><p>Chức năng này chưa kết nối dữ liệu máy chủ.</p>';return;}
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
        const label=document.createElement('p');label.textContent=a.game_username+' • '+(a.status==='available'?'Còn hàng':a.status);line.append(label);
        if(a.status==='available'){
         line.append(button('Sửa',()=>{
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
  const el=document.getElementById('products');if(!el)return;
  try{
   const r=await fetch(QPHAN_BACKEND_URL+'/products');const d=await r.json();if(!r.ok||!d.success)throw Error('Không tải được sản phẩm.');
   products=d.products||[];
   if(!el.isConnected)return;
   el.replaceChildren();
   if(!products.length){el.textContent='Chưa có sản phẩm đang bán.';return;}
   for(const p of products){
    const card=document.createElement('article');card.className='card product';
    const body=document.createElement('div');body.className='prodbody';
    const h=document.createElement('h3');h.textContent=p.name;
    const desc=document.createElement('p');desc.textContent=p.description||'';
    const price=document.createElement('p');price.className='price';price.textContent=Number(p.price).toLocaleString('vi-VN')+' đ';
    const btn=document.createElement('button');btn.className='btn primary';btn.textContent='Mua ngay';btn.onclick=()=>window.qphanBuy(p.id);
    if(p.image_url&&/^data:image\/(jpeg|png|webp);base64,/.test(p.image_url)){const img=document.createElement('img');img.src=p.image_url;img.alt=p.name;img.style.cssText='width:100%;height:180px;object-fit:cover;border-radius:12px';card.append(img);}body.append(h,desc,price,btn);card.append(body);el.append(card);
   }
  }catch(e){el.textContent=e.message;}
 };
 window.qphanBuy=async function(id){
  const p=products.find(x=>x.id===id);if(!p)return;
  const session=await qphanSession();if(!session)return loginBox();
  const code=prompt('Nhập mã giảm giá (bỏ trống nếu không có):','');if(code===null)return;
  const headers={Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'};
  const money=n=>Number(n).toLocaleString('vi-VN')+' đ';
  try{
   let total=Number(p.price);const coupon=code.trim().toUpperCase();
   if(coupon){
    const r=await fetch(QPHAN_BACKEND_URL+'/coupon-quote',{method:'POST',headers,body:JSON.stringify({code:coupon})});
    const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Mã không hợp lệ.');
    total-=Math.floor(total*Number(d.percent)/100);
   }
   if(!confirm('Mua '+p.name+' với giá '+money(total)+'?'))return;
   const r=await fetch(QPHAN_BACKEND_URL+'/purchase',{method:'POST',headers,body:JSON.stringify({product_id:id,coupon})});
   const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'Mua không thành công.');
   const o=d.order||{};
   modal('Mua thành công','<p>Tài khoản game: <b>'+esc(String(o.game_username||''))+'</b></p><p>Mật khẩu: <b>'+esc(String(o.game_password||''))+'</b></p><p>Số dư: '+money(o.balance)+'</p>');
   window.productsView();
  }catch(e){toast(e.message||'Không mua được.');}
 };
})();

// Render live inventory after the storefront overrides are installed.
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>window.productsView()); else window.productsView();


// Remove the retired mystery-bag / prize-wheel feature from the storefront and admin.
(()=>{
 const removeRetiredWheel=()=>{
  document.getElementById('qphanMysteryPage')?.remove();
  document.getElementById('qphanMysteryAdmin')?.remove();
  document.querySelectorAll('.qphan-mystery-card,[onclick*="openMysteryBagPage"],[onclick*="mysteryBagAdmin"]').forEach(el=>el.remove());
  document.querySelectorAll('.navlinks a,.adminlayout .side button,.adminlayout .side a').forEach(el=>{
   const label=(el.textContent||'').trim().toLocaleLowerCase('vi');
   if(label.includes('túi mù')||label.includes('vòng quay'))el.remove();
  });
 };
 const css=document.createElement('style');
 css.textContent='#qphanMysteryPage,#qphanMysteryAdmin,.qphan-mystery-card{display:none!important}';
 document.head.appendChild(css);
 removeRetiredWheel();
 const observer=new MutationObserver(removeRetiredWheel);
 observer.observe(document.documentElement,{childList:true,subtree:true});
})();

/* Definitively retire the legacy paid mystery-bag / lucky-wheel feature. */
(()=>{
 const removeWheelUI=()=>{
  document.getElementById('qphanMysteryPage')?.remove();
  document.getElementById('qphanMysteryAdmin')?.remove();
  document.getElementById('qphanMysteryPrices')?.remove();
  document.getElementById('qphanMysteryProductVisibility')?.remove();
  document.querySelectorAll('.qphan-mystery-card,[onclick*="openMysteryBagPage"],[onclick*="mysteryBagAdmin"],[onclick*="spinMysteryBag"]').forEach(el=>el.remove());
  document.querySelectorAll('.navlinks a,.side button,.side a,nav button,nav a').forEach(el=>{
   const s=(el.textContent||'').trim().toLocaleLowerCase('vi');
   if(s.includes('túi mù')||s.includes('vòng quay')||s.includes('quản lý túi'))el.remove();
  });
  document.querySelectorAll('#products article,#products .product-card,#products .product').forEach(el=>{
   const s=(el.textContent||'').toLocaleLowerCase('vi');
   if(s.includes('vòng quay may mắn')||s.includes('túi mù'))el.remove();
  });
 };
 window.openMysteryBagPage=()=>{document.getElementById('qphanMysteryPage')?.remove();};
 window.mysteryBagAdmin=()=>{const c=document.getElementById('admincontent');if(c)c.innerHTML='<p class="muted">Tính năng này đã được gỡ bỏ.</p>';};
 window.spinMysteryBag=()=>{};
 const style=document.createElement('style');
 style.textContent='#qphanMysteryPage,#qphanMysteryAdmin,#qphanMysteryPrices,#qphanMysteryProductVisibility,.qphan-mystery-card{display:none!important}';
 document.head.appendChild(style);
 removeWheelUI();
 new MutationObserver(removeWheelUI).observe(document.documentElement,{childList:true,subtree:true});
})();

/* qphan-wheel-removal-final: hide and disable every entry point to the retired feature. */
(()=>{
 const purge=()=>{
  ['qphanMysteryPage','qphanMysteryAdmin','qphanMysteryPrices','qphanMysteryProductVisibility','mbWinModal'].forEach(id=>document.getElementById(id)?.remove());
  document.querySelectorAll('.qphan-mystery-card,[onclick*="MysteryBag"],[onclick*="mysteryBag"],[onclick*="spinMysteryBag"]').forEach(n=>n.remove());
  document.querySelectorAll('header a,header button,nav a,nav button,.side a,.side button,.navlinks a').forEach(n=>{
   const t=(n.textContent||'').trim().toLocaleLowerCase('vi');
   if(t==='túi mù'||t.includes('vòng quay')||t.includes('quản lý túi mù'))n.remove();
  });
  document.querySelectorAll('#products article,#products .product,#products .product-card').forEach(n=>{
   const t=(n.textContent||'').toLocaleLowerCase('vi');
   if(t.includes('vòng quay may mắn')||t.includes('túi mù'))n.remove();
  });
 };
 window.openMysteryBagPage=()=>purge();
 window.mysteryBagAdmin=()=>purge();
 window.spinMysteryBag=()=>purge();
 purge();
 new MutationObserver(purge).observe(document.documentElement,{childList:true,subtree:true});
})();
