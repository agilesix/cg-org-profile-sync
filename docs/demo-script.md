# Demo script and route walkthrough

Personal notes for running the demo by hand. The README is the overview; this is the click path,
the `curl` block, and what to say while it runs. The five-minute cut with a timed talk track is
`demo-talk-track.md`. Everything assumes `pnpm dev` is up with the five
`.env` files in place (see the README) — Link's included, since an unset `EMBED_ALLOWED_ORIGINS`
means no page may frame the widget and **Open Link** opens nothing.

## The click path

About four minutes. It starts on GrantPortal at `http://localhost:5173` and never leaves it until
the last step.

1. **Start where the profile lives.** Open GrantPortal and follow the organization link to
   `/orgs/018f2e77-1a2b-7c3d-8e4f-000000000001`. This is the screen a nonprofit keeps their profile
   on: every field the demo compares is editable, and the rest is shown as GrantPortal stores it.
   Note the address — Suite 300. Temelio holds a second copy, visible on the adapter's own page at
   `http://localhost:5175`: Suite 210, and the old `http://www.agile6.com`. Fluxx, at
   `http://localhost:5177`, holds what the IRS has on file — the same organization in capitals, with
   no suite at all. Three systems, three screens, one organization, and nobody reconciling them.
   That is the problem.
2. **Make the change where a nonprofit would.** Edit the website or the address on GrantPortal's
   page and save. This is an ordinary form on the system that holds the record — it goes through
   `applyOrgPatch`, the same rules GrantPortal's `PATCH` route enforces, so an edit typed here and
   one pushed by the widget are the same edit. The other systems know nothing about it, which is
   the disagreement the rest of the demo is about.
3. **Open Link, from that page.** Click **Open Link**. The widget appears in an overlay over
   GrantPortal — the same page, not a tab of its own — saying at the top that it was opened from
   GrantPortal, and already carrying this organization. **GrantPortal is already linked**: you are
   on its page, so it hands the widget a token it minted itself rather than asking you to sign in
   to the system you are already looking at. One column, no sign-in, and the organization decided
   by the page you came from. The other systems are still strangers, which is the next steps.

   Worth saying if anyone asks: that shortcut is the host vouching for the reader, and it is fenced
   to the demo's stand-in sign-in — a deployment pointed at Google has a real sign-in and does not
   skip it. Opened directly at `http://localhost:5176` instead, the widget starts with nothing
   linked, because then there is no host to vouch for anybody.

4. **Open the picker.** Click the button. The modal lists seven grant management systems, each with
   its name and site: GrantPortal, Temelio, Fluxx and Candid (both tagged **Read only** — values
   come out of the public register or Candid's curated profile, nothing goes back), then SimplerGrants, Submittable and Foundant GLM marked
   **Coming soon**. Worth saying out loud that the list is configuration — the three stubs are
   entries in a registry, not code — and that clicking one does nothing on purpose. There is a
   search box if you want to show it.
5. **Link Temelio** as `admin@example.org` — GrantPortal is already linked, so this is the first
   sign-in of the demo. This is the one to slow down for. Temelio is a real grants platform that has
   never heard of CommonGrants — what is behind this row is an adapter speaking the contract on its
   behalf. Nothing in the flow gives that away. Picking it opens a sign-in step; **Continue with
   Google** opens that system's own window — the sign-in has to leave the frame, since no identity
   provider will render inside one. Sign in, and the modal comes back with **Select your
   organization**, already holding Agile Six: you link one organization at a time, so the second
   system is held to the first system's answer — and Temelio's own id for the record is different,
   which is exactly why the match is on the EIN rather than an id. Click **Continue**.
6. **Link Fluxx** as the same person. The same flow again, for a source that takes nothing back:
   the chip under the title reads **pull** where the other two read **pull and push**.
7. **Read the grid.** One column per system, one row per compared field. The **Primary address** row
   is marked as differing: GrantPortal holds what you just typed, Temelio says Suite 210, and Fluxx
   has the filed address in capitals. The **Website** row differs too — three spellings of one site.
   **Mission** differs only because Fluxx shouts it; the words agree. **Email** and **Phone**
   agree: Fluxx has neither, and a field a system does not hold is a gap, not a third opinion.
   **Legal name** and **EIN** agree everywhere, which is worth pointing at — most fields do, and a
   grid where everything conflicts would be a grid nobody believes.
8. **Push the address out.** Click GrantPortal's address to choose it. The panel does not say
   "sync" — it says **Push Primary address from GrantPortal to Temelio**, because you are standing
   on GrantPortal and this value is leaving it. Fluxx is not offered: it is read-only, and the
   fan-out would refuse it without a request even if it were. Pick several fields and the sentence
   counts them instead of naming one; the system a value came from is never offered, since it
   already holds it. Click **Push**. Temelio answers, the grid re-reads, and GrantPortal and
   Temelio agree on the address. One patch went to a system that does not implement the protocol,
   and the screen cannot tell. Link also tells the page underneath, which re-reads itself — so
   GrantPortal's own values are current behind the overlay, with no reload.
9. **Send the public record somewhere useful.** Click **Fluxx's** website. You are still on
   GrantPortal's page, and the panel still says **Push** — **Push Website from Fluxx to GrantPortal
   and Temelio** — because nothing can go back to a read-only source, so its values are always
   leaving it. Uncheck GrantPortal and click **Push**: Temelio now holds what the register holds,
   without anyone at the nonprofit or the funder typing it.
10. **A field a system will not keep.** Close the overlay, change the legal name on GrantPortal's
    page (say a merger added ", PBC"), save, and **Open Link** again. Click GrantPortal's legal name.
    A line above the button reads "Temelio does not store Legal name. Everything else will be
    sent." The widget knows before asking — but it does not stop you, and it does not make you
    unpick anything. Click **Push**. Temelio answers **not stored**, in the row's own words rather
    than as `name`: a funder cannot rename its grantee through Temelio's API, so the adapter drops
    it and says so.

    Worth saying out loud: the warning is Link's own copy of what Temelio will not keep, and
    duplicating it is not the real answer — a system publishing its own capabilities is, and the
    protocol does not define that yet. It is only a warning, which is what makes the copy safe to
    be wrong: the verdict underneath comes from reading the record back afterwards, so a field this
    list names in error is still sent, and still reported honestly by the system that took it.

11. **Now pull one in.** Reset Temelio (`curl -X POST http://localhost:5175/__test/reset`) and
    re-read the grid, so the address disagrees once more. Then click **Temelio's** address instead.
    The panel flips: **Pull Primary address from Temelio into GrantPortal**, and GrantPortal is the
    only target offered — a pull goes into the page you are on and nowhere else. Click **Pull**.
    GrantPortal answers "pulled into", and the page behind the overlay is now showing Suite 210.
    Over the protocol this was the identical request to step 8, a `PATCH` to one system; what
    changed is which copy was authoritative, and the widget says which before you commit to it.
12. **Close, and go and look.** Click **Close**: the widget asks GrantPortal's page to take the
    frame away, and it does. Then open the Temelio adapter's page at `http://localhost:5175` and
    see what arrived, typed by nobody there. When the adapter is pointed at the real Temelio
    instead of its stand-in, that is where to open Temelio's own interface and find the change on
    the grantee's record.
13. **The beat worth ending on.** Open a new tab at `http://localhost:5176` — tokens and the linked
    organization live for the tab, so this one starts empty — and link as `portal-only@example.org`.
    GrantPortal signs them in and offers them one organization, which is what a real applicant looks
    like. Then link Temelio as the same person: it signs them in and answers **No organization on
    Temelio for that account**. Same widget, same person, two answers, because each system decides
    for itself. Nothing is broken, and the comparison still shows what GrantPortal holds.

**Optional, if someone asks what happens with a system that has never heard of you.** Start a fresh
tab and link **Tallgrass Literacy Project** on GrantPortal instead of Agile Six — Temelio does not
hold that organization. Link Temelio and the organization step says it holds no organization with
that EIN. Close it, and Temelio's column reads "No record of this organization" while GrantPortal's
copy still shows. Signed in fine, simply not known there: a state, not a failure.

If a browser blocks the sign-in window, the flow falls back to this tab and comes back to the step
it was on — worth knowing, not worth demonstrating. Allow popups for `localhost:5176` beforehand.

Sign-in is the stand-in form, not Google. It looks like a credentials screen on purpose; the
password field is decorative and submits nothing, and the page says so above it. Real Google
sign-in is the last ticket in the plan and happens after this demo.

Restart `pnpm dev`, or `POST /__test/reset` on GrantPortal and Temelio, to run it again from the
seed. GrantPortal's profile page reads the same store, so a reset shows up there too — and editing
a field on that page is the other way to create a disagreement to go and find.

Talking points, one per step:

- The widget is embedded, not a destination. GrantPortal includes one script from Link's origin and
  calls `CgLink.open(...)`; everything after that is an iframe and two `postMessage`s. Link names
  the origins allowed to frame it, in `EMBED_ALLOWED_ORIGINS`, and refuses the rest at the browser
  — so this is a third party's widget on someone else's page, with both directions checked.
- The profile page is GrantPortal's own screen, not part of the protocol. It saves through
  exactly the function `PATCH /common-grants/orgs/{orgId}` goes through, so an edit typed here and
  an edit pushed by the widget are the same edit, refused by the same rules.
- The widget knows nothing about how many systems there are. A third one is an entry in
  `apps/link/src/lib/server/sources.ts`. Link holds no credentials of its own: you connect each
  system through its own sign-in, and the browser keeps that system's token for the session.
- Ids are assigned per system, so every operation matches on the EIN instead. No two systems agree
  on ids and the contract does not ask them to — which is also why the second system's organization
  step can lock to the first system's answer without either of them sharing an identifier for the
  record itself.
- Direction is the thing a person has to get right, so it is never implied. Every action names
  which system a value leaves and which it lands on, and a system configured `write: false` is
  never offered as a target at all — the fan-out refuses one without sending a request, so the
  declaration is enforced rather than decorative. Fluxx is configured that way, and shows as a
  pull-only column without a line of widget code knowing about it.
- The write is a JSON Merge Patch that sets exactly one field. A system that cannot store the
  field accepts the patch, drops the field, and says so in its message. The sender learns the
  value went no further without the whole change failing.
- Nobody typed a password into Link, and Link stores nothing. Each system runs its own sign-in and
  issues its own short-lived token, scoped to the organizations that person may touch there. The
  browser holds them for the tab; close it and they are gone.

## Poke the routes directly

The tokens are the placeholder `CG_ACCESS_TOKEN` values from the `.env.example` files — each
system's static service credential, which is scoped to every organization it holds. A token minted
for a person is scoped to theirs instead, and a system answers 404 for an org outside that grant.
Ids are assigned per system, so the EIN lookup is always the first call; the ids shown are the
seeded ones.

```bash
PORTAL_TOKEN=portal-local-placeholder-change-me
TEMELIO_TOKEN=temelio-local-placeholder-change-me
FLUXX_TOKEN=fluxx-local-placeholder-change-me

# Find the org by EIN on each system. Each holds it under a different id.
curl -s "http://localhost:5173/common-grants/orgs?registry=org:us:ein&id=123456789" \
  -H "Authorization: Bearer $PORTAL_TOKEN"
curl -s "http://localhost:5175/common-grants/orgs?registry=org:us:ein&id=123456789" \
  -H "Authorization: Bearer $TEMELIO_TOKEN"
curl -s "http://localhost:5177/common-grants/orgs?registry=org:us:ein&id=123456789" \
  -H "Authorization: Bearer $FLUXX_TOKEN"

# Read one profile. GrantPortal says Suite 300; Temelio says Suite 210.
curl -s http://localhost:5173/common-grants/orgs/018f2e77-1a2b-7c3d-8e4f-000000000001 \
  -H "Authorization: Bearer $PORTAL_TOKEN"
curl -s http://localhost:5175/common-grants/orgs/412fd95e-f4aa-41c0-96da-5822254f280a \
  -H "Authorization: Bearer $TEMELIO_TOKEN"

# Patch Temelio's address. The body is a JSON Merge Patch (RFC 7396), so only
# the keys you send change, and the content type has to say so.
curl -s -X PATCH http://localhost:5175/common-grants/orgs/412fd95e-f4aa-41c0-96da-5822254f280a \
  -H "Authorization: Bearer $TEMELIO_TOKEN" \
  -H "Content-Type: application/merge-patch+json" \
  -d '{"addresses":{"primary":{"street2":"Suite 300"}}}'

# Push a field Temelio does not store. Not an error: the change is accepted,
# the field is dropped, and the message names it.
curl -s -X PATCH http://localhost:5175/common-grants/orgs/412fd95e-f4aa-41c0-96da-5822254f280a \
  -H "Authorization: Bearer $TEMELIO_TOKEN" \
  -H "Content-Type: application/merge-patch+json" \
  -d '{"name":"Agile Six Applications, PBC"}'

# Fluxx takes no writes at all: its id route has no PATCH, so this is a 405.
curl -s -o /dev/null -w '%{http_code}\n' -X PATCH \
  http://localhost:5177/common-grants/orgs/00000000-0000-4000-8000-000123456789 \
  -H "Authorization: Bearer $FLUXX_TOKEN" \
  -H "Content-Type: application/merge-patch+json" -d '{}'
```

Every response is a CommonGrants envelope: `{ status, message, data }` for one record,
`{ status, message, items, paginationInfo }` for a list, `{ status, message, errors }` for a
failure. A `PATCH` returns an `OrgRevision` whose `snapshot` is the profile after the change.

Two things worth confirming while you are here:

```bash
# No token, or the other system's token: 401. A system only accepts a token
# minted for itself, which is what makes one lifted from elsewhere useless.
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/common-grants/orgs
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/common-grants/orgs \
  -H "Authorization: Bearer $TEMELIO_TOKEN"

# Each system's public keys, unauthenticated. The `kid`s differ, because each
# system signs with its own key.
curl -s http://localhost:5173/.well-known/jwks.json
curl -s http://localhost:5175/.well-known/jwks.json

# Put GrantPortal back to its seed. 204 with ENABLE_TEST_ROUTES=true, 404 without.
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:5173/__test/reset

# The Temelio adapter's reset only exists against the in-memory stand-in. In sandbox mode it
# answers 409: those records live in a system shared with other people.
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:5175/__test/reset
```

### Putting Temelio back by hand

Only needed when the adapter is in `sandbox` mode, where there is no reset route to call: those
records live in a system shared with other people. After a demo has pushed a value to Temelio, the
record has to be returned to the drift the demo starts from.

The quickest way is through the adapter itself, which is the same path the demo used — push the
old value back:

### Minting a token by hand

The flow the Connect button runs, one hop at a time — useful when something is off and you want to
know which hop broke. Assumes `IDENTITY_PROVIDER=fake`; against Google the middle hop is a browser
sign-in rather than a URL you can curl.

```bash
# 1. Link starts the flow: a PKCE verifier into a cookie jar, a redirect to the portal.
curl -s -c /tmp/link-jar -o /dev/null -D - \
  'http://localhost:5176/api/connect/start?source=portal' | grep -i '^location'

# 2. Follow that location. The portal's /oauth/authorize redirects on to its own sign-in page,
#    carrying a signed state. Submitting the form is a GET the state travels on:
#      http://localhost:5173/oauth/callback?state=<state>&email=admin@example.org
#    which redirects back to Link with ?code=<code>&state=<...>.

# 3. Link exchanges the code for the portal's token. Ask for JSON to see it:
curl -s -b /tmp/link-jar -H 'Accept: application/json' \
  'http://localhost:5176/connect/callback?code=<code>&state=<state>'

# 4. That token works at the system that issued it, and nowhere else:
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/common-grants/orgs \
  -H "Authorization: Bearer $TOKEN"   # 200
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5175/common-grants/orgs \
  -H "Authorization: Bearer $TOKEN"   # 401 — minted for another audience
```

`e2e/fixtures.ts`'s `connectViaApi` drives exactly these hops, if you would rather read it than
type it.

Link's own two routes are unauthenticated. The tokens only matter server-side, between Link and
the systems:

```bash
TEMELIO_TOKEN=temelio-local-placeholder-change-me
ORG=$(curl -s "http://localhost:5175/common-grants/orgs?registry=org:us:ein&id=123456789" \
  -H "Authorization: Bearer $TEMELIO_TOKEN" | python3 -c 'import json,sys; print(json.load(sys.stdin)["items"][0]["id"])')

curl -s -X PATCH "http://localhost:5175/common-grants/orgs/$ORG" \
  -H "Authorization: Bearer $TEMELIO_TOKEN" \
  -H 'content-type: application/merge-patch+json' \
  -d '{"socials":{"website":"http://www.agile6.com"},
       "addresses":{"primary":{"street1":"600 B Street","street2":"Suite 210","city":"San Diego",
                               "stateOrProvince":"CA","country":"US","postalCode":"92101"}}}'
```

Going straight at the vendor's own API works too, and is sometimes what you want when the adapter
is the thing under suspicion. Those endpoint shapes are in the internal spec and in the adapter's
gitignored findings file, not here.

## The sandbox pass, by hand

The suite is insulated from the vendor on purpose — `playwright.config.ts` pins
`TEMELIO_MODE=fixture` on the adapter it starts, so `pnpm e2e` proves the adapter's translation and
the fan-out without ever touching Temelio. What it cannot prove is that the vendor
accepts these writes. That is this pass, and it is by hand because it edits a live system shared
with other foundations.

Run it after anything that changes what the adapter sends: the mapping, the writable set, or the
compared fields. Findings go in `apps/temelio-adapter/SANDBOX-FINDINGS.local.md` (gitignored).

1. **Point the adapter at the vendor.** In `apps/temelio-adapter/.env`, set `TEMELIO_MODE=sandbox`,
   and check `TEMELIO_API_ORIGIN`, `TEMELIO_FOUNDATION_ID`, `TEMELIO_API_TOKEN` and
   `TEMELIO_ORG_ALLOWLIST`. The allowlist is the guardrail: it is the only record the adapter will
   write to, so a mistake elsewhere in the demo cannot reach another foundation's grantee. Restart
   the adapter and confirm its landing page at http://localhost:5175 says `sandbox` — the log says
   so too, one line at start-up.
2. **Stop any other dev server first.** `reuseExistingServer` joins an adapter that is already up,
   so a suite started against a sandbox-mode adapter runs against the real vendor and its reset
   answers 409 with a sentence saying exactly this.
3. **Record the starting point.** Read the grantee through the adapter and keep the response:
   `curl -s -H "authorization: Bearer $CG_ACCESS_TOKEN" \
'http://localhost:5175/common-grants/orgs?registry=org:us:ein&id=123456789'`. This is what you
   put back in step 6, and `POST /__test/reset` will not do it for you — in sandbox mode it
   refuses, because the records are not ours to re-seed.
4. **Push each of the three through the widget**, one at a time, from GrantPortal to Temelio:
   **Mission**, **Email**, **Phone**. Each should report `pushed to Temelio`. Then confirm on the
   vendor's own record rather than through the adapter that just wrote it: open Temelio's own
   interface at https://app.trytemelio.com and find the grantee there. The adapter's landing page
   will not take you to it — in sandbox mode it deliberately withholds the record and its ids,
   since that page is a real organization's data and not ours to print.
5. **Check the grantee is still findable by EIN.** Re-run the `curl` from step 3. This is the
   failure worth looking for: every write must restate `ein`, which `toMetadataPatch` does, but a
   write that dropped it would leave a record that still exists and that the EIN search no longer
   returns — invisible to the widget and to the demo, with nothing saying why.
6. **Put the seed values back**, so the next run of the demo starts where this one did. Push each
   field again from the values recorded in step 3, or `PATCH` the adapter directly with them.
7. **Write down what merged**, field by field, in the findings file: what was sent, what the vendor
   stored, and anything it silently normalized. A field the vendor accepts and quietly rewrites is
   the thing this pass exists to catch — it answers 200 either way.

## If something is off

- **Every column says a system is not connected**: nothing has been connected yet. Use the
  Connect control on each system in the widget's list. Note that tokens taken while embedded and
  tokens taken standalone are separate: Chromium partitions storage inside a third-party frame, so
  connecting in the overlay does not connect the widget opened directly, or the other way round.
- **Open Link does nothing, or the overlay is blank**: Link is not running, or GrantPortal's
  `LINK_ORIGIN` points somewhere else. The page says which origin it tried. An overlay that
  appears and stays empty is `EMBED_ALLOWED_ORIGINS` in Link's `.env` not naming GrantPortal's
  origin — the browser refuses the frame, and the console says so.
- **Every route answers 401**: that system's `.env` is missing. Copy its `.env.example`.
- **`/.well-known/jwks.json` answers 500**: that system's `SIGNING_KEY_JWK` is unset or is not a
  private ES256 JWK. The server log names the variable. The org routes still work on
  `CG_ACCESS_TOKEN`, so this shows up on its own rather than taking the demo down.
- **A port is taken**: every app sets `strictPort`, so the dev server fails instead of moving. To
  move one, change the port together in the app's `vite.config.ts`, Link's registry in
  `apps/link/src/lib/server/sources.ts`, and the Playwright origins in `e2e/env.ts`.
- **Temelio's column is showing the wrong thing, or the demo is not proving what you think**:
  check which mode the adapter is in. Its landing page at http://localhost:5175 says so, and so
  does one line in its server log at start-up. `fixture` is an in-memory stand-in and never
  contacts the vendor; `sandbox` is the real thing.
- **Temelio answers 502**: the vendor refused or could not be reached, and the message carries what
  it said. An expired `TEMELIO_API_TOKEN` is the usual cause — it is a foundation API key, and
  revoking one on the vendor's own settings page takes effect immediately.
- **A push to Temelio reports that `name` was not stored**: that is correct and not a fault. A
  funder cannot rename a grantee through the vendor's API, so the adapter drops the field and says
  so rather than reporting a change that did not happen.
- **The grid shows something the code does not explain**: check what is actually listening on
  5173 and 5175–5177. A `pnpm dev` from another checkout of this repo serves that branch's code
  on the same ports, and both `pnpm e2e` and your browser will happily talk to it.
