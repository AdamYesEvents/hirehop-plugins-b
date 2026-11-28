# HireHop Plugins B

Custom JavaScript plugins for [HireHop](https://www.hirehop.co.uk), loaded via a
single **loader** URL pinned to an immutable release tag (hard versioning).

## Install URL (hard-versioned)

In HireHop: **Settings → Company Settings → Plugins**, add:

```
https://cdn.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@v0.5.2/loader.js
```

- `@v0.5.2` is a git **tag** → jsDelivr caches it permanently and immutably. The
  loader also pins each **tool** to a tag, so a browser/CDN can never serve a
  stale cached tool. Bump the tag in the URL to ship a new version.
- v0.5.0 loads two tools:
  - **Meeting Points** (Address Book): a grid tab (pqGrid, styled like the other
    tabs) to add / inline-edit / delete a company's meeting points, saved to its
    "Meeting Point" field.
  - **Meeting Point** picker (Job + New Job dialog): a strict bay dropdown under
    **Delivery address**, reactive to the live delivery company and updating the
    instant a delivery address is picked (jQuery UI autocomplete `select`), not on
    blur. Needs the job-scope "Meeting Point" custom field to exist (it is the
    store the pick is saved to). Plus a read-only Meeting Point row in the delivery
    block.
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
