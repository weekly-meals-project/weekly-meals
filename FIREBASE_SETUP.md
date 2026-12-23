# Firebase setup

## Console (once)
1. Authentication > Sign-in method: enable **Email/Password** and **Google**. Settings > Authorized domains: `localhost`.
2. Firestore Database > Create database (Production mode), then Rules: paste `firestore.rules` > **Publish**
   (or from this folder: `firebase deploy --only firestore:rules,firestore:indexes`).
3. Backend credentials: Project settings > Service accounts > **Generate new private key**.
   Copy `project_id`, `client_email`, `private_key` into `backend/.env` (see `backend/.env.example`). Never commit that file.
4. Cloudinary (optional, only for deleting images of deleted meals): Settings > API Keys > copy the cloud name, API key and secret into `backend/.env`.
   Also restrict your *unsigned upload preset* (Settings > Upload > preset): allowed formats jpg/png/webp, max file size, a fixed folder.

## Data (Firestore)
`users/{uid}` · `userDirectory/{uid}` · `groupMemberships/{uid}` · `groups/{groupId}` (with `preferences/{uid}` and `plannings/{id}` subcollections) · `meals/{id}` · `plannings/{id}` · `reviews/{id}` · `categories/{id}` · `ingredients/{id}`.
Meal categories use the English values `starter`, `main`, and `dessert` (shown as Starter, Main, and
Dessert). Opening the admin dashboard adds or normalizes these three entries in `categories/{id}`;
older `entree` and `plat` meal records remain readable and are converted when saved again.
Ingredient documents are a shared admin-managed list with `name`, `group` (for example, Vegetables),
optional `description` and `unit`, and admin-managed `caloriesPer100g`, `proteinPer100g`,
`carbohydratesPer100g`, and `fatsPer100g` values. Ingredient groups are independent of meal
categories. Users choose a group and then an ingredient from that group, or type a custom ingredient
on a meal; only selected library ingredients with the corresponding admin-assigned nutrient values
contribute to each calculated meal total. Users cannot write ingredient nutrition data directly
through Firestore.

After updating the project, publish the revised Firestore rules. Backend meal validation requires
the Firebase Admin service-account credentials from step 3 to be configured in `backend/.env`.
Photos are stored on Cloudinary; Firestore keeps only the URL. Firebase Storage is not used.

The group page searches the `userDirectory` collection, which contains searchable profile names and
email addresses for verified accounts. The backend keeps one group-membership record per user,
combines members' existing meals into the group's library, and validates shared planning and preference
changes against every member. Publish the updated rules and deploy the backend before using these
features.
