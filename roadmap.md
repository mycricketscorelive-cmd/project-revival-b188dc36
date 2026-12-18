# Roadmap

Open:
- Chennai friend tables by invite code. Next after city tables.
- Sign in with Apple beside Google: App Store review expects it; needs the user's own Apple developer credentials turned on.
- Publish the project before any store build, so installed apps can reach the city tables.
- Password reset by email for email accounts.
- Online rewards, Gold Coins, theme store, Vault Pass, rewarded ads, referral and link bonuses: theme store needs prices from the user. Online coins currently only come from the 1,000 starting balance and winnings.
- Friends and invites, live updates without polling.
- Language choice, 3D table scenes: not started.
- Levels, badges and the prize wheel are kept on the phone per account; moving them to the online account is not started.
- Custom tables are against computer opponents only; custom tables with friends wait on the Chennai invite tables.
- Refresh `supabase/seed-migrated-profiles.sql` from the live database right before moving the game: it has no rows yet because there were no players. Waits on the user's move date.
- Old project's players: still need their export (emails, names, seat colours, coins) to load into the carried-over list.
