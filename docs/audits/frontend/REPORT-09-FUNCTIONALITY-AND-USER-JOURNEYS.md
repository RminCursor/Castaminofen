# REPORT-09 — Functionality and User Journeys

## Listener journey

Source support exists for:

- Discovery and search routes.
- Podcast and episode detail routes.
- Global player, playback queue, seek, rate, volume, repeat/shuffle.
- Library and playlists.
- Offline download module and button.
- Listening progress sync and restore.
- Follow/favorite/listener actions.

**Unverified runtime concerns**

- Whether catalog empty/error states are consistent.
- Whether playback works for signed-out and signed-in users.
- Whether offline download permissions and storage failures are recoverable.
- Whether adding/removing from playlists preserves UI state after API failure.
- Whether queue state survives route changes and reloads.

## Creator journey

Source support exists for:

- Dashboard/studio routes.
- Creator studio component.
- Podcast and episode dialogs.
- Profile/cover management components.
- Analytics/publishing API surfaces.

**Unverified runtime concerns**

- Upload progress/recovery/cancel behavior.
- Multipart retry and data loss risk.
- Confirmation for publish/update/delete actions.
- Role/permission denial.
- Whether draft state survives dialog close/navigation.

## Community journey

Source support exists for:

- Feed, saved posts, post detail, comments/reactions, profiles, groups, notifications, and messaging.
- Following/blocking/privacy components.

**Unverified runtime concerns**

- Optimistic update rollback.
- Duplicate requests.
- Chat reconnection and message ordering.
- Group membership/permission changes.
- Notification read/dismiss behavior.
- Missing confirmation and content loss.

## Account journey

Source support exists for login/register, session restore, refresh, logout, profile and notification settings.

**Unverified runtime concerns**

- Password reset/verification routes are not discovered as dedicated route files.
- Session expiry and refresh behavior.
- Token state after logout/network failure.
- Profile image upload failure.
- Locale switch preservation of playback and route context.

