# How the coming-soon site works

A visitor makes a perfume from three notes, writes its name on the bottle and
keeps it with a phone number. The number comes last. Prices, dates, publishing
and profit sharing are deliberately absent.

## Pages

| Address | What it does |
| --- | --- |
| `/` | The bottle, an invitation to name it, four samples to start from. It greets a returning visitor with what they left. |
| `/quiz`, `/quiz/result` | Seven picture questions, one mood and three notes to start with. |
| `/make` | Notes, amounts, search, one gentle piece of advice, the name. |
| `/save` | The number, once. Every failure keeps the perfume and says so. |
| `/card` | Story and post pictures, sharing, code and QR. |
| `/c/[code]` | What a friend sees. Not indexed. |
| `/c/[code]/picture` | Only the card's picture, to download. A Mini App sends people here. Not indexed. |
| `/privacy` | What is stored, in the site and in the bots. |
| `/mini/telegram`, `/mini/bale` | The same screens inside Telegram and Bale. Not indexed. |
| `/scent-quest` | Redirects to `/quiz`. `/scent-quest/result/[slug]` still opens results shared from the first quiz. |

## The Mini App

A bot in Telegram or Bale opens `/mini/telegram` or `/mini/bale`. Every screen of
the site also lives under these two addresses, so there is one quiz, one bottle
and one database. The bots themselves are in the private `aroman-bots` repository.

`src/lib/mini-app` speaks to the messenger: full height, colours, its back button,
sharing to a chat, and links that have to leave it. `navigation.tsx` keeps a
visitor under the address they came in by. Opened in an ordinary browser, these
addresses behave like the site.

- **Telegram** is spoken to through its
  [web events](https://core.telegram.org/api/web-events), without the script on
  `telegram.org`, which many people in Iran cannot load.
- **Bale** needs [its own script](https://docs.bale.ai/miniapp), loaded only
  under `/mini/bale`.
- A messenger does not save a file made by a page, so the download button opens
  `/c/[code]/picture` in the phone's browser.
- The messenger puts the visitor's name and id in the page's address after `#`.
  The site neither sends them to the server nor stores them. Before anything
  trusts them, the server has to check their signature with the bot's token.

The `/mini/` location in `deploy/nginx/aroman-afra.conf.example` has to be on the
server. Without it Bale's script is blocked, and the web versions of both
messengers show an empty frame.

## The bottle

`public/bottle` holds five pictures of one path-traced bottle: the light that
never meets the liquid, the light that does, how far it travels inside, how high
it travels and over what span of heights. `src/lib/bottle/painter.ts` pours
three layers of colour into them with one small shader, so every mix has its own
light without a picture of its own.

`renderer.ts` hands that work to a worker, so the page answers a touch while a
bottle is painted. A browser whose worker cannot use WebGL paints on the page,
and one without WebGL gets the same sum on the processor. Where the browser only
imitates a graphics card, bottles are smaller and do not move by themselves.

A light set of pictures loads first. The sharp set follows when the page is
idle, unless there is no graphics card or the visitor asked their browser to save
data; the card screen always asks for it. Browsers keep `/bottle`, `/quiz`,
`/brand` and `/fonts` for 30 days, so a changed picture needs a new file name.

One bottle stays on screen while the pages change. A page describes what it needs
from the bottle with `useScene`; `stage.tsx` places it.

## What is stored

In the browser: the unfinished perfume (`aroman.perfume`) and the quiz
(`aroman.quiz`). The phone number is never written to browser storage.

In PostgreSQL (migration `009_create_coming_soon_perfumes.sql`):

- `coming_soon_perfumes`: one row per kept perfume, tied to the number's row in
  `waitlist_subscriptions`. **A number's perfume is its row with the latest
  `saved_at`.** Earlier rows stay until launch, because numbers are not verified
  here and a mistyped number must not erase somebody's perfume.
- `coming_soon_daily_counts`: a day, a step and a total. Nothing about the visitor.

The code (`ARM-` and five characters) is random and says nothing about the number.
The edit token stays in the browser that kept the perfume; only its hash is
stored. Nothing in the site looks a perfume up by number.

The website reaches these tables only through `SECURITY DEFINER` functions, with
or without `DATABASE_USE_LEAST_PRIVILEGE_FUNCTIONS`.

| Endpoint | Limit per address in ten minutes |
| --- | --- |
| `POST /api/perfumes` | 20 |
| `PUT /api/perfumes/[code]` | 60 |
| `POST /api/events` | 300, then silently not counted |

The current perfume of every number, for launch day:

~~~sql
SELECT DISTINCT ON (s.id) s.phone_e164, p.*
FROM coming_soon_perfumes AS p
JOIN waitlist_subscriptions AS s ON s.id = p.subscription_id
ORDER BY s.id, p.saved_at DESC;
~~~

## Before a release

1. Back up the database, then apply migration 009 and
   `db/production/grant-runtime-privileges.sql` **before** the new web image
   starts. `/api/health` answers 503 until the new table exists.
2. Build with `NEXT_PUBLIC_SITE_URL` set to the public address. It is part of
   every QR code and shared link, so it must not change afterwards.
3. Set `NEXT_PUBLIC_PRIVACY_EMAIL`.
4. Keep the registration retention period longer than the coming-soon period.
5. A perfumer has to confirm the note families, the note scores and the advice in
   `src/lib/perfume/words.ts` and `src/lib/scent-quiz/quiz.json`.
6. The Telegram and Bale bots still run the first quiz. Move them to the new one
   or stop advertising them together with this release.
