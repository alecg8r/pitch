# Switching the assistant on

Alec does 1 to 4. Never paste the key into a chat or a file here. This repository is public.

1. Make an account at platform.claude.com, add a card, and set a monthly spend limit of $25 under Limits.
2. Make an API key there and copy it.
3. In Supabase, open the pitch project, then Edge Functions, then Secrets. Add `ANTHROPIC_API_KEY` with the key.
4. On the same page add `AI_CODE`, a code of 12 or more letters and numbers that you make up. The app asks for it once on each phone. Until there are logins, it stops strangers from spending your money.

Then Claude, after Alec says yes:

5. Run `supabase/migrations/20270102_assistant_spend.sql`.
6. Deploy this folder as the function `assistant` with JWT checking off, like `tm` and `clubs`.
7. Run `tests/assistant/run.mjs` against the real AI and fix what fails.
8. Bring the `assistant` branch up to date with main, then push to main and gh-pages.

Limits are $2 a day and $25 a month (`AI_DAY_USD`, `AI_MONTH_USD`). The function counts cost itself and stops when a message could pass them.
The model is `claude-opus-5-6` (`AI_MODEL`). `claude-sonnet-5-6` costs half and is not tested yet.

Later, before saving to Supabase: the `items` table does not allow the lists `costs` and `comms` yet, so Money would fail to save.
