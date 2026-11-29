SHYAMTECHS WEBSITE + ADMIN DASHBOARD
====================================

FEATURES
--------
- Responsive homepage, services, about and team sections
- Separate contact page with validated enquiry form
- WhatsApp links: +91 77965 18804 and +91 84590 78761
- SQLite database created automatically (shyamtechs.db)
- Private admin sign-in at /admin.html
- Admin dashboard: view/search enquiries, update status, delete enquiries
- Session-based authentication, HTTP-only session cookie and login rate limiting

REQUIREMENTS
------------
Install Node.js LTS from https://nodejs.org/

FIRST-TIME SETUP (VS CODE / WINDOWS)
------------------------------------
1. Extract the ZIP file.
2. Open the extracted folder in VS Code.
3. Open Terminal in that folder and run:
      npm install
4. Create your private environment file by copying .env.example to .env.
   In PowerShell, run:
      Copy-Item .env.example .env
5. Open .env and set your own values for:
      ADMIN_USERNAME=your-private-username
      ADMIN_PASSWORD=your-long-unique-password
      SESSION_SECRET=a-long-random-secret-string
   Do not share the .env file or upload it to GitHub.
6. Start the website:
      npm start
7. Main website: http://localhost:3000
   Admin dashboard: http://localhost:3000/admin.html

ADMIN DASHBOARD
---------------
Sign in using the username and password you set in .env.
You can review customer enquiries, search records, change status to New,
In Progress or Completed, and delete enquiries. The API endpoints are protected
by the admin session. There is no public admin registration page.

DATABASE
--------
The SQLite database is created automatically in the project root on first run.
Contact form submissions are saved in the enquiries table. Back up shyamtechs.db
regularly. Do not place this file inside the public folder.

IMPORTANT
---------
- Do not use the sample credentials in .env.example. Set your own credentials.
- The contact page email hello@shyamtechs.com is a sample; replace it with your real email.
- For production hosting, use a Node.js host with persistent storage. Set NODE_ENV=production,
  use HTTPS, and set a strong SESSION_SECRET and admin password.
- This package does not contain team member portrait photos yet. Add the supplied
  portrait files once they are provided, then update the team cards to display them.
