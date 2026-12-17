# CommonGrants Link

A working demo of one nonprofit's profile being kept in sync across independent grant systems,
using the [CommonGrants](https://commongrants.org) v0.4.0 organization routes.

## Why this exists

A nonprofit applies to many funders, and every funder's system holds its own copy of the same
organization profile-- e.g. legal name, EIN, address, website. Nobody keeps those copies in step. The
organization moves offices, updates one system, and the other three quietly go stale.

CommonGrants is an open protocol for grant data. Its org routes give every system one shared way
to look up, read, and update an organization profile. If systems speak that contract, a small tool
can read the profile from all of them at once, show where they disagree, and push the correct value
back out.

This repo proves that! Independent systems each serve the org routes over their own drifted copy
of a profile — one native, three behind adapters over vendors that never heard of the protocol — and
a widget reads them all, compares them, and writes back. The whole exchange is covered by browser tests.

## What you can do with it

**Link the systems that hold your profile.** The widget opens on one button. Behind it is a list of
grant management systems — the four this demo runs, and others named but not wired up — the way
you would pick a bank in Plaid.

![The system picker: GrantPortal, Temelio and Fluxx selectable, Fluxx tagged read only, three more marked coming soon. Taken before Candid joined as a second read-only system.](docs/screenshots/1-picker.png)

**Sign in to each system, on its own terms.** Every system runs its own sign-in and then tells the
widget which organizations you may act for. You pick one, and that is what the widget works on.

![The organization step on Temelio, held to the organization already linked on GrantPortal](docs/screenshots/2-organization.png)

**See where systems disagree.** One row per field, one column per system. Rows that differ are
flagged. A field one system simply does not have shows as a gap, not a conflict. Link a second
system and it is held to the organization you already chose — matched by EIN, since no two systems
agree on ids.

![The comparison grid: GrantPortal and Temelio side by side over seven fields, with the website and address rows flagged as differing](docs/screenshots/3-compare.png)

**Fix a field everywhere in one click.** Click the value that is right, pick which systems should
receive it, and push. Each system gets a JSON Merge Patch that changes only that field.

![After pushing GrantPortal's address to Temelio, the row agrees and Temelio reports what it stored](docs/screenshots/4-synced.png)

**Find out what a system did not store.** A system that does not model a field is named before you
send — and named again afterwards, in the words of the row you clicked rather than the key its API
uses. The rest of your picks still go, so one field a funder cannot keep never costs you the others.

![After pushing a renamed legal name to Temelio: a warning before Push, and a result reading NOT STORED because Temelio does not store Legal name](docs/screenshots/5-blocked.png)

**Reach a system that never implemented the protocol.** Temelio is a real grants platform with its own API and no knowledge of CommonGrants. An adapter sits in front
of it and speaks the contract, so Link treats it as one more entry in a list. A push through the
widget lands as a write against Temelio's own API, and shows up on the grantee's page there.

Two fields come back declined, and the widget says which: Temelio has no field for an
organization type, and a funder cannot rename its grantee. That is the honest shape of a vendor
adapter, and saying so beats reporting a change that did not happen.

![The adapter's own page, in fixture mode, showing the profile it holds after a push](docs/screenshots/6-adapter.png)

**Bring in the public record.** Fluxx Open Exchange republishes what nonprofits file with the IRS,
and a read-only adapter puts it behind the same contract. Its values can be sent to the systems that
hold a hand-kept copy — Temelio, say — and nothing is ever sent to it.

**And Candid's curated profile.** Candid's Premier API holds what a register cannot — a phone
number and a contact address — and a second read-only adapter puts it behind the contract too. Its
column carries the "Powered by Candid" attribution Candid's licence asks for. The adapter runs on an
in-memory stand-in unless it is given a subscription key, which lives only in its `.env`.

**Open it where the data already lives.** GrantPortal has its own profile page, and one button
puts the widget in an overlay on top of it — no new tab, no second login. The widget knows whose
page it is on, and tells it when something changes.

![The widget open in an overlay over GrantPortal's profile page](docs/screenshots/7-embedded.png)

**Know which way a value is moving.** Nothing is ever just "synced". Taking the page's own value
out to the others is a push; taking another system's value into the page you are on is a pull, and
a pull goes nowhere else.

![Choosing Temelio's address reads "Pull Primary address from Temelio into GrantPortal", with GrantPortal the only target offered](docs/screenshots/8-pull.png)

**Edit a profile on the system that holds it.** GrantPortal serves its own editable page, saving
through exactly the rules its `PATCH` route enforces — so an edit typed there and one pushed by the
widget are the same edit.

![GrantPortal's organization profile page, with every compared field editable](docs/screenshots/9-profile.png)

**Connect another system without new code.** Every system exposes the same routes, so a fifth one
is a config entry, not a feature. One configured read-only is labelled as such and is never offered
as a target.

```
GET   /common-grants/orgs             find an org by identifier, e.g. ?registry=org:us:ein&id=
GET   /common-grants/orgs/{orgId}     read one profile
PATCH /common-grants/orgs/{orgId}     apply a JSON Merge Patch
GET   /.well-known/jwks.json          this system's public keys
```

## Get set up

You need Node 22 or newer and pnpm 11.

```bash
pnpm install

# Each app reads its configuration from a gitignored .env. Copy all five:
cp apps/portal/.env.example apps/portal/.env
cp apps/temelio-adapter/.env.example apps/temelio-adapter/.env
cp apps/fluxx-adapter/.env.example apps/fluxx-adapter/.env
cp apps/candid-adapter/.env.example apps/candid-adapter/.env
cp apps/link/.env.example apps/link/.env

pnpm dev
```

Then open **http://localhost:5176** and connect each system. Out of the box they use a stand-in
sign-in form, so any address works — use `admin@example.org` to see every system, or
`portal-only@example.org` to be let in by GrantPortal and refused by the others.

Every adapter runs against an in-memory stand-in for its vendor's API out of the box, so none
needs a vendor account to try. Each landing page says which mode it is in.

| App             | URL                     | What it is                                           |
| --------------- | ----------------------- | ---------------------------------------------------- |
| Link            | `http://localhost:5176` | The widget. This is the one to open.                 |
| GrantPortal     | `http://localhost:5173` | A system holding the current profile                 |
| Temelio adapter | `http://localhost:5175` | A vendor's API behind the CommonGrants contract      |
| Fluxx adapter   | `http://localhost:5177` | The public register, read-only, behind the contract  |
| Candid adapter  | `http://localhost:5178` | Candid's Premier API, read-only, behind the contract |

Then open GrantPortal's profile page from its landing page and click **Open Link** to see the
widget the way a nonprofit would: in an overlay on the system they were already using.

Do not skip the `.env` step: a system with no configuration answers 401 to everything. Link's own
`.env` holds no credentials — it forwards the token each system issues you — but it does say which
origins may frame the widget, and unset means none may.

Every value in the examples is a local placeholder, including the signing keys, which are real
private keys sitting in git. Generate your own for anything that is not localhost.

| Variable in each system's `.env`              | What it does                                                    |
| --------------------------------------------- | --------------------------------------------------------------- |
| `CG_ACCESS_TOKEN`                             | A static service credential, for `curl` and the route specs     |
| `SIGNING_KEY_JWK`                             | That system's own ES256 key: signs its tokens, backs its JWKS   |
| `ENABLE_TEST_ROUTES`                          | Mounts `POST /__test/reset`; unset, that route 404s             |
| `IDENTITY_PROVIDER`                           | `fake` for the stand-in sign-in form; `google` for the real one |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`   | The Google client, when `IDENTITY_PROVIDER` is not `fake`       |
| `SYSTEM_ORIGIN`                               | This system's own origin; defaults to the request's             |
| `LINK_ORIGIN`                                 | The only origin it will send an authorization code to           |
| `DEMO_ADMIN_EMAIL` / `DEMO_PORTAL_ONLY_EMAIL` | Real addresses for the two demo people, if you have them        |

The Temelio adapter carries those same variables, plus four of its own:

| Variable in `apps/temelio-adapter/.env` | What it does                                                     |
| --------------------------------------- | ---------------------------------------------------------------- |
| `TEMELIO_MODE`                          | `fixture` for the in-memory stand-in, `sandbox` for the real API |
| `TEMELIO_API_ORIGIN`                    | Where that API lives. Only read in `sandbox` mode                |
| `TEMELIO_FOUNDATION_ID`                 | The funder account the adapter acts as                           |
| `TEMELIO_API_TOKEN`                     | That funder's API key                                            |
| `TEMELIO_ORG_ALLOWLIST`                 | The only records it may read or change, comma-separated          |

The allowlist is not an optimization. `sandbox` mode talks to a live system holding other
organizations' data, so the adapter refuses to write to anything not named there — and refuses it
below every route, so no amount of wrong configuration elsewhere can reach a record that is not
ours.

Link carries one variable of its own, and no secrets:

| Variable in Link's `.env` | What it does                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `EMBED_ALLOWED_ORIGINS`   | Which origins may frame the widget, and which it will post messages to |

### Signing in with Google instead

**The demo runs on the stand-in form, not Google.** Every system ships set to `IDENTITY_PROVIDER=fake`,
which is also what `pnpm e2e` drives, so nothing here needs a Google account. The Google provider is
written and unit-tested against a local key set but has not been exercised against Google itself;
standing it up is the last ticket in the plan. What follows is what that will take.

The stand-in form is enough to run and demo everything. To use real Google sign-in, make one
project in the Google Cloud console with one **Web application** OAuth client:

- Authorized redirect URIs: `http://localhost:5173/oauth/callback`,
  `http://localhost:5175/oauth/callback`, `http://localhost:5177/oauth/callback` and
  `http://localhost:5178/oauth/callback` — each
  system's own callback, not Link's.
- Scopes: `openid` and `email`. Nothing else is read.
- Leave the consent screen in **Testing** and add the demo accounts as test users.

Then set `IDENTITY_PROVIDER=google`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in each system,
and point `DEMO_ADMIN_EMAIL` / `DEMO_PORTAL_ONLY_EMAIL` at the accounts you added. Only the systems
hold the client secret; Link never sees it.

### Tests

```bash
pnpm test                                    # unit tests for the shared library
pnpm --filter @cg-link/e2e install-browsers  # once per machine
pnpm e2e                                     # boots every app and drives the widget in a browser
```

`pnpm e2e` runs the real apps, so it needs all five `.env` files and `IDENTITY_PROVIDER=fake` —
it signs in through the stand-in form and cannot drive Google. A system set to `google` fails the
suite with a sentence naming it. `pnpm check`, `pnpm lint` and `pnpm format:check` cover types,
lint and formatting for the whole repo.

## What's in the repo

| Path                   | What it is                                                   |
| ---------------------- | ------------------------------------------------------------ |
| `packages/cg-org-sync` | Shared library: schemas, route handlers, client, comparison  |
| `packages/seed`        | The demo organization's profile, one drifted copy per system |
| `apps/portal`          | "GrantPortal", a CommonGrants-native system                  |
| `apps/link`            | The widget                                                   |
| `apps/temelio-adapter` | A proxy putting the contract in front of a vendor's own API  |
| `apps/fluxx-adapter`   | A read-only proxy over Fluxx Open Exchange's public register |
| `apps/candid-adapter`  | A read-only proxy over Candid's Premier API                  |
| `e2e`                  | Playwright specs that run the real apps                      |

Storage is in memory for GrantPortal, so restarting `pnpm dev` puts it back to its
seed — a stand-in with an interface behind it, chosen so the demo shows the data exchange rather
than infrastructure. The adapters are the exception: their records live wherever the vendor keeps
them, and out of the box that is an in-memory stand-in for each vendor's API so the demo runs with
no vendor account. Each system signs its own access tokens and publishes the public half, and every
read and write is scoped to the organizations the caller may touch. Each is also its own sign-in: the
widget opens on a button, you pick systems from a list and link them one at a time, and each runs
its own sign-in. A system you have not linked simply says so in its column; the rest still answer.

## Status and what's next

The exchange works end to end and is covered by tests. Still to do: real Google sign-in and
durable storage.

| Component                     | Status                     | Verified by                                 |
| ----------------------------- | -------------------------- | ------------------------------------------- |
| Widget (Link)                 | Built                      | Browser test                                |
| Embedded widget               | Built                      | Browser test                                |
| GrantPortal                   | Built                      | Browser test                                |
| Temelio adapter               | Built                      | Unit test, browser test, by hand on sandbox |
| Fluxx adapter (read-only)     | Built                      | Unit test, browser test                     |
| Per-system sign-in and tokens | Built                      | Unit test, browser test (stand-in form)     |
| Round-trip fidelity           | Built: 100%, 11 of 11      | Unit test, see below                        |
| Google sign-in                | Written, not verified live | Unit test against a local key set           |
| Durable storage               | Not built                  | n/a                                         |

The fidelity score measures a profile going Fluxx to Temelio and back, and the reverse, through
both adapters' real mappings, at the precision both systems hold. Which reading should gate is
still an open question; [docs/field-mapping.md](docs/field-mapping.md) shows every reading, field
by field.

The build plan lives outside this repo. Ask Billy for a copy.

## License

[MIT](LICENSE) © Agile Six Applications, Inc.
