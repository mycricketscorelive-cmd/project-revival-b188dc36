# Roadmap

Open:
- Sign in with Apple beside Google: App Store review expects it; needs the user's own Apple developer credentials turned on.
- Publish the project before any store build, so installed apps can reach the city tables.
- Password reset by email for email accounts.
- Online rewards, Gold Coins, theme store, Vault Pass, rewarded ads, referral and link bonuses: theme store needs prices from the user. Online coins currently only come from the 1,000 starting balance and winnings.
- Friends list and inviting by name, live updates without polling. Friends tables are joined by invite code for now.
- Language choice: not started. The table is drawn to look three-dimensional; a table built from real 3D models is not started.
- Levels, badges and the prize wheel are kept on the phone per account; moving them to the online account is not started.
- Refresh `supabase/seed-migrated-profiles.sql` from the live database right before moving the game: it has no rows yet because there were no players. Waits on the user's move date.
- Old project's players: still need their export (emails, names, seat colours, coins) to load into the carried-over list.
- Choosing a photo for the avatar needs the phone app rebuilt and reopened; until then the photo buttons say so and the character builder works.
- Friends tables, pictures and AI portraits reach an installed phone only after the project is published again.
- A rematch button for friends tables (the host opens a new table and shares a new code for now).
- The lobby character is a painted picture that breathes, not a moving 3D model; a 3D character is not started.
