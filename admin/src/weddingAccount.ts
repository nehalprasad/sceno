/**
 * Decision 03 seam: where a Wedding's photos live. Until it is settled, connecting the Wedding account
 * (a Google account whose Drive holds the photos) is shown but switched off. Replace this one component.
 */
export function weddingAccountCard(): string {
  return `<section class="panel muted-panel" aria-labelledby="acct-h">
    <div class="panel-head"><h2 id="acct-h">Wedding account</h2><span class="tag">Coming soon</span></div>
    <p class="note">Connecting the Google account that will hold this Wedding’s photos isn’t available yet. Photos stay in Sceno until then.</p>
    <button class="btn ghost" type="button" disabled>Connect Google account</button>
  </section>`;
}
