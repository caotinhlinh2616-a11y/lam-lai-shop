# ShopQPhan API

Node.js API for ShopQPhan. Deploy this directory as a Render Web Service.

## Render
- Root Directory: `backend`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`
- Region: Singapore

## Environment variables
- `SUPABASE_URL`: Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase secret/service-role key (server only; never put in frontend or Git)
- `SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key
- `ADMIN_EMAIL`: email of the first admin account; backend promotes this exact email to admin
- `CORS_ORIGINS`: comma-separated allowed website origins (set after website URL is confirmed)
- `SEPAY_WEBHOOK_SECRET`: HMAC-SHA256 secret copied from SePay into Render only
- `SEPAY_ACCOUNT_NUMBER`: receiving bank account number
- `SEPAY_BANK_CODE`: VietQR bank BIN/code
- `SEPAY_ACCOUNT_NAME`: bank account holder name

Webhook endpoint: `POST /webhooks/sepay`
HMAC headers: `X-SePay-Signature`, `X-SePay-Timestamp`
