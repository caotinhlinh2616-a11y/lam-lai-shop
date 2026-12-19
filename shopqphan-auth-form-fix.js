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
      '<div class="notice">Tạo tài khoản ShopQPhan bằng tên hiển thị, tên đăng nhập và email. Không cần xác nhận email.</div>'+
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
  const originalLoginBox=window.loginBox;
  window.loginBox=function(){
    modal('Đăng nhập',
      '<button class="btn soft google-login" style="width:100%;display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:14px;background:#fff;color:#202124;border:1px solid #dadce0" onclick="loginWithGoogle()"><b style="font-size:18px;color:#4285F4">G</b> Tiếp tục với Google</button>'+
      '<div class="small" style="text-align:center;margin-bottom:14px">Hoặc đăng nhập bằng tài khoản</div>'+
      '<div class="formrow"><label>Tên đăng nhập hoặc Email</label><input class="field" id="lu" autocomplete="username"></div>'+
      passwordField('lp','Mật khẩu','current-password')+
      '<button class="btn primary" style="width:100%" onclick="login()">Đăng nhập</button>'+
      '<p class="small">Chưa có tài khoản? <a onclick="registerBox()">Đăng ký</a></p>');
  };
})();