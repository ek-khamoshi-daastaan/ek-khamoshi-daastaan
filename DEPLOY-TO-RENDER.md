# Deploy "Ek Khamoshi Daastaan" to Render

## 1. Put this project on GitHub
Create a new GitHub repository and upload every file in this folder.

Important files:
- server.js
- package.json
- render.yaml
- public/index.html
- book.pdf

## 2. Create the Render service
In Render:
1. Create a new Web Service.
2. Connect the GitHub repository.
3. Render can use the included `render.yaml`, or enter:
   - Build Command: `npm install`
   - Start Command: `npm start`
4. Deploy.

## 3. Test the public URL
Render will assign a URL similar to:
https://ek-khamoshi-daastaan.onrender.com

Open it on a phone.

The default configuration is DEMO_MODE=true, so the OTP appears on the page for testing.

## 4. Enable real SMS OTP
After confirming the site works:
1. Create/configure a Twilio account and an SMS-capable Twilio number.
2. In Render, open the service's Environment Variables.
3. Set:
   DEMO_MODE=false
4. Add:
   TWILIO_ACCOUNT_SID
   TWILIO_AUTH_TOKEN
   TWILIO_PHONE_NUMBER
5. Deploy/restart.

Do not put Twilio credentials inside GitHub files.

## 5. Share the link
Send the Render URL to your reader.

Expected flow:
Public URL → phone number → OTP → verified session → online book reader.

## Security notes
- `book.pdf` is deliberately not in the public static directory.
- The PDF is served only by `/api/book` after OTP verification.
- A copied `/book.pdf` URL will not work.
- A copied `/api/book` URL will return 403 without the verified session cookie.
- This is access control, not DRM. Once a browser receives content, screenshots/screen recording can still happen.
- For a paid/public launch, use a persistent session store such as Redis rather than the default in-memory Express session store.
- Use a custom domain and HTTPS for a polished production setup.

## Troubleshooting
If the page shows "Application Error":
- Open Render Logs.
- Confirm `npm install` completed.
- Confirm Start Command is exactly `npm start`.

If OTP does not send:
- Confirm `DEMO_MODE=false`.
- Confirm all three Twilio variables are set.
- Check Render logs for Twilio errors.

If the PDF does not open after verification:
- Confirm `book.pdf` exists in the repository root.
- Check Render logs.
- Test `/api/book` only after logging in through the website.
