# SW2-1351 (created 2026-11-23): collision table cache key

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1067 (to confirm)
- **Links:** relates to SW2-1255 (PR #1073, the change that triggers it), SW2-17 (Done; introduced the
  cache), the performance ticket (`ticket.md`)
- **Priority:** High if SW2-1255 merges first (to confirm) · **Assignee:** to decide

## Summary

Collision table cache is not refreshed when AGV or tray dimensions change

## Description

**Background**

The scheduler and central compute a collision table per layout and cache it as
`~/.cache/volley/<layout>_collision_table_<checksum>.json`. The checksum is that of the layout file. CI
shares these files between pull request runs through an S3 bucket.

**Issue**

The table also depends on the AGV, tray and tray-leg dimensions and on the code that computes it. Those
are in the source code, not in the layout file, so changing them leaves the file name unchanged and the
old table is loaded as if it were current.

SW2-1255 (PR #1073) is such a change: AGV length 157.5 in to 116.98 in, tray width 84 in to 87 in, tray
leg 3 in to 6.75 in. For every layout whose file it does not edit (550_w21st, 275_sunrise_b, 576_eccles,
5675_pecos_combined, 175_e82nd, 38_gramercy, among others) an existing cache file keeps being used.

Effects:

- **Sites and development machines:** after an upgrade, planning and central's safety checks use the old
  footprints until the cache file is deleted by hand.
- **CI:** pull request runs download the shared tables, so tests on those layouts pass or fail against
  the old footprints.
- Uploads to the shared cache compare file size only, so a corrected table of equal size would not
  replace an old one.

**Proposal**

1. Add a table version to the cache file name, and raise it whenever the dimensions or the computation
   change. A check that fails the build when the dimensions change without a version change would make
   this hard to forget (optional).
2. Raise it together with SW2-1255.
3. Update the CI cache step if the file name pattern changes.

**Until this is fixed**

When SW2-1255 merges: delete `~/.cache/volley/*.json` on development machines and sites, and clear the
`collision-table` prefix of the CI cache bucket.

**Acceptance**

- With an old cache file present for an unchanged layout, a build with different dimensions computes a
  new table and does not load the old one.
- A test checks one pair of positions whose collision answer differs between the old and the new
  dimensions.
- CI runs for a dimension change use tables computed with the new dimensions.

**Note**

SW2-1350 replaces the cache format and gives the new file its own version. If that lands soon, this
ticket reduces to step 2 and "Until this is fixed".
