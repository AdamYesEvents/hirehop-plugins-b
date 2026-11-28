# HireHop Plugins B

Custom JavaScript plugins for [HireHop](https://www.hirehop.co.uk), loaded via a
single **loader** URL pinned to an immutable release tag (hard versioning).

## Install URL (hard-versioned)

In HireHop: **Settings → Company Settings → Plugins**, add:

```
https://cdn.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@v0.3.0/loader.js
```

- `@v0.3.0` is a git **tag** → jsDelivr caches it permanently and immutably. Bump
  the tag in the URL to ship a new version.
- v0.3.0 loads two tools: the Address Book **Meeting Points** tab and the job-side
  **Meeting Point** picker (delivery-block row + a strict bay dropdown, keyed off
  the job's delivery/venue company, in the job Edit form).
- **Do not** use `raw.githubusercontent.com` — it serves `text/plain` + `nosniff`,
  so the browser refuses to execute it as JavaScript.
- `@main` would track the branch (mutable, ~7-day cache) — fine for dev, not for a
  pinned production URL.

## Verifying it loaded

`v0.0.1` is a probe. Open a HireHop job page, open the browser console, and look for:

```
[HH-Plugins-B] loader v0.0.1 loaded OK
```

Plugins only load on paid HireHop accounts, and **not** on the Settings page.

## Releasing a new version

Edit `loader.js` (bump the `Version:` header), commit, then tag and push:

```
git tag v0.0.2 && git push origin main v0.0.2
```

Then point the HireHop URL at `@v0.0.2`.
