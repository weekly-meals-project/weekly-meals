# My Weekly Meals

React + Vite frontend, Express backend, Firebase Authentication + Cloud Firestore, Cloudinary for images.

```
my-weekly-meals/
├── frontend/   React app (src/components, pages, services, hooks, context, utils, router.jsx, firebase.js)
├── backend/    Express API (config, routes, controllers, services, middleware)
├── firebase.json · firestore.rules · firestore.indexes.json · .firebaserc
├── package.json   root scripts (run both apps with concurrently)
└── FIREBASE_SETUP.md
```

## Run
```
npm run install:all        # installs root, frontend and backend dependencies
cp backend/.env.example backend/.env    # then fill it in (see FIREBASE_SETUP.md)
npm run dev                # frontend http://localhost:5173  ·  backend http://localhost:5055/api
```
Each app also runs alone: `cd frontend && npm run dev` / `cd backend && npm run dev`.

## Free deployment
The Firebase Hosting site only serves the React frontend. The Express API is not hosted by Firebase Hosting.

- Deploy `backend/` as a Render Web Service using `render.yaml`.
- In Render, enter the Firebase Admin client email/private key and Cloudinary values as environment variables.
- Copy the generated Render API URL, then set `VITE_API_URL` to `<render-url>/api` before rebuilding the frontend.
- Add `https://my-weekly-meals.web.app` to Firebase Authentication authorized domains.
- Because the current `.env` credentials may have been exposed during local setup, rotate the Firebase service account key and Cloudinary API secret before public deployment.

## Who does what
- **Frontend → Firebase directly:** sign up / log in / Google, verification email, profile, meal reads and writes, calendar planning, and Cloudinary uploads. Member meal saves require gram quantities and calculate calories, protein, glucides (carbohydrates), and lipides (fat) from the admin-managed ingredient library.
  Firestore rules protect these operations.
- **Frontend → Express (`VITE_API_URL`):** `DELETE /api/meals/:id` deletes the meal **and its Cloudinary image**
  (needs the Cloudinary API secret, which must stay on a server). If the backend is down, the meal is still deleted
  directly in Firestore as before (the image then stays on Cloudinary).
- `GET /api/health` checks that the API is up.
- Admins list verified accounts with `GET /api/admin/users` (read from Firebase Authentication), change roles with `PATCH /api/admin/users/:uid/role`, and remove users with `DELETE /api/admin/users/:uid`. The server checks administrator access on every call; the bootstrap administrator is `adminmyweeklymeals@gmail.com` and cannot be demoted or removed. Publish `firestore.rules` and deploy the backend when enabling role management or read-only calendar links.
- Unverified accounts cannot use protected app routes and are not listed in the admin Users tab. They are not deleted.
- The Admin Activity log records real account, meal, planning, review, sharing, and admin-management actions in the Firestore `activityLogs` collection. Events are tied to the authenticated user; only administrators can read them. Publish `firestore.rules` to enable it.
- Admins can optionally enter calories (kcal), protein, glucides (carbohydrates), and lipides (fat) in grams per 100 g for each ingredient. Users enter ingredient quantities in grams when creating meals; all meal totals are calculated from the ingredient library. Each nutrient total is unavailable when any ingredient lacks that nutrient's value.
- One-time cleanup for databases created before this change: Admin → Meals → "Clean legacy nutrition data" (or `POST /api/admin/data/remove-ingredient-calories-quantities`). It removes obsolete single-value nutrition fields while preserving current per-100-g ingredient values and meal ingredient quantities.
- Calendar share links expose a read-only snapshot of the displayed week. Generated-menu ingredient checklists are saved in the current browser.
- **My group:** each user can belong to one group. Adding someone sends them an in-app invitation; they join only after accepting and can decline it from Notifications. Members share a combined meal library and the same Weekly menu. Each member can set required tags and allergens to avoid; manual additions and random generation only use meals with every required tag and no member's allergens. The backend rechecks each planned meal, and preference changes are blocked if they would make a future shared plan invalid. Publish `firestore.rules` and deploy the backend to enable group features.

## Environment files
- `frontend/.env`: `VITE_FIREBASE_*`, `VITE_API_URL`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`
- `backend/.env`: `PORT`, `FRONTEND_ORIGIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CLOUDINARY_*`
