<script lang="ts">
  import type { PageData } from "./$types.js";

  const { data }: { data: PageData } = $props();

  const routes = [
    { verb: "GET", path: "/common-grants/orgs", note: "list, filtered by ?registry= &id=" },
    { verb: "GET", path: "/common-grants/orgs/{orgId}", note: "read one profile" },
    { verb: "POST", path: "/token", note: "mint this system's own access token" },
    { verb: "GET", path: "/.well-known/jwks.json", note: "this system's public keys" },
  ];

  const modes = {
    fixture: "Serving an in-memory stand-in for Candid's API. Nothing leaves this process.",
    live: "Serving Candid's Premier API, over the EINs it is allowed.",
  };
</script>

<main>
  <p class="role">CommonGrants proxy</p>
  <h1>Candid adapter</h1>
  <p class="tagline">
    Speaks CommonGrants on the front and Candid's Premier API on the back. Read only: Candid takes
    no writes, so there is nothing here to write to.
  </p>

  <h2>Routes</h2>
  <ul>
    {#each routes as route (`${route.verb} ${route.path}`)}
      <li>
        <code><span class="verb">{route.verb}</span> {route.path}</code>
        <span class="note">{route.note}</span>
      </li>
    {/each}
  </ul>
  <p class="note">No <code>PATCH</code>: Candid takes no writes, so this answers 405.</p>
  <p class="status" data-testid="mode">
    <strong>{data.mode} mode.</strong>
    {modes[data.mode]}
  </p>
  {#if !data.hasKey}
    <p class="status" data-testid="no-key">
      <strong>No subscription key.</strong> <code>CANDID_SUBSCRIPTION_KEY</code> is blank, so Candid
      will refuse every request. Set it in <code>.env</code>, or use
      <code>CANDID_MODE=fixture</code>.
    </p>
  {:else if data.mode === "live"}
    <p class="status" data-testid="key-set">
      <strong>Subscription key set.</strong> Whether Candid accepts it shows on the first read.
    </p>
  {/if}

  <h2>Serving</h2>
  {#if data.mode === "live"}
    <p class="note" data-testid="live-note">
      {data.count}
      {data.count === 1 ? "organization" : "organizations"} configured. Not listed here, so loading this
      page spends none of the trial key's calls.
    </p>
  {:else if data.problem}
    <p class="note" data-testid="problem">{data.problem}</p>
  {:else if data.orgs.length === 0}
    <p class="note" data-testid="no-orgs">
      No organizations. In live mode that means <code>CANDID_ORG_ALLOWLIST</code> is empty, or Candid
      holds no profile under any EIN in it.
    </p>
  {:else}
    {#each data.orgs as org (org.id)}
      <section class="profile" data-testid="profile-{org.id}">
        <h3>{org.name}</h3>
        <dl>
          {#each org.fields as field (field.label)}
            <dt>{field.label}</dt>
            <dd data-testid="field-{field.label}">{field.value || "—"}</dd>
          {/each}
        </dl>
      </section>
    {/each}
    <p class="note" data-testid="attribution">
      Powered by Candid. © 2026 Candid (<a href="https://www.candid.org">www.candid.org</a>)
    </p>
  {/if}
</main>

<style>
  :global(body) {
    margin: 0;
    background: #f5f7f6;
    color: #14201f;
    font-family:
      ui-sans-serif,
      system-ui,
      -apple-system,
      sans-serif;
  }
  main {
    max-width: 44rem;
    margin: 0 auto;
    padding: 3rem 1.5rem;
  }
  .role {
    margin: 0;
    font-size: 0.72rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #0d6e63;
  }
  h1 {
    margin: 0.3rem 0 0.75rem;
  }
  .tagline {
    margin: 0;
    color: #4a5c5a;
  }
  h2 {
    margin: 2.25rem 0 0.75rem;
    font-size: 0.72rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #6b7a77;
  }
  ul {
    margin: 0;
    padding: 0.9rem 0 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    border-top: 1px solid #d9e0dd;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.9rem;
    align-items: baseline;
  }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.85rem;
  }
  .verb {
    color: #0d6e63;
    font-weight: 600;
  }
  .note {
    font-size: 0.85rem;
    color: #4a5c5a;
  }
  .profile {
    margin: 0 0 1.25rem;
  }
  .profile h3 {
    margin: 0 0 0.35rem;
    font-size: 1rem;
  }
  dl {
    display: grid;
    grid-template-columns: 11rem 1fr;
    gap: 0.2rem 1rem;
    margin: 0;
  }
  dt {
    color: #4a5c5a;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .status {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid #d9e0dd;
    font-size: 0.85rem;
    color: #6b7a77;
  }

  @media (prefers-color-scheme: dark) {
    :global(body) {
      background: #0f1615;
      color: #e7edeb;
    }
    .role,
    .verb {
      color: #56b7a9;
    }
    .tagline {
      color: #bac6c3;
    }
    h2,
    .note,
    .status,
    dt {
      color: #8a9895;
    }
    ul,
    .status {
      border-color: #26332f;
    }
  }
</style>
