# Islamic Lessons

An Arabic, right-to-left website for Islamic education and professional ethics in military healthcare settings. Staff can follow the lesson schedule, check in, ask questions, and review learning materials without creating an account.

[Visit the website](https://islamic-lessons.vercel.app/) · [Privacy and terms](https://islamic-lessons.vercel.app/#privacy) · [Release history](https://github.com/Youssefrajeh/islamic-lessons/releases)

## How the program works

The administrator manages the program through the website. Publishing a lesson or updating the curriculum requires no code changes.

| Session status | What participants can do | What the administrator can do |
| --- | --- | --- |
| Draft | The session is private. | Prepare the topic, speaker, location, schedule, and notes. |
| Published | View the session and check in while attendance is open. | Share an invitation, open check-in, and review attendance. |
| Completed | Review the lesson and submit or update feedback. | Review ratings and include the session in attendance reports, even if nobody attended. |

Participants check in with their registered name or employee ID and the six-digit code displayed in the room. The administrator can close check-in early. Otherwise, it closes after two hours.

### Learning and feedback

- **Questions and answers.** The administrator receives each question without an attached name. It becomes public with its answer. Participants should omit patient details and other sensitive information.
- **Library.** Participants can search resources by title or topic, open links, and copy material for sharing.
- **Quizzes.** Participants get immediate feedback and can retake a quiz. The administrator sees aggregate results. Changing a question, its options, or its correct answer resets previous responses.
- **Program plan.** The administrator can edit the plan and six topic areas. Renaming a topic updates its label wherever it appears.

## Local development

Use Node.js 20 or later and npm. From the repository root, install the locked dependencies and run the automated tests.

```sh
npm ci
npm test
```

For a quick interface preview, open [index.html](index.html) directly in a browser. This mode stores changes in that browser only. Use the end-to-end audit below to test sign-in, shared attendance, and other database-backed workflows.

## Production deployment

The production website runs on Vercel. A single Node.js function at `/api/app` handles requests and stores shared records in MongoDB Atlas.

1. Import the repository into Vercel and use the repository root as the project directory.
2. Configure the environment variables below in the Vercel project settings. Keep credentials out of Git.
3. Deploy the website. Open `/#admin` on the deployed domain and sign in as `admin` using the setup key.
4. Choose a new password when prompted. Add staff names or employee IDs before opening attendance for the first session.

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string for the shared database. |
| `MONGODB_DB` | Optional | Database name. Defaults to `islamic_lessons`. |
| `SETUP_KEY` | Initial setup and recovery | One-time administrator credential of at least 16 characters. |

The website uses one administrator account. Sessions expire after five minutes of inactivity. To recover access, set a new `SETUP_KEY`, redeploy, and repeat the sign-in and password change steps.

> **Hosting matters.** GitHub Pages serves the static interface with browser-local storage. Use the Vercel deployment for shared records and administrator access.

## End-to-end audit

The audit runs three isolated Edge sessions against a local server and a temporary MongoDB instance. It downloads the MongoDB binary on first use and requires no production credentials.

Run the following commands in PowerShell after `npm ci`. Adjust `AUDIT_BROWSER` if Edge is installed elsewhere.

```powershell
$env:AUDIT_TOOLS = Join-Path $env:TEMP 'durus-phase2-audit'
$env:AUDIT_BROWSER = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

npm install --prefix $env:AUDIT_TOOLS --no-audit --no-fund --ignore-scripts playwright-core@1.56.1 mongodb-memory-server-core@10.4.1
npm run audit:website
```

The audit covers account setup, publishing, concurrent check-ins, feedback, moderation, quizzes, connection loss, and session expiry. It also restores test collections into a second local database and compares their contents. Verify production backups in Atlas and home-screen icons on physical devices separately.

## Repository guide

| Path | Responsibility |
| --- | --- |
| [index.html](index.html) | Arabic interface, responsive styles, privacy notice, and sharing metadata |
| [website.js](website.js) | Navigation, forms, session management, and API requests |
| [api/app.js](api/app.js) | Authentication, validation, attendance, and database operations |
| [vercel.json](vercel.json) | Security headers and font caching |
| [site.webmanifest](site.webmanifest) and [icons/](icons/) | Home-screen appearance and icon sizes |
| [fonts/](fonts/) | Locally hosted IBM Plex Sans Arabic fonts and [license](fonts/LICENSE) |
| [test/](test/) and [scripts/audit.mjs](scripts/audit.mjs) | Automated tests and the end-to-end audit |

## Maintenance and recovery

- **Domain changes.** Update `og:url` and `og:image` in [index.html](index.html) and verify the [link preview image](share.png) on the new domain.
- **Versioning.** Keep the version in `package.json`, `package-lock.json`, and the website's metadata and visible version label in sync. Run `npm test` before tagging a release.
- **Data isolation.** Current program records use MongoDB collections prefixed with `live_`. The original pilot collections remain separate. Both versions share the administrator account. Browser-local program data uses the `durus-live-` prefix.
- **Recovery.** For historical inspection, check out [the pilot revision](https://github.com/Youssefrajeh/islamic-lessons/commit/fed0f244336fc92e2b4eef61552a026ba7bd94dc) in an isolated environment. Deploying it against the original database can expose pilot content publicly. A Git rollback changes the code and leaves database records and passwords in place.

---

Designed and developed by **Youssef Rajeh**.
