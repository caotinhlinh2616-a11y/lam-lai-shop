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
