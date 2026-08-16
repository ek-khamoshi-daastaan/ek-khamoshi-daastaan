# Ek Khamoshi Daastaan — Secure OTP PDF Reader v3

## Fixed in this version
- Includes the missing `dotenv` dependency that caused the previous version to fail on startup.
- Also works when environment variables are supplied directly by the hosting provider.
- The PDF remains outside the public folder.
- `/api/book` only serves the PDF after OTP verification.
- OTP is 6 digits and expires after 5 minutes.
- OTP and verification endpoints are rate-limited.
- The PDF response is marked private/no-cache.
- The reader uses a same-origin authenticated PDF endpoint.

## Run
1. Install Node.js 18 or newer.
2. Extract the ZIP.
3. Open a terminal in the extracted folder.
4. Run:
   npm install
5. Run:
   npm start
6. Open:
   http://localhost:3000

### Demo OTP
`.env` is optional. Without configuration, the app runs in demo mode and shows the OTP on the page.

### Real OTP
Create `.env` from `.env.example`, set:
DEMO_MODE=false
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=...

Then run `npm start`.

## If deployed
Use HTTPS. Do not use the development session store for a real public launch; use Redis or another persistent session store. Also set a strong SESSION_SECRET.

## Important
This prevents a permanent public PDF URL from being shared. It cannot make the content impossible to copy after a browser has received it (screenshots/screen recording remain possible).
