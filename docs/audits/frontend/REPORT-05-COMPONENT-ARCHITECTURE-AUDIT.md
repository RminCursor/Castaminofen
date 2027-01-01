# REPORT-05 — Component Architecture Audit

## Inventory

59 component files are present under `apps/web/src/components`, plus route rendering and utility modules.

## Major shared systems

- `AppShell`: shell, desktop/mobile navigation, topbar, player, footer, dynamic settings.
- `GlobalPlayer`: playback state, controls, queue, offline state, progress, sleep timer, comments.
- `AuthSessionBootstrap`: session restore.
- `ConfirmDialog`: wrapper for destructive confirmation.
- `AccountMenu`, `NotificationMenu`, `HeaderSearch`: topbar popovers.
- `PodcastCard`, `EpisodeCard`, `PodcastArtwork`: media cards/artwork.
- `CommunityFeed`, `EpisodeCommunity`, `SocialPostDetail`: social surfaces.
- `CreatorStudio`, `StudioPodcastDialog`, `StudioEpisodeDialog`: creator workflows.
- `DirectConversation`, `MessagesInbox`: messaging.
- `GroupHub`, `GroupDetail`: community groups.

## Duplication candidates

| Existing paths | Risk | Recommendation |
|---|---|---|
| `podcast-card.tsx`, `episode-card.tsx`, `playlist-manager.tsx`, `listener-library.tsx` | Medium | Extract only common artwork/loading/action primitives, not business card markup |
| `confirm-dialog.tsx`, `studio-*dialog.tsx`, custom dialogs | Medium | Standardize a shared dialog shell and trap/focus behavior |
| `share-*button.tsx` | Low-Medium | Extract a share menu/action primitive where responsibilities differ minimally |
| `media-menu.tsx`, `account-menu.tsx`, `notification-menu.tsx` | Medium | Extract popover positioning and keyboard-open behavior |
| Multiple form/input implementations | High | Standardize on UI primitives plus RHF field wrappers |
| Empty/loading/error markup across components | High | Create shared state-panel variants already suggested by UI CSS |

## Oversized components

`global-player.tsx`, `admin-console.tsx`, `community-feed.tsx`, `creator-studio.tsx`, and social/community detail components have many responsibilities. Recommended decomposition:

- Shell: navigation, dynamic configuration, topbar containers.
- Player: transport, progress, queue, sleep, comments/offline actions.
- Admin: identity, role-aware navigation, list/table sections, actions.
- Community: composer, feed list, post actions, optimistic state, pagination.

## Confirmed component concern

`AppShell` owns navigation, configuration fetching, section heading state, auth state, page routing, player visibility, and layout rendering. This concentration makes layout or navigation changes affect unrelated features.
