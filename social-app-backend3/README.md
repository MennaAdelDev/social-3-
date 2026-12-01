# Social App – Backend

REST API for a social app: **Auth** + **User** + **Posts/Feed** + **Notifications** modules.
Stack: Node.js (18+), Express 4, MongoDB (Mongoose), JWT, Zod, Nodemailer.

## Quick start
```bash
cp .env.example .env      # fill in values
npm install
npm run dev               # http://localhost:5000
```
Or with Docker: `docker compose up --build`

In development, if `SMTP_HOST` is empty, emails (verification link / reset OTP) are **printed to the console**.

## Auth module  (`/api/v1/auth`)
| Method | Path | Description |
|---|---|---|
| POST | `/register` | Create account + send verification email |
| GET/POST | `/verify-email?token=` | Verify email (secure link, 24h) |
| POST | `/resend-verification` | Resend verification email |
| POST | `/login` | `{identifier (email/username), password}` → access + refresh tokens |
| POST | `/refresh` | Rotate refresh token (reuse detection revokes the whole session family) |
| POST | `/logout` | Revoke one refresh token |
| POST | `/logout-all` | Revoke all sessions (Bearer) |
| POST | `/forgot-password` | Send 6-digit OTP (10 min) |
| POST | `/reset-password` | `{email, otp, newPassword}` (max 5 attempts, revokes all sessions) |
| POST | `/google` | `{idToken}` Google sign-in (OAuth 2.0 / OpenID ID token) |

**Token pattern:** short-lived JWT access token (15m) in the `Authorization: Bearer` header + opaque
refresh token (7d) stored **hashed** in the DB, rotated on every use.

## User module  (`/api/v1/users`, Bearer required)
| Method | Path | Description |
|---|---|---|
| GET / PATCH / DELETE | `/me` | Get / update (name, username, bio, avatar URL) / delete account |
| PATCH | `/me/settings` | `{isPrivate}` public vs private profile |
| PATCH | `/me/password` | Change password (revokes old sessions, returns new tokens) |
| GET | `/:username` | Profile + relationship (`isFollowing`, `isRequested`, `followsYou`) |
| POST / DELETE | `/:id/follow` | Follow (pending if private) / unfollow or cancel request |
| GET | `/:id/followers`, `/:id/following` | Paginated lists (private accounts: followers only) |
| GET | `/me/follow-requests` | Pending requests |
| POST | `/me/follow-requests/:requesterId/accept` | Accept |
| DELETE | `/me/follow-requests/:requesterId` | Reject |
| GET | `/search?q=&page=&limit=` | Search by username / name |
| GET | `/suggestions?limit=` | Friends-of-friends ranked by mutual follows, padded with popular users |

Responses: `{ success, data, pagination? }` – errors: `{ success:false, message, details? }`.

## Posts module  (`/api/v1/posts`, Bearer required)
| Method | Path | Description |
|---|---|---|
| POST | `/` | Create post `{content?, images?[≤4 urls]}` (text or image required) |
| GET | `/feed?page=&limit=` | My posts + posts of people I follow, newest first |
| GET | `/user/:id?page=&limit=` | A user's posts (private accounts: followers only) |
| GET / DELETE | `/:postId` | Get a post / delete my post (cascades likes, comments, alerts) |
| POST / DELETE | `/:postId/like` | Like / unlike (one like per user) |
| GET / POST | `/:postId/comments` | List / add comment (`{content}` ≤ 500 chars) |
| DELETE | `/:postId/comments/:commentId` | Comment author or post owner |

Every post comes with `author`, `likesCount`, `commentsCount` and `likedByMe`.

## Notifications module  (`/api/v1/notifications`, Bearer required)
| Method | Path | Description |
|---|---|---|
| GET | `/?page=&limit=&unread=true` | My alerts, newest first (+ `unread_count`) |
| GET | `/unread-count` | Badge counter |
| PATCH | `/read-all` | Mark everything as read |
| PATCH | `/:id/read` | Mark one as read |
| DELETE | `/:id` | Delete one |

**Collection schema** (`models/Notification.js`)
| Field | Type | Notes |
|---|---|---|
| `notification_id` | ObjectId | the document `_id`, returned as `notification_id` |
| `recipient_id` | ObjectId → User | who receives the alert |
| `sender_id` | ObjectId → User | who triggered it |
| `type` | enum | `follow` \| `follow_request` \| `follow_accept` \| `like` \| `comment` |
| `target_id` | ObjectId | follow types → sender's user id · like/comment → post id |
| `target_type` | enum | `User` \| `Post` (what `target_id` points to) |
| `is_read` | Boolean | default `false` |
| `created_at` | Date | creation time |

Alerts are created automatically (never block the main action if they fail), skipped for self-actions,
de-duplicated for follow/like, and removed on unfollow / unlike / reject / post delete / account delete.

## Security notes
helmet, CORS allow-list, rate limiting (global + auth + OTP), bcrypt (12 rounds), hashed refresh tokens & OTPs,
no account enumeration on forgot/resend, input validation on every route, password change invalidates old access tokens.

## Structure
```
src/
  config/ models/ controllers/ services/ routes/ validators/ middleware/ utils/
  (services/ = shared business logic: follow rules, post visibility/cascade delete, notifications)
  app.js  server.js
```
