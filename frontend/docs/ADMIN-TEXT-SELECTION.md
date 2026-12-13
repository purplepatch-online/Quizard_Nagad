# Admin text selection

All `/admin` pages allow selecting and copying text using browser shortcuts and the context menu. The admin layout overrides the site's global `user-select: none` with Tailwind selection utilities for itself and every descendant.

`AdminLayoutUnwrapper` applies the same utilities to the document body while the admin layout is mounted, covering dialogs and menus rendered through portals. It removes the classes it added on unmount, restoring the site's normal behavior when leaving admin. No clipboard permission or API is required for ordinary browser copying.
