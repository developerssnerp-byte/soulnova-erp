# Google Sheets student import setup

SoulNova reads a selected Google spreadsheet using Google Identity Services with the read-only `spreadsheets.readonly` scope. Google access tokens are held in the active browser session and are not stored in the database.

## Configure Google OAuth

1. In Google Cloud Console, create/select a project and enable the Google Sheets API.
2. Configure the OAuth consent screen and add the intended school administrators as test users while the app is in testing.
3. Create an OAuth 2.0 Client ID of type **Web application**.
4. Add the deployed SoulNova web origin(s) to **Authorized JavaScript origins**. Do not add broad wildcard origins.
5. Set `VITE_GOOGLE_CLIENT_ID=<your-web-client-id>` in the deployment environment, then rebuild/redeploy the web app and Android web bundle.

The app must be served from an origin authorized in the Google OAuth client. Do not commit the client ID into source code or put any Google client secret in the frontend.

## Spreadsheet columns

The first row must contain headers. Required: `admission_number`, `first_name`.

Optional: `last_name`, `date_of_birth` (YYYY-MM-DD), `gender`, `email`, `phone`, `address`, `guardian_name`, `guardian_phone`, `admission_date` (YYYY-MM-DD), `roll_number`.

Headers may use spaces or hyphens instead of underscores. Each import is limited to 500 rows and enrolls all imported students into the selected school, academic year, class and optional section.

## Safeguards

- Only school administrators/principals who have the relevant Supabase RLS permissions can create student records.
- Spreadsheet access is read-only; users must authorize access to the selected sheet.
- Duplicate admission numbers within the sheet or school are rejected before insertion.
- Review the preview and confirm before writing.
- Existing student records are never overwritten.
- Keep student spreadsheets private; do not publish student data to the web.
