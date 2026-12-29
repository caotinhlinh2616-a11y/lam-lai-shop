import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
for (const key of required) if (!process.env[key]) throw new Error('Missing environment variable: ' + key);

const app = express();
const port = Number(process.env.PORT || 10000);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

app.disable('x-powered-by');
// Render terminates TLS at one trusted proxy; use the client IP for rate limits.
app.set('trust proxy', 1);
app.use(helmet());
const configuredOrigins = (process.env.CORS_ORIGINS || '').split(',').map(x => x.trim()).filter(x => x && x !== '*');
const allowedOrigins = new Set(['https://caotinhlinh2616-a11y.github.io', ...configuredOrigins]);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS'));
  },
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều lần thử đăng nhập. Vui lòng đợi 15 phút rồi thử lại.' }
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn đã đăng ký quá nhiều lần. Vui lòng thử lại sau.' }
});

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const json = express.json({ limit: '3mb' });
app.get('/health', (_req, res) => res.json({ success: true, service: 'shopqphan-api' }));

async function currentUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
const requireUser = asyncRoute(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập lại.' });
  next();
});
const requireAdmin = asyncRoute(async (req, res, next) => {
  const email = (req.user.email || '').toLowerCase();
  if (process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.toLowerCase()) {
    await supabase.from('profiles').update({ role: 'admin' }).eq('id', req.user.id);
  }
  const { data, error } = await supabase.from('profiles').select('role').eq('id', req.user.id).maybeSingle();
  if (error) throw error;
  if (data?.role !== 'admin') return res.status(403).json({ success: false, isAdmin: false, message: 'Tài khoản không có quyền quản trị.' });
  next();
});

app.post('/auth-register', registerLimiter, json, asyncRoute(async (req, res) => {
  const { name, username, email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUsername = String(username || '').trim();
  const cleanName = String(name || '').trim();
  if (!cleanEmail || !cleanUsername || !cleanName || String(password || '').length < 8) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập đủ thông tin; mật khẩu tối thiểu 8 ký tự.' });
  }
  if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(cleanUsername)) {
    return res.status(400).json({ success: false, message: 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang (3–40 ký tự).' });
  }
  const { data: existing } = await supabase.from('profiles').select('id').ilike('username', cleanUsername).maybeSingle();
  if (existing) return res.status(409).json({ success: false, message: 'Tên đăng nhập đã được sử dụng.' });
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email: cleanEmail, password, email_confirm: true,
    user_metadata: { username: cleanUsername, display_name: cleanName }
  });
  if (createError) return res.status(400).json({ success: false, message: createError.message });
  const { data: signed, error: signError } = await authClient.auth.signInWithPassword({ email: cleanEmail, password });
  if (signError) return res.status(201).json({ success: true, message: 'Tài khoản đã tạo. Vui lòng đăng nhập.', user: { id: created.user.id } });
  res.status(201).json({ success: true, user: signed.user, session: signed.session });
}));

app.post('/auth-login', loginLimiter, json, asyncRoute(async (req, res) => {
  const login = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!login || !password) return res.status(400).json({ success: false, message: 'Thiếu tên đăng nhập hoặc mật khẩu.' });
  let email = login.toLowerCase();
  if (!email.includes('@')) {
    const { data: profile, error } = await supabase.from('profiles').select('email').ilike('username', login).maybeSingle();
    if (error || !profile?.email) return res.status(401).json({ success: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' });
    email = profile.email;
  }
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) return res.status(401).json({ success: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' });
  res.json({ success: true, user: data.user, session: data.session });
}));

app.get('/admin-check', requireUser, requireAdmin, (_req, res) => res.json({ success: true, isAdmin: true }));

app.get('/site-settings/banner', asyncRoute(async (_req, res) => {
 const { data, error } = await supabase.from('site_settings').select('value').eq('key','home_banner').maybeSingle();
 if (error) throw error; res.set('Cache-Control','no-store'); res.json({ success:true, image:data?.value||'' });
}));
app.get('/admin/site-settings/banner', requireUser, requireAdmin, asyncRoute(async (_req,res)=>{
 const { data,error }=await supabase.from('site_settings').select('value').eq('key','home_banner').maybeSingle();
 if(error)throw error; res.json({success:true,image:data?.value||''});
}));
app.put('/admin/site-settings/banner', requireUser, requireAdmin, json, asyncRoute(async(req,res)=>{
 const image=String(req.body?.image||'');
 if(image&&(image.length>2200000||!image.startsWith('data:image/jpeg;base64,')))return res.status(400).json({success:false,message:'Ảnh không hợp lệ hoặc quá lớn. Hãy chọn ảnh khác.'});
 const {error}=await supabase.from('site_settings').upsert({key:'home_banner',value:image,updated_at:new Date().toISOString()},{onConflict:'key'});
 if(error)throw error; res.json({success:true});
}));

app.get('/boosting-services', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('boosting_services').select('id,title,description,price,image_url,copy_text,created_at').eq('active', true).order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ success: true, services: data || [] });
}));

app.get('/products', asyncRoute(async (_req, res) => {
  const [{ data: products, error }, { data: inventory, error: inventoryError }] = await Promise.all([
    supabase.from('products').select('id,name,description,price,active,created_at,image_url').eq('active', true).order('created_at', { ascending: false }),
    supabase.from('product_secrets').select('product_id,status,is_hidden')
  ]);
  if (error) throw error;
  if (inventoryError) throw inventoryError;
  const counts = new Map();
  for (const item of inventory || []) {
    const count = counts.get(item.product_id) || { available: 0, sold: 0 };
    if (item.status === 'available' && item.is_hidden === false) count.available++;
    if (item.status === 'sold') count.sold++;
    counts.set(item.product_id, count);
  }
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, products: (products || []).map(product => {
    const count = counts.get(product.id) || { available: 0, sold: 0 };
    return { ...product, available_accounts: count.available, sold_accounts: count.sold };
  }) });
}));
app.get('/products/:id/accounts', asyncRoute(async (req, res) => {
  const { data: product, error: productError } = await supabase.from('products')
    .select('id,active').eq('id', req.params.id).eq('active', true).maybeSingle();
  if (productError) throw productError;
  if (!product) return res.status(404).json({ success: false, message: 'Sản phẩm không tồn tại hoặc đã ẩn.' });
  const { data: accounts, error } = await supabase.from('product_secrets')
    .select('id,description,image_url,sale_price')
    .eq('product_id', req.params.id).eq('status', 'available').eq('is_hidden', false)
    .order('created_at', { ascending: true }).order('id', { ascending: true });
  if (error) throw error;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, accounts: (accounts || []).map((a, i) => ({
    id: a.id, number: i + 1, description: a.description || '', image_url: a.image_url || null,
    sale_price: a.sale_price
  })) });
}));

app.post('/deposit', requireUser, json, asyncRoute(async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isSafeInteger(amount) || amount < 2000 || amount > 50000000) {
    return res.status(400).json({ success: false, message: 'Số tiền nạp phải từ 2.000đ đến 50.000.000đ.' });
  }
  // Keep one permanent transfer code for each customer + exact deposit amount.
  // The database unique constraint makes concurrent requests safe.
  let transferCode;
  const { data: savedCode, error: savedCodeError } = await supabase
    .from('user_deposit_codes').select('transfer_code')
    .eq('user_id', req.user.id).eq('amount', amount).maybeSingle();
  if (savedCodeError) throw savedCodeError;
  if (savedCode?.transfer_code) {
    transferCode = savedCode.transfer_code;
  } else {
    const generatedCode = 'QP' + crypto.randomBytes(8).toString('hex').toUpperCase();
    const { error: insertCodeError } = await supabase.from('user_deposit_codes').insert({
      user_id: req.user.id, amount, transfer_code: generatedCode
    });
    if (insertCodeError && insertCodeError.code !== '23505') throw insertCodeError;
    const { data: confirmedCode, error: confirmedCodeError } = await supabase
      .from('user_deposit_codes').select('transfer_code')
      .eq('user_id', req.user.id).eq('amount', amount).single();
    if (confirmedCodeError) throw confirmedCodeError;
    transferCode = confirmedCode.transfer_code;
  }
  if (!transferCode) throw new Error('Không lấy được mã nạp riêng cho tài khoản và số tiền.');

  // Reuse an existing pending order for the same user, amount, and permanent transfer code.
  // This makes repeated submit requests idempotent instead of creating duplicate 2,000đ orders.
  const { data: existingOrder, error: existingOrderError } = await supabase.from('deposit_orders')
    .select('id,amount,transfer_code,status')
    .eq('user_id', req.user.id)
    .eq('amount', amount)
    .eq('transfer_code', transferCode)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingOrderError) throw existingOrderError;

  let data = existingOrder;
  if (!data) {
    const { data: createdOrder, error } = await supabase.from('deposit_orders').insert({
      user_id: req.user.id, amount, transfer_code: transferCode
    }).select('id,amount,transfer_code,status').single();
    if (error && error.code !== '23505') throw error;
    if (createdOrder) {
      data = createdOrder;
    } else {
      // Another concurrent request created the one allowed pending order.
      const { data: racedOrder, error: racedOrderError } = await supabase.from('deposit_orders')
        .select('id,amount,transfer_code,status')
        .eq('user_id', req.user.id).eq('amount', amount)
        .eq('transfer_code', transferCode).eq('status', 'pending')
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (racedOrderError) throw racedOrderError;
      if (!racedOrder) throw new Error('Không thể xác nhận đơn nạp đang chờ sau yêu cầu đồng thời.');
      data = racedOrder;
    }
  }
  const account = process.env.SEPAY_ACCOUNT_NUMBER || '';
  const bank = process.env.SEPAY_BANK_CODE || '';
  const accountName = process.env.SEPAY_ACCOUNT_NAME || '';
  // VietinBank requires SePay QR transfer descriptions to start with SEVQR.
  // Keep the permanent QP code in the description so the webhook can still match the deposit order.
  const transferContent = 'SEVQR ' + transferCode;
  const qrUrl = account && bank
    ? 'https://img.vietqr.io/image/' + encodeURIComponent(bank) + '-' + encodeURIComponent(account) + '-compact2.png?amount=' + amount + '&addInfo=' + encodeURIComponent(transferContent) + '&accountName=' + encodeURIComponent(accountName)
    : null;
  res.status(201).json({ success: true, order: data, qr_url: qrUrl });
}));

app.post('/webhooks/sepay', express.raw({ type: 'application/json', limit: '256kb' }), asyncRoute(async (req, res) => {
  const secret = process.env.SEPAY_WEBHOOK_SECRET;
  if (!secret || !process.env.SEPAY_ACCOUNT_NUMBER) return res.status(503).json({ success: false, message: 'Webhook hoặc tài khoản nhận chưa được cấu hình.' });
  const signature = String(req.headers['x-sepay-signature'] || '');
  const timestamp = String(req.headers['x-sepay-timestamp'] || '').trim();
  const seconds = Number(timestamp);
  const contentType = String(req.headers['content-type'] || '');
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const timestampDeltaSeconds = Number.isFinite(seconds) ? Math.round(Date.now() / 1000 - seconds) : null;
  if (!/^\d+$/.test(timestamp) || !Number.isFinite(seconds) || Math.abs(timestampDeltaSeconds) > 300) {
    console.warn('[SePay webhook auth]', JSON.stringify({ reason: 'invalid_timestamp', hasSignature: Boolean(signature), signatureLength: signature.length, hasTimestamp: Boolean(timestamp), timestampDeltaSeconds, contentType, bodyBytes: body.length }));
    return res.status(401).json({ success: false, message: 'Timestamp không hợp lệ.' });
  }
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.' + body.toString('utf8')).digest('hex');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    console.warn('[SePay webhook auth]', JSON.stringify({ reason: 'signature_mismatch', hasSignature: Boolean(signature), signatureLength: signature.length, hasTimestamp: Boolean(timestamp), timestampDeltaSeconds, contentType, bodyBytes: body.length }));
    return res.status(401).json({ success: false, message: 'Chữ ký không hợp lệ.' });
  }
  let payload;
  try { payload = JSON.parse(body.toString('utf8')); } catch { console.warn('[SePay webhook rejected]', JSON.stringify({ reason: 'invalid_json', bodyBytes: body.length, contentType })); return res.status(400).json({ success: false, message: 'JSON không hợp lệ.' }); }
  if (String(payload.transferType || '').toLowerCase() !== 'in') return res.json({ success: true, ignored: true });
  // SePay's dashboard "Gửi thử" uses a mock transaction (commonly id=0) and sample account data.
  // Acknowledge that diagnostic request without touching deposits or wallets; keep strict checks for real transactions.
  if (Number(payload.id) === 0) return res.json({ success: true, ignored: true, reason: 'sepay_test_payload' });
  const configuredAccount = String(process.env.SEPAY_ACCOUNT_NUMBER || '').replace(/\s/g, '');
  const receivedAccount = String(payload.accountNumber || '').replace(/\s/g, '');
  if (configuredAccount && receivedAccount !== configuredAccount) { console.warn('[SePay webhook rejected]', JSON.stringify({ reason: 'account_mismatch', hasConfiguredAccount: Boolean(configuredAccount), receivedAccountLength: receivedAccount.length })); return res.status(400).json({ success: false, message: 'Sai tài khoản nhận.' }); }
  const content = String(payload.content || payload.description || '');
  const code = String(payload.code || (content.match(/\bQP[A-Z0-9]{10,16}\b/i) || [])[0] || '').toUpperCase();
  const transactionId = String(payload.id || payload.referenceCode || '').trim();
  const amount = Number(payload.transferAmount);
  if (!code || !transactionId || !Number.isSafeInteger(amount) || amount <= 0) {
    return res.status(400).json({ success: false, message: 'Thiếu mã nạp, mã giao dịch hoặc số tiền.' });
  }
  const { data, error } = await supabase.rpc('process_sepay_payment', {
    p_transfer_code: code,
    p_transaction_id: transactionId,
    p_amount: amount,
    p_account_number: receivedAccount || null,
    p_payload: payload
  });
  if (error) {
    if (String(error.message || '').includes('already paid')) return res.status(409).json({ success: false, message: 'Đơn nạp đã được thanh toán.' });
    throw error;
  }
  res.json({ success: true, result: data });
}));


app.post('/purchase', requireUser, json, asyncRoute(async (req, res) => {
  const productId = String(req.body?.product_id || '');
  const accountId = String(req.body?.account_id || '');
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return res.status(400).json({ success: false, message: 'Mã sản phẩm không hợp lệ.' });
  let data, error;
  if (accountId) {
    if (!/^[0-9a-f-]{36}$/i.test(accountId)) return res.status(400).json({ success: false, message: 'Mã tài khoản không hợp lệ.' });
    ({ data, error } = await supabase.rpc('purchase_specific_account', { p_user_id: req.user.id, p_product_id: productId, p_account_id: accountId }));
  } else {
    const code=String(req.body?.coupon||'').trim().toUpperCase();
    ({ data, error } = await supabase.rpc(code?'purchase_with_coupon':'purchase_product', { p_user_id: req.user.id, p_product_id: productId, ...(code?{p_code:code}:{}) }));
  }
  if (error) {
    const message = String(error.message || '');
    if (message.includes('Account unavailable')) return res.status(409).json({ success: false, message: 'Tài khoản này vừa được mua hoặc không còn hiển thị.' });
    if (message.includes('Insufficient wallet balance')) return res.status(409).json({ success: false, message: 'Số dư ví không đủ.' });
    if (message.includes('Invalid coupon')) return res.status(400).json({success:false,message:'Mã giảm giá không hợp lệ hoặc đã hết hạn.'});
    if (message.includes('Product unavailable') || message.includes('Product out of stock')) return res.status(409).json({ success: false, message: 'Sản phẩm đã hết hoặc không còn bán.' });
    throw error;
  }
  res.json({ success: true, order: data });
}));

// Customers can read only their own orders and the credentials attached to delivered purchases.
app.get('/orders', requireUser, asyncRoute(async (req, res) => {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id,product_id,product_name,amount,status,product_secret_id,created_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const deliveredSecretIds = (orders || [])
    .filter(order => order.status === 'delivered' && order.product_secret_id)
    .map(order => order.product_secret_id);
  let secrets = [];
  if (deliveredSecretIds.length) {
    const { data, error: secretError } = await supabase
      .from('product_secrets')
      .select('id,game_username,game_password')
      .in('id', deliveredSecretIds);
    if (secretError) throw secretError;
    secrets = data || [];
  }
  const secretById = new Map(secrets.map(secret => [secret.id, secret]));
  res.set('Cache-Control', 'no-store');
  res.json({
    success: true,
    orders: (orders || []).map(order => {
      const secret = order.status === 'delivered' ? secretById.get(order.product_secret_id) : null;
      return {
        id: order.id,
        product_id: order.product_id,
        product_name: order.product_name,
        amount: order.amount,
        status: order.status,
        created_at: order.created_at,
        game_username: secret?.game_username || null,
        game_password: secret?.game_password || null
      };
    })
  });
}));

app.get('/admin/boosting-services', requireUser, requireAdmin, asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('boosting_services').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ success: true, services: data || [] });
}));
app.post('/admin/boosting-services', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '');
  const price = req.body?.price === '' || req.body?.price == null ? null : Number(req.body.price);
  const image_url = String(req.body?.image_url || '');
  const copy_text = String(req.body?.copy_text || '');
  if (!title) return res.status(400).json({ success: false, message: 'Vui lòng nhập tên dịch vụ.' });
  if (price !== null && (!Number.isSafeInteger(price) || price < 0)) return res.status(400).json({ success: false, message: 'Giá dịch vụ không hợp lệ.' });
  if (image_url && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image_url)) return res.status(400).json({ success: false, message: 'Ảnh không hợp lệ.' });
  const { data, error } = await supabase.from('boosting_services').insert({ title, description, price, image_url, copy_text, active: true }).select().single();
  if (error) throw error;
  res.status(201).json({ success: true, service: data });
}));
app.patch('/admin/boosting-services/:id', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const patch = {};
  if (typeof req.body?.title === 'string') { const title = req.body.title.trim(); if (!title) return res.status(400).json({ success: false, message: 'Tên dịch vụ không được để trống.' }); patch.title = title; }
  if (typeof req.body?.description === 'string') patch.description = req.body.description;
  if (typeof req.body?.copy_text === 'string') patch.copy_text = req.body.copy_text;
  if (req.body?.price !== undefined) { const price = req.body.price === '' || req.body.price == null ? null : Number(req.body.price); if (price !== null && (!Number.isSafeInteger(price) || price < 0)) return res.status(400).json({ success: false, message: 'Giá dịch vụ không hợp lệ.' }); patch.price = price; }
  if (typeof req.body?.image_url === 'string') { if (req.body.image_url && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(req.body.image_url)) return res.status(400).json({ success: false, message: 'Ảnh không hợp lệ.' }); patch.image_url = req.body.image_url; }
  if (typeof req.body?.active === 'boolean') patch.active = req.body.active;
  const { data, error } = await supabase.from('boosting_services').update(patch).eq('id', req.params.id).select().single();
  if (error) throw error;
  res.json({ success: true, service: data });
}));
app.delete('/admin/boosting-services/:id', requireUser, requireAdmin, asyncRoute(async (req, res) => {
  const { error } = await supabase.from('boosting_services').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ success: true });
}));

app.get('/admin/products', requireUser, requireAdmin, asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('products').select('id,name,description,price,active,created_at,image_url').order('created_at', { ascending: false });
  if (error) throw error;
  const products = await Promise.all((data || []).map(async product => {
    const { count, error: countError } = await supabase.from('product_secrets').select('id', { count: 'exact', head: true }).eq('product_id', product.id).eq('status', 'available').eq('is_hidden', false);
    if (countError) throw countError;
    return { ...product, available_accounts: count || 0 };
  }));
  res.json({ success: true, products });
}));

app.post('/admin/products', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const price = Number(req.body?.price);
  const description = String(req.body?.description || '');
  if (!name || !Number.isSafeInteger(price) || price < 0) return res.status(400).json({ success: false, message: 'Tên hoặc giá sản phẩm không hợp lệ.' });
  const image_url=String(req.body?.image_url||'');
  if(image_url && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image_url)) return res.status(400).json({success:false,message:'Ảnh không hợp lệ.'});
  const { data, error } = await supabase.from('products').insert({ name, price, description, active: true, image_url }).select().single();
  if (error) throw error;
  res.status(201).json({ success: true, product: data });
}));

app.patch('/admin/products/:id', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const patch = {};
  if(typeof req.body?.image_url==='string'){const v=req.body.image_url;if(v&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v))return res.status(400).json({success:false,message:'Ảnh không hợp lệ.'});patch.image_url=v;}
  if (typeof req.body?.name === 'string') patch.name = req.body.name.trim();
  if (typeof req.body?.description === 'string') patch.description = req.body.description;
  if (req.body?.price !== undefined) {
    const price = Number(req.body.price);
    if (!Number.isSafeInteger(price) || price < 0) return res.status(400).json({ success: false, message: 'Giá sản phẩm không hợp lệ.' });
    patch.price = price;
  }
  if (typeof req.body?.active === 'boolean') patch.active = req.body.active;
  const { data, error } = await supabase.from('products').update(patch).eq('id', req.params.id).select().single();
  if (error) throw error;
  res.json({ success: true, product: data });
}));

app.delete('/admin/products/:id', requireUser, requireAdmin, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('products').update({ active: false }).eq('id', req.params.id).select('id').single();
  if (error) throw error;
  res.json({ success: true, product: data });
}));

app.post('/admin/products/:id/accounts', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const gameUsername = String(req.body?.game_username || '').trim();
  const gamePassword = String(req.body?.game_password || '');
  const description = String(req.body?.description || '');
  const salePrice = req.body?.sale_price === '' || req.body?.sale_price == null ? null : Number(req.body.sale_price);
  const imageUrl = String(req.body?.image_url || '');
  if (!gameUsername || !gamePassword) return res.status(400).json({ success: false, message: 'Thiếu thông tin tài khoản trò chơi.' });
  if (salePrice !== null && (!Number.isSafeInteger(salePrice) || salePrice < 0)) return res.status(400).json({ success: false, message: 'Giá bán tài khoản không hợp lệ.' });
  if (imageUrl && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageUrl) || imageUrl.length > 2800000)) return res.status(400).json({ success: false, message: 'Ảnh tài khoản không hợp lệ hoặc vượt quá 2 MB.' });
  const { data, error } = await supabase.from('product_secrets').insert({
    product_id: req.params.id, game_username: gameUsername, game_password: gamePassword,
    description, sale_price: salePrice, image_url: imageUrl || null
  }).select('id,product_id,status,created_at,image_url,description,sale_price').single();
  if (error) throw error;
  res.status(201).json({ success: true, account: data });
}));

// Inventory management: only unsold game accounts may be changed.
app.get('/admin/products/:id/accounts', requireUser, requireAdmin, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('product_secrets').select('id,product_id,game_username,status,is_hidden,created_at,image_url,description,sale_price').eq('product_id', req.params.id).eq('status', 'available').order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ success: true, accounts: data || [] });
}));

app.patch('/admin/products/:id/accounts/:accountId', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const patch = {};
  if (typeof req.body?.is_hidden === 'boolean') patch.is_hidden = req.body.is_hidden;
  if (req.body?.game_username !== undefined) {
    const username = String(req.body.game_username || '').trim();
    if (!username) return res.status(400).json({ success: false, message: 'Tên đăng nhập không được để trống.' });
    patch.game_username = username;
  }
  if (req.body?.game_password !== undefined) {
    const password = String(req.body.game_password || '');
    if (!password) return res.status(400).json({ success: false, message: 'Mật khẩu không được để trống.' });
    patch.game_password = password;
  }
  if (req.body?.description !== undefined) patch.description = String(req.body.description || '');
  if (req.body?.sale_price !== undefined) {
    const value = req.body.sale_price === '' || req.body.sale_price === null ? null : Number(req.body.sale_price);
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) return res.status(400).json({ success: false, message: 'Giá bán tài khoản không hợp lệ.' });
    patch.sale_price = value;
  }
  if (req.body?.image_url !== undefined) {
    const value = String(req.body.image_url || '');
    if (value && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) || value.length > 2800000)) return res.status(400).json({ success: false, message: 'Ảnh tài khoản không hợp lệ hoặc vượt quá 2 MB.' });
    patch.image_url = value || null;
  }
  if (!Object.keys(patch).length) return res.status(400).json({ success: false, message: 'Không có thông tin cần cập nhật.' });
  const { data, error } = await supabase.from('product_secrets').update(patch)
    .eq('product_id', req.params.id).eq('id', req.params.accountId).eq('status', 'available').select('id,image_url,description,sale_price,game_username,is_hidden').maybeSingle();
  if (error) throw error;
  if (!data) return res.status(409).json({ success: false, message: 'Tài khoản không còn trong kho.' });
  res.json({ success: true, account: data });
}));

app.delete('/admin/products/:id/accounts/:accountId', requireUser, requireAdmin, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('product_secrets').delete().eq('product_id', req.params.id).eq('id', req.params.accountId).eq('status', 'available').select('id').maybeSingle();
  if (error) throw error;
  if (!data) return res.status(409).json({ success: false, message: 'Tài khoản không còn trong kho.' });
  res.json({ success: true });
}));

app.get('/me', requireUser, asyncRoute(async (req, res) => {
  const [{ data: profile, error: pErr }, { data: wallet, error: wErr }] = await Promise.all([
    supabase.from('profiles').select('id,username,display_name,email,role').eq('id', req.user.id).single(),
    supabase.from('wallets').select('balance').eq('user_id', req.user.id).single()
  ]);
  if (pErr) throw pErr;
  if (wErr) throw wErr;
  res.json({ success: true, profile, wallet });
}));


function vietnamMonthRange(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).formatToParts(now);
  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const year = Number(values.year), month = Number(values.month);
  const start = new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000);
  const end = new Date(Date.UTC(year, month, 1) - 7 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString(), label: `Tháng ${month}/${year} · tự làm mới vào đầu tháng` };
}
async function successfulDepositTotal(userId, from, to) {
  let query = supabase.from('deposit_orders').select('amount,paid_at').eq('user_id', userId).eq('status', 'paid').not('paid_at', 'is', null);
  if (from) query = query.gte('paid_at', from);
  if (to) query = query.lt('paid_at', to);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
}
app.get('/top-deposits', asyncRoute(async (_req, res) => {
  const range = vietnamMonthRange();
  const { data: deposits, error } = await supabase.from('deposit_orders')
    .select('user_id,amount,paid_at').eq('status', 'paid').not('paid_at', 'is', null)
    .gte('paid_at', range.start).lt('paid_at', range.end);
  if (error) throw error;
  const totals = new Map();
  for (const row of deposits || []) totals.set(row.user_id, (totals.get(row.user_id) || 0) + Number(row.amount || 0));
  const ranked = [...totals.entries()].sort((a,b) => b[1]-a[1]).slice(0,10);
  const ids = ranked.map(([id]) => id);
  let names = new Map();
  if (ids.length) {
    const { data: profiles, error: profileError } = await supabase.from('profiles').select('id,username,display_name').in('id', ids);
    if (profileError) throw profileError;
    names = new Map((profiles || []).map(p => [p.id, p.username || p.display_name || 'Khách hàng']));
  }
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, month_label: range.label, entries: ranked.map(([id,total]) => ({ username: names.get(id) || 'Khách hàng', total })) });
}));
app.get('/me/deposit-rank', requireUser, asyncRoute(async (req, res) => {
  const total = await successfulDepositTotal(req.user.id);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, total });
}));

// Customer deposit history, scoped to the authenticated user.
app.get('/deposits', requireUser, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('deposit_orders')
    .select('id,amount,transfer_code,status,created_at,paid_at')
    .eq('user_id', req.user.id).order('created_at', { ascending: false });
  if (error) throw error;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, deposits: data || [] });
}));

// Read-only administration views. Deposits remain controlled by SePay.
app.get('/admin/overview', requireUser, requireAdmin, asyncRoute(async (_req, res) => {
  const [users, orders, deposits] = await Promise.all([
    supabase.from('profiles').select('id,username,display_name,email,role,created_at').order('created_at',{ascending:false}),
    supabase.from('orders').select('id,user_id,product_name,amount,status,created_at').order('created_at',{ascending:false}),
    supabase.from('deposit_orders').select('id,user_id,amount,transfer_code,status,created_at,paid_at').order('created_at',{ascending:false})
  ]);
  for (const result of [users, orders, deposits]) if (result.error) throw result.error;
  const {data: wallets, error: walletError} = await supabase.from('wallets').select('user_id,balance');
  if (walletError) throw walletError;
  const balances = new Map((wallets||[]).map(w => [w.user_id, w.balance]));
  res.json({success:true, users:(users.data||[]).map(u=>({...u,balance:balances.get(u.id)??null})), orders:orders.data||[], deposits:deposits.data||[]});
}));


// Admin wallet changes are atomic and always create an auditable adjustment transaction.
app.patch('/admin/users/:id/balance', requireUser, requireAdmin, json, asyncRoute(async (req, res) => {
  const balance = Number(req.body?.balance);
  const reason = String(req.body?.reason || '').trim();
  if (!Number.isSafeInteger(balance) || balance < 0 || balance > 2147483647) return res.status(400).json({ success: false, message: 'Số dư phải là số nguyên không âm hợp lệ.' });
  if (reason.length < 5 || reason.length > 500) return res.status(400).json({ success: false, message: 'Lý do điều chỉnh phải từ 5 đến 500 ký tự.' });
  const userId = String(req.params.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return res.status(400).json({ success: false, message: 'Mã khách hàng không hợp lệ.' });
  const { data, error } = await supabase.rpc('admin_adjust_wallet_balance', { p_user_id: userId, p_new_balance: balance, p_reason: reason, p_admin_user_id: req.user.id });
  if (error) {
    if (String(error.message || '').includes('Customer not found')) return res.status(404).json({ success: false, message: 'Không tìm thấy khách hàng.' });
    if (String(error.message || '').includes('Balance is unchanged')) return res.status(400).json({ success: false, message: 'Số dư không thay đổi.' });
    throw error;
  }
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, adjustment: data });
}));

app.get('/admin/audit-logs', requireUser, requireAdmin, asyncRoute(async (_req, res) => {
  const { data: entries, error } = await supabase.from('wallet_transactions').select('id,user_id,amount,reference,metadata,created_at').eq('transaction_type', 'adjustment').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  const ids = [...new Set((entries || []).flatMap(x => [x.user_id, x.metadata?.admin_user_id]).filter(Boolean))];
  const { data: profiles, error: profileError } = ids.length ? await supabase.from('profiles').select('id,username,display_name,email').in('id', ids) : { data: [], error: null };
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(p => [p.id, p]));
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, logs: (entries || []).map(x => ({ id:x.id, amount:x.amount, reference:x.reference, reason:x.metadata?.reason || '', old_balance:x.metadata?.old_balance ?? null, new_balance:x.metadata?.new_balance ?? null, created_at:x.created_at, customer:byId.get(x.user_id) || null, admin:byId.get(x.metadata?.admin_user_id) || null })) });
}));

app.get('/admin/coupons', requireUser, requireAdmin, asyncRoute(async (_req,res)=>{
 const {data,error}=await supabase.from('shop_coupons').select('*').order('created_at',{ascending:false});
 if(error)throw error;res.json({success:true,coupons:data||[]});
}));
app.post('/admin/coupons', requireUser, requireAdmin, json, asyncRoute(async(req,res)=>{
 const code=String(req.body?.code||'').trim().toUpperCase(),percent=Number(req.body?.percent);
 const starts=req.body?.starts_at||null,expires=req.body?.expires_at||null,maxUses=Number(req.body?.max_uses);
 if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>100||!starts||!expires||!Number.isFinite(Date.parse(starts))||!Number.isFinite(Date.parse(expires))||Date.parse(expires)<=Date.parse(starts)||!Number.isInteger(maxUses)||maxUses<1)return res.status(400).json({success:false,message:'Ngày bắt đầu, ngày hết hạn hoặc số lần sử dụng không hợp lệ.'});
 const {data,error}=await supabase.from('shop_coupons').insert({code,percent,starts_at:starts,expires_at:expires,max_uses:maxUses}).select().single();
 if(error)return res.status(400).json({success:false,message:'Không tạo được mã. Có thể mã đã tồn tại.'});
 res.status(201).json({success:true,coupon:data});
}));
app.patch('/admin/coupons/:id', requireUser, requireAdmin, json, asyncRoute(async(req,res)=>{
 if(typeof req.body?.active!=='boolean')return res.status(400).json({success:false,message:'Trạng thái không hợp lệ.'});
 const {error}=await supabase.from('shop_coupons').update({active:req.body.active}).eq('id',req.params.id);
 if(error)throw error;res.json({success:true});
}));
app.delete('/admin/coupons/:id', requireUser, requireAdmin, asyncRoute(async(req,res)=>{
 const {error}=await supabase.from('shop_coupons').delete().eq('id',req.params.id);
 if(error)throw error;res.json({success:true});
}));


app.post('/coupon-quote',requireUser,json,asyncRoute(async(req,res)=>{
 const code=String(req.body?.code||'').trim().toUpperCase();
 const {data,error}=await supabase.from('shop_coupons').select('id,percent,active,starts_at,expires_at,max_uses').eq('code',code).maybeSingle();
 if(error)throw error;
 if(!data||!data.active||(data.starts_at&&Date.parse(data.starts_at)>Date.now())||(data.expires_at&&Date.parse(data.expires_at)<=Date.now()))return res.status(400).json({success:false,message:'Mã chưa đến ngày sử dụng hoặc đã hết hạn.'});
 if(data.max_uses!=null){
  const {data:usage,error:usageError}=await supabase.from('shop_coupon_user_usage').select('used_count').eq('coupon_id',data.id).eq('user_id',req.user.id).maybeSingle();
  if(usageError)throw usageError;
  if(Number(usage?.used_count||0)>=Number(data.max_uses))return res.status(400).json({success:false,message:'Bạn đã sử dụng mã này đủ số lần cho phép.'});
 }
 res.json({success:true,percent:data.percent});
}));
app.use((err, _req, res, _next) => {
  console.error('API error:', err?.message || err);
  res.status(500).json({ success: false, message: 'Lỗi máy chủ. Vui lòng thử lại sau.' });
});
app.listen(port, '0.0.0.0', () => console.log('ShopQPhan API listening on ' + port));
