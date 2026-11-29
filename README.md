# SkillSwap – Peer-to-Peer Skill Exchange (FoCP, CSE-1003)
Stack: HTML, CSS, JavaScript (ES modules) + Firebase Auth/Firestore, hosted on Vercel.

## Setup
1. Firebase Console: create project > add Web app > copy config into `firebase-config.js`.
2. Build > Authentication > enable **Email/Password**.
3. Build > Firestore Database > create (production mode) > Rules tab > paste `firestore.rules` > Publish.
4. In `firebase-config.js` set your **scholar number** in `OWNER`.
5. Deploy: push this folder to GitHub, import in Vercel (framework: Other, no build step). Or `npx vercel` in this folder.
6. Firebase Console > Authentication > Settings > Authorized domains > add your `*.vercel.app` domain.

## Matching algorithm (app.js: `computeMatches`)
For me and every other student: `iTeachThem = myTeach ∩ theirLearn`, `theyTeachMe = theirTeach ∩ myLearn`.
Both non-empty = reciprocal (perfect) match; only `theyTeachMe` = one-way match. Sorted by score.
