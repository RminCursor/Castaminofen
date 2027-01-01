# REPORT-02 — Route-by-Route Audit

## Coverage matrix

“Source inspected” means implementation structure was reviewed. “Fully inspected” does not claim visual/runtime verification. No route was browser-verified.

| Route | Source inspected | Runtime visually verified | Primary evidence |
|---|---:|---:|---|
| `/{locale}` | Yes | No | Home server page and 7 parallel catalog requests |
| `/{locale}/explore` | Yes | No | Discovery center |
| `/{locale}/search` | Yes | No | Search route |
| `/.../podcasts/[slug]` | Yes | No | Podcast detail route |
| `/.../episodes/[id]` | Yes | No | Episode detail/community route |
| `/.../playlists/[slug]` | Yes | No | Public playlist route |
| `/.../library` | Yes | No | Listener library |
| `/.../library/playlists/[id]` | Yes | No | Listener playlist workspace |
| `/.../dashboard` | Yes | No | Listener dashboard |
| `/.../studio` | Yes | No | Creator studio |
| `/.../community` | Yes | No | Social feed |
| `/.../community/posts/[postId]` | Yes | No | Post detail |
| `/.../community/saved` | Yes | No | Saved posts |
| `/.../groups` | Yes | No | Groups hub |
| `/.../groups/[groupId]` | Yes | No | Group detail |
| `/.../messages` | Yes | No | Inbox |
| `/.../messages/[conversationId]` | Yes | No | Direct conversation |
| `/.../profiles/[handle]` | Yes | No | Public social profile |
| `/.../profiles/id/[userId]` | Yes | No | ID profile |
| `/.../creators/[handle]` | Yes | No | Creator profile |
| `/.../settings/notifications` | Yes | No | Notification preferences |
| `/.../admin` | Yes | No | Admin console |
| `/.../login` | Yes | No | Authentication form |
| `/.../register` | Yes | No | Authentication form |

## Route implementation findings

### RTL/LTR shell

- Locale layout sets `lang` and `dir` correctly for `fa` and `en`.
- The shell is centralized and locale-aware.
- Login/register explicitly render without the shell; auth routes therefore use a standalone experience.

### Navigation

- Desktop and mobile navigation are derived from API navigation settings, with immediate defaults in state.
- The API fetch has no loading error state; a failed request silently leaves defaults.
- Mobile navigation forcibly includes search and is capped at five items.
- Desktop navigation is API-configurable for members and fixed for guests.

### Shared loading/error states

- Locale loading and error pages exist.
- Loading state exposes `aria-busy`, live status, and skeleton placeholders.
- Error state provides reset and translated copy.
- Many route-level components may implement their own loading and error behavior; this was not enough to establish end-to-end reliability.

### Route-level production concerns

- `dashboard`, `studio`, `admin`, `messages`, and `settings/notifications` appear member/role-sensitive; source-level route guards must be confirmed against actual implementation.
- Dynamic routes should be validated with missing/invalid identifiers and API failure in browser tests.
- Nested playlist routes use `[slug]` and `[id]` variants; route behavior may overlap and should be tested explicitly.
