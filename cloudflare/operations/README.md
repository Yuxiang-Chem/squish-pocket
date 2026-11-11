# Correct a dry Three-neck record

Use a per-player correction when lowering a mistaken Two Combine dry
Three-neck score. Editing legacy score columns alone is temporary: a browser
can upload its saved maximum again. Migration 0015 keeps corrected scores
separate, fences legacy writes, and requires the matching revision from new
rounds. It does not reset any player automatically.

1. Publish and verify the matching client/API on test. Promote only after the
   user explicitly requests the tested candidate, following `AGENTS.md` and
   `RELEASING.md`.
2. Export the target database to a private backup. Wait for the export to finish
   before querying the live API. Confirm the intended player, dry bottle,
   current score, and merge mode from the fresh backup.
3. Generate a reviewable SQL file, using the verified player's UUID and scores:

   ```sh
   node cloudflare/operations/prepare-dry-flask-correction.mjs PLAYER_UUID 20840 19420 > /private/tmp/dry-flask-correction.sql
   ```

4. Review the SQL. After migration 0015 and the matching app are deployed, apply
   it to the explicitly authorized database using the appropriate Wrangler
   configuration. The correction is a no-op if the holder/score changed or the
   player already has a correction. It re-elects the highest eligible holder;
   another player's higher score is never lowered.
5. Verify the public dry record and leaderboard against the effective score
   view, and compare the other tables with the backup. The player's next
   successful sync returns the correction revision, replaces their dry personal
   best, and explains that a fresh round is needed to challenge it.

Old rounds remain playable. Their overall progress, tiles, milestones, and
other bottles still sync. Only their corrected dry score is excluded. A fresh
round started after learning the revision can exceed the corrected score
normally, including earning the old score again. Replaying the SQL does not
lower a subsequently earned record. No client endpoint creates corrections.

Keep identity tokens, database exports, and player-specific generated SQL in
private release artifacts, outside committed source.
