<main>
  <p class="role">CommonGrants proxy</p>
  <h1>Fluxx Open Exchange adapter</h1>
  <p class="tagline">
    Speaks CommonGrants on the front and Fluxx Open Exchange's public register on the back. Read
    only: a register holds what was filed, so there is nothing here to write to.
  </p>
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

  @media (prefers-color-scheme: dark) {
    :global(body) {
      background: #0f1615;
      color: #e7edeb;
    }
    .role {
      color: #56b7a9;
    }
    .tagline {
      color: #bac6c3;
    }
  }
</style>
